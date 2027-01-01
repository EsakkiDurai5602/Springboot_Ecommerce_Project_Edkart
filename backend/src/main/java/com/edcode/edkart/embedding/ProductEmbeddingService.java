package com.edcode.edkart.embedding;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.services.CatalogCacheService;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Coordinates versioned `embedding_v2` generation (768-dim Gemini vectors),
 * non-blocking after-commit product indexing hooks, idempotent admin batch backfills,
 * and semantic search with clean fail-open fallback to RDS keyword search.
 */
@Service
public class ProductEmbeddingService {

    private static final Logger logger = LoggerFactory.getLogger(ProductEmbeddingService.class);
    private static final int MIN_BATCH_SIZE = 50;
    private static final int MAX_BATCH_SIZE = 100;
    private static final float MIN_COSINE_SCORE = 0.15f;

    public record ReindexSummary(
            int indexed,
            int skipped,
            int failed,
            int batchSize,
            String model,
            int dimensions
    ) {
        public Map<String, Object> toMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("indexed", indexed);
            out.put("skipped", skipped);
            out.put("failed", failed);
            out.put("batchSize", batchSize);
            out.put("model", model);
            out.put("dimensions", dimensions);
            return out;
        }
    }

    private final ProductRepository productRepository;
    private final EmbeddingProvider embeddingProvider;
    private final QueryEmbeddingCacheService queryEmbeddingCacheService;
    private final EmbeddingProperties properties;

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    private final ExecutorService asyncExecutor = new ThreadPoolExecutor(
            1,
            1,
            30L,
            TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(200),
            r -> {
                Thread t = new Thread(r, "edkart-embedding-indexer");
                t.setDaemon(true);
                return t;
            },
            (r, executor) -> logger.warn("Embedding reindex task dropped: background queue full.")
    );

    @Autowired
    public ProductEmbeddingService(
            ProductRepository productRepository,
            EmbeddingProvider embeddingProvider,
            QueryEmbeddingCacheService queryEmbeddingCacheService,
            EmbeddingProperties properties) {
        this.productRepository = productRepository;
        this.embeddingProvider = embeddingProvider;
        this.queryEmbeddingCacheService = queryEmbeddingCacheService;
        this.properties = properties;
    }

    @PreDestroy
    public void shutdown() {
        asyncExecutor.shutdownNow();
    }

    public String buildDocumentText(Product product) {
        if (product == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        appendPart(sb, "Product", product.getName());
        appendPart(sb, "Brand", product.getBrand());
        appendPart(sb, "Category", product.getCategory());
        appendPart(sb, "Subcategory", product.getSubcategory());
        appendPart(sb, "Seller", product.getSeller());
        appendPart(sb, "Description", product.getDescription());
        appendPart(sb, "Specifications", product.getSpecifications());
        return QueryTextSanitizer.sanitize(sb.toString(), properties.getMaxDocumentLength());
    }

    /**
     * Non-blocking after-commit indexing hook. Never blocks checkout or catalog writes.
     */
    public void scheduleProductReindex(Long productId) {
        if (productId == null || !properties.isEnabled()) {
            return;
        }
        Runnable submit = () -> {
            if (!asyncExecutor.isShutdown()) {
                asyncExecutor.execute(() -> reindexProductSafely(productId));
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    submit.run();
                }
            });
        } else {
            submit.run();
        }
    }

    public boolean reindexProductSafely(Long productId) {
        try {
            return reindexProduct(productId);
        } catch (RuntimeException ex) {
            logger.warn("Async embedding reindex skipped for product #{} ({}).",
                    productId, ex.getClass().getSimpleName());
            return false;
        }
    }

    public boolean reindexProduct(Long productId) {
        if (productId == null) {
            return false;
        }
        Optional<Product> found = productRepository.findById(productId);
        if (found.isEmpty()) {
            return false;
        }
        Product product = found.get();
        if (!"ACTIVE".equalsIgnoreCase(product.getStatus())) {
            return false;
        }

        String text = buildDocumentText(product);
        if (text.isEmpty()) {
            return false;
        }
        Optional<float[]> vecOpt = embeddingProvider.embed(text, EmbeddingTaskType.RETRIEVAL_DOCUMENT);
        if (vecOpt.isEmpty()) {
            return false;
        }

        applyVector(product, vecOpt.get());
        productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(productId);
        }
        return true;
    }

    /**
     * Idempotent batch backfill of ACTIVE products into `embedding_v2`.
     * Batch size is clamped to [50, 100].
     */
    public ReindexSummary reindexActiveProductsBatch(int requestedBatchSize, boolean force) {
        int safeBatch = Math.min(Math.max(requestedBatchSize, MIN_BATCH_SIZE), MAX_BATCH_SIZE);
        String activeModel = embeddingProvider.getModelName();
        int activeDims = embeddingProvider.getDimensions();

        int indexed = 0;
        int skipped = 0;
        int failed = 0;
        int pageNum = 0;

        while (true) {
            Page<Product> page = productRepository.findByStatusIgnoreCase(
                    "ACTIVE", PageRequest.of(pageNum, safeBatch, Sort.by("id").ascending()));
            if (page.isEmpty()) {
                break;
            }

            List<Product> pending = new ArrayList<>();
            List<String> texts = new ArrayList<>();

            for (Product product : page.getContent()) {
                if (!force && isUpToDate(product, activeModel, activeDims)) {
                    skipped++;
                    continue;
                }
                String docText = buildDocumentText(product);
                if (docText.isEmpty()) {
                    skipped++;
                    continue;
                }
                pending.add(product);
                texts.add(docText);
            }

            if (!pending.isEmpty()) {
                List<Optional<float[]>> vectors = embeddingProvider.embedBatch(texts, EmbeddingTaskType.RETRIEVAL_DOCUMENT);
                List<Product> updated = new ArrayList<>();
                for (int i = 0; i < pending.size(); i++) {
                    Optional<float[]> vec = i < vectors.size() ? vectors.get(i) : Optional.empty();
                    if (vec.isPresent()) {
                        applyVector(pending.get(i), vec.get());
                        updated.add(pending.get(i));
                        indexed++;
                    } else {
                        failed++;
                    }
                }
                if (!updated.isEmpty()) {
                    productRepository.saveAll(updated);
                }
            }

            if (!page.hasNext()) {
                break;
            }
            pageNum++;
        }

        if (indexed > 0 && catalogCacheService != null) {
            catalogCacheService.evictAllCatalogCaches();
        }
        return new ReindexSummary(indexed, skipped, failed, safeBatch, activeModel, activeDims);
    }

    /**
     * Performs cosine-similarity ranking across ACTIVE products indexed with the current
     * model & dimensions. Returns Optional.empty() when disabled, unindexed, or failing so
     * callers fall back seamlessly to SQL/keyword search in RDS.
     */
    public Optional<List<Product>> semanticSearchActiveProducts(String rawQuery, int limit) {
        String sanitized = QueryTextSanitizer.sanitize(rawQuery, properties.getMaxQueryLength());
        if (sanitized.isEmpty()) {
            return Optional.empty();
        }
        Optional<float[]> queryVecOpt = queryEmbeddingCacheService.getOrComputeQueryEmbedding(sanitized);
        if (queryVecOpt.isEmpty()) {
            return Optional.empty();
        }

        String activeModel = embeddingProvider.getModelName();
        int activeDims = embeddingProvider.getDimensions();
        List<Product> indexedProducts = productRepository
                .findByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
                        "ACTIVE", activeModel, activeDims);
        if (indexedProducts.isEmpty()) {
            return Optional.empty();
        }

        float[] queryVec = queryVecOpt.get();
        record ScoredProduct(Product product, float score) {}
        List<ScoredProduct> scored = new ArrayList<>();
        for (Product product : indexedProducts) {
            Optional<float[]> prodVec = QueryEmbeddingCacheService.parseVectorJson(product.getEmbeddingV2(), activeDims);
            if (prodVec.isPresent()) {
                float score = cosineSimilarity(queryVec, prodVec.get());
                if (score >= MIN_COSINE_SCORE) {
                    scored.add(new ScoredProduct(product, score));
                }
            }
        }
        if (scored.isEmpty()) {
            return Optional.empty();
        }

        int safeLimit = Math.min(Math.max(1, limit), 100);
        List<Product> ranked = scored.stream()
                .sorted(Comparator.comparingDouble(ScoredProduct::score).reversed())
                .limit(safeLimit)
                .map(ScoredProduct::product)
                .toList();
        return Optional.of(ranked);
    }

    public Map<String, Object> getStatus() {
        String activeModel = embeddingProvider.getModelName();
        int activeDims = embeddingProvider.getDimensions();
        long activeProducts = productRepository.countByStatusIgnoreCase("ACTIVE");
        long indexedProducts = productRepository
                .countByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
                        "ACTIVE", activeModel, activeDims);

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("enabled", properties.isEnabled());
        status.put("provider", properties.getProvider());
        status.put("model", activeModel);
        status.put("dimensions", activeDims);
        status.put("activeProducts", activeProducts);
        status.put("indexedProductsV2", indexedProducts);
        return status;
    }

    private boolean isUpToDate(Product product, String activeModel, int activeDims) {
        return product.getEmbeddingV2() != null
                && !product.getEmbeddingV2().isBlank()
                && activeModel.equals(product.getEmbeddingV2Model())
                && Integer.valueOf(activeDims).equals(product.getEmbeddingV2Dims());
    }

    private void applyVector(Product product, float[] vector) {
        product.setEmbeddingV2(QueryEmbeddingCacheService.serializeVectorJson(vector));
        product.setEmbeddingV2Model(embeddingProvider.getModelName());
        product.setEmbeddingV2Dims(embeddingProvider.getDimensions());
        product.setEmbeddingV2UpdatedAt(LocalDateTime.now());
    }

    public static float cosineSimilarity(float[] a, float[] b) {
        if (a == null || b == null || a.length == 0 || a.length != b.length) {
            return 0f;
        }
        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < a.length; i++) {
            dot += (double) a[i] * b[i];
            normA += (double) a[i] * a[i];
            normB += (double) b[i] * b[i];
        }
        if (normA <= 0.0 || normB <= 0.0) {
            return 0f;
        }
        return (float) (dot / (Math.sqrt(normA) * Math.sqrt(normB)));
    }

    private static void appendPart(StringBuilder sb, String label, String value) {
        if (value == null || value.isBlank()) {
            return;
        }
        if (sb.length() > 0) {
            sb.append(" | ");
        }
        sb.append(label).append(": ").append(value.trim());
    }
}
