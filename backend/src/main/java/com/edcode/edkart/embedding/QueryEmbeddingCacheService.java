package com.edcode.edkart.embedding;

import com.edcode.edkart.config.FailOpenCacheErrorHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.cache.support.NoOpCache;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;
import java.util.Optional;

/**
 * Fail-open Redis cache for normalized public search query vectors.
 * Stores vectors under `edkart:v1:emb:<sha256(normalizedQuery)>` with a 24h TTL.
 * Never stores raw query text, emails, order IDs, or private user PII in Redis keys or values.
 */
@Service
public class QueryEmbeddingCacheService {

    private static final Logger logger = LoggerFactory.getLogger(QueryEmbeddingCacheService.class);
    private static final String LOG_CACHE_NAME = "queryEmbeddings";
    private static final Cache NO_OP_CACHE = new NoOpCache(LOG_CACHE_NAME);

    private final EmbeddingProvider embeddingProvider;
    private final EmbeddingProperties properties;
    private final CacheErrorHandler errorHandler;

    @Autowired(required = false)
    private StringRedisTemplate stringRedisTemplate;

    @Autowired
    public QueryEmbeddingCacheService(EmbeddingProvider embeddingProvider, EmbeddingProperties properties) {
        this(embeddingProvider, properties, new FailOpenCacheErrorHandler(), null);
    }

    public QueryEmbeddingCacheService(
            EmbeddingProvider embeddingProvider,
            EmbeddingProperties properties,
            CacheErrorHandler errorHandler,
            StringRedisTemplate stringRedisTemplate) {
        this.embeddingProvider = embeddingProvider;
        this.properties = properties;
        this.errorHandler = errorHandler != null ? errorHandler : new FailOpenCacheErrorHandler();
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public Optional<float[]> getOrComputeQueryEmbedding(String rawQuery) {
        String sanitized = QueryTextSanitizer.sanitize(rawQuery, properties.getMaxQueryLength());
        if (sanitized.isEmpty()) {
            return Optional.empty();
        }

        String normalized = QueryTextSanitizer.normalizeForCacheKey(sanitized);
        String redisKey = QueryTextSanitizer.buildRedisKey(normalized);

        Optional<float[]> cached = readFromRedis(redisKey);
        if (cached.isPresent()) {
            return cached;
        }

        Optional<float[]> computed = embeddingProvider.embed(sanitized, EmbeddingTaskType.RETRIEVAL_QUERY);
        computed.ifPresent(vector -> writeToRedis(redisKey, vector));
        return computed;
    }

    private Optional<float[]> readFromRedis(String redisKey) {
        if (stringRedisTemplate == null) {
            return Optional.empty();
        }
        try {
            String raw = stringRedisTemplate.opsForValue().get(redisKey);
            if (raw == null || raw.isBlank()) {
                return Optional.empty();
            }
            return parseVectorJson(raw, embeddingProvider.getDimensions());
        } catch (RuntimeException ex) {
            errorHandler.handleCacheGetError(ex, NO_OP_CACHE, redisKey);
            return Optional.empty();
        }
    }

    private void writeToRedis(String redisKey, float[] vector) {
        if (stringRedisTemplate == null || vector == null || vector.length == 0) {
            return;
        }
        try {
            Duration ttl = Duration.ofHours(Math.max(1L, properties.getCacheTtlHours()));
            stringRedisTemplate.opsForValue().set(redisKey, serializeVectorJson(vector), ttl);
        } catch (RuntimeException ex) {
            errorHandler.handleCachePutError(ex, NO_OP_CACHE, redisKey, "<vector>");
        }
    }

    public static String serializeVectorJson(float[] vector) {
        if (vector == null || vector.length == 0) {
            return "[]";
        }
        StringBuilder sb = new StringBuilder(vector.length * 10);
        sb.append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(String.format(Locale.ROOT, "%.6f", vector[i]));
        }
        sb.append(']');
        return sb.toString();
    }

    public static Optional<float[]> parseVectorJson(String json, int expectedDims) {
        if (json == null || json.length() < 3 || json.charAt(0) != '[' || json.charAt(json.length() - 1) != ']') {
            return Optional.empty();
        }
        String inner = json.substring(1, json.length() - 1).trim();
        if (inner.isEmpty()) {
            return Optional.empty();
        }
        String[] parts = inner.split(",");
        if (expectedDims > 0 && parts.length != expectedDims) {
            return Optional.empty();
        }
        float[] vec = new float[parts.length];
        try {
            for (int i = 0; i < parts.length; i++) {
                float v = Float.parseFloat(parts[i].trim());
                if (!Float.isFinite(v)) {
                    return Optional.empty();
                }
                vec[i] = v;
            }
            return Optional.of(vec);
        } catch (NumberFormatException ex) {
            logger.warn("Cached embedding vector ignored due to invalid format.");
            return Optional.empty();
        }
    }
}
