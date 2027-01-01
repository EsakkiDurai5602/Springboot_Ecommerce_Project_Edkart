package com.edcode.edkart.embedding;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.repository.ProductRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GeminiEmbeddingPipelineTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private HttpServer server;

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
            server = null;
        }
    }

    private EmbeddingProperties baseProps(String baseUrl) {
        EmbeddingProperties p = new EmbeddingProperties();
        p.setEnabled(true);
        p.setProvider("gemini");
        p.setApiKey("test-placeholder-key");
        p.setBaseUrl(baseUrl);
        p.setModel("gemini-embedding-001");
        p.setDimensions(768);
        p.setConnectTimeoutMs(2000);
        p.setReadTimeoutMs(2000);
        p.setMaxRetries(2);
        p.setInitialBackoffMs(10L);
        p.setMaxQueryLength(80);
        p.setCacheTtlHours(24L);
        return p;
    }

    private static String vectorJson(int dims, float firstValue) {
        StringBuilder sb = new StringBuilder(dims * 6);
        sb.append('[');
        for (int i = 0; i < dims; i++) {
            if (i > 0) sb.append(',');
            sb.append(i == 0 ? firstValue : 0.01f);
        }
        sb.append(']');
        return sb.toString();
    }

    @Test
    void embedContentSends768DimsTaskTypeAndApiKeyHeaderOnly() throws Exception {
        AtomicReference<String> capturedPath = new AtomicReference<>();
        AtomicReference<String> capturedQuery = new AtomicReference<>();
        AtomicReference<String> capturedKeyHeader = new AtomicReference<>();
        AtomicReference<String> capturedBody = new AtomicReference<>();

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            capturedPath.set(exchange.getRequestURI().getPath());
            capturedQuery.set(exchange.getRequestURI().getQuery());
            capturedKeyHeader.set(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] resp = ("{\"embedding\":{\"values\":" + vectorJson(768, 0.5f) + "}}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();

        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta";
        GeminiEmbeddingClient client = new GeminiEmbeddingClient(baseProps(baseUrl), MAPPER, HttpClient.newHttpClient(), ms -> {});

        Optional<float[]> vec = client.embed("  wireless\u0007   headphones\n\tfor travel  ", EmbeddingTaskType.RETRIEVAL_QUERY);
        assertTrue(vec.isPresent());
        assertEquals(768, vec.get().length);

        assertEquals("/v1beta/models/gemini-embedding-001:embedContent", capturedPath.get());
        assertNull(capturedQuery.get(), "API key must never be sent in URL query string");
        assertEquals("test-placeholder-key", capturedKeyHeader.get());

        JsonNode json = MAPPER.readTree(capturedBody.get());
        assertEquals("models/gemini-embedding-001", json.get("model").asText());
        assertEquals("RETRIEVAL_QUERY", json.get("taskType").asText());
        assertEquals(768, json.get("outputDimensionality").asInt());
        assertEquals("wireless headphones for travel", json.at("/content/parts/0/text").asText());
    }

    @Test
    void batchEmbedContentsUsesRetrievalDocumentAndRetriesTransient429() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        AtomicReference<String> capturedBody = new AtomicReference<>();

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            int attempt = calls.incrementAndGet();
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            if (attempt == 1) {
                byte[] err = "{\"error\":\"rate limited\"}".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(429, err.length);
                exchange.getResponseBody().write(err);
            } else {
                String v = vectorJson(768, 0.3f);
                byte[] resp = ("{\"embeddings\":[{\"values\":" + v + "},{\"values\":" + v + "}]}").getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, resp.length);
                exchange.getResponseBody().write(resp);
            }
            exchange.close();
        });
        server.start();

        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta";
        GeminiEmbeddingClient client = new GeminiEmbeddingClient(baseProps(baseUrl), MAPPER, HttpClient.newHttpClient(), ms -> {});

        List<Optional<float[]>> out = client.embedBatch(List.of("Sony WH-1000XM5", "Apple AirPods Pro"), EmbeddingTaskType.RETRIEVAL_DOCUMENT);
        assertEquals(2, calls.get(), "Should retry once after HTTP 429");
        assertEquals(2, out.size());
        assertTrue(out.get(0).isPresent());
        assertTrue(out.get(1).isPresent());

        JsonNode json = MAPPER.readTree(capturedBody.get());
        assertEquals(2, json.get("requests").size());
        assertEquals("RETRIEVAL_DOCUMENT", json.at("/requests/0/taskType").asText());
        assertEquals(768, json.at("/requests/0/outputDimensionality").asInt());
    }

    @Test
    @SuppressWarnings("unchecked")
    void clientFailsOpenOnTimeoutServerErrorAndBlankKey() throws Exception {
        HttpClient timeoutClient = mock(HttpClient.class);
        when(timeoutClient.send(any(), any())).thenThrow(new HttpTimeoutException("timed out"));

        GeminiEmbeddingClient client = new GeminiEmbeddingClient(baseProps("http://127.0.0.1:9999"), MAPPER, timeoutClient, ms -> {});
        assertTrue(client.embed("headphones", EmbeddingTaskType.RETRIEVAL_QUERY).isEmpty());
        verify(timeoutClient, times(3)).send(any(), any());

        EmbeddingProperties blankKeyProps = baseProps("http://127.0.0.1:9999");
        blankKeyProps.setApiKey("   ");
        HttpClient untouchedClient = mock(HttpClient.class);
        GeminiEmbeddingClient disabledClient = new GeminiEmbeddingClient(blankKeyProps, MAPPER, untouchedClient, ms -> {});
        assertTrue(disabledClient.embed("laptop", EmbeddingTaskType.RETRIEVAL_QUERY).isEmpty());
        verifyNoInteractions(untouchedClient);
    }

    @Test
    void querySanitizerAndRedisCacheHashKeysWithoutRawQueryOrPiiAndFailOpen() {
        String raw = "  Contact user@example.com about\u0000 Sony   Headphones  ";
        String sanitized = QueryTextSanitizer.sanitize(raw, 500);
        assertFalse(sanitized.contains("\u0000"));
        assertTrue(sanitized.length() <= 500);
        String key = QueryTextSanitizer.buildRedisKey(QueryTextSanitizer.normalizeForCacheKey(sanitized));
        assertTrue(key.startsWith("edkart:v1:emb:"));
        assertEquals("edkart:v1:emb:".length() + 64, key.length());
        assertFalse(key.contains("sony"));
        assertFalse(key.contains("user@example.com"));
        assertFalse(key.contains("example"));

        EmbeddingProvider provider = mock(EmbeddingProvider.class);
        when(provider.getDimensions()).thenReturn(768);
        float[] vec = new float[768];
        vec[0] = 1.0f;
        when(provider.embed(anyString(), eq(EmbeddingTaskType.RETRIEVAL_QUERY))).thenReturn(Optional.of(vec));

        @SuppressWarnings("unchecked")
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);
        when(ops.get(anyString())).thenThrow(new RuntimeException("Redis down"));
        doThrow(new RuntimeException("Redis down")).when(ops).set(anyString(), anyString(), any(Duration.class));

        CacheErrorHandler errorHandler = mock(CacheErrorHandler.class);
        EmbeddingProperties props = baseProps("http://127.0.0.1:9999");
        QueryEmbeddingCacheService cacheService = new QueryEmbeddingCacheService(provider, props, errorHandler, redis);

        Optional<float[]> res = cacheService.getOrComputeQueryEmbedding(raw);
        assertTrue(res.isPresent());
        verify(errorHandler, times(1)).handleCacheGetError(any(), any(), eq(key));
        verify(errorHandler, times(1)).handleCachePutError(any(), any(), eq(key), eq("<vector>"));

        // Verify TTL = 24h when Redis is healthy
        reset(ops, provider);
        when(provider.getDimensions()).thenReturn(768);
        when(provider.embed(anyString(), eq(EmbeddingTaskType.RETRIEVAL_QUERY))).thenReturn(Optional.of(vec));
        when(ops.get(key)).thenReturn(null);
        ArgumentCaptor<Duration> ttlCaptor = ArgumentCaptor.forClass(Duration.class);
        assertTrue(cacheService.getOrComputeQueryEmbedding(raw).isPresent());
        verify(ops).set(eq(key), anyString(), ttlCaptor.capture());
        assertEquals(Duration.ofHours(24), ttlCaptor.getValue());
    }

    @Test
    void batchReindexIsIdempotentClampsBatchSizeAndSemanticSearchFallsBackWhenUnindexed() {
        ProductRepository repo = mock(ProductRepository.class);
        EmbeddingProvider provider = mock(EmbeddingProvider.class);
        when(provider.getModelName()).thenReturn("gemini-embedding-001");
        when(provider.getDimensions()).thenReturn(768);

        Product alreadyIndexed = new Product();
        alreadyIndexed.setId(1L);
        alreadyIndexed.setName("Indexed Headphones");
        alreadyIndexed.setStatus("ACTIVE");
        alreadyIndexed.setEmbeddingV2(QueryEmbeddingCacheService.serializeVectorJson(new float[768]));
        alreadyIndexed.setEmbeddingV2Model("gemini-embedding-001");
        alreadyIndexed.setEmbeddingV2Dims(768);

        Product needsIndex = new Product();
        needsIndex.setId(2L);
        needsIndex.setName("Wireless Gaming Mouse");
        needsIndex.setCategory("Peripherals");
        needsIndex.setDescription("Ultra-lightweight mouse");
        needsIndex.setStatus("ACTIVE");

        when(repo.findByStatusIgnoreCase(eq("ACTIVE"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(alreadyIndexed, needsIndex)));

        float[] computed = new float[768];
        computed[0] = 1.0f;
        when(provider.embedBatch(anyList(), eq(EmbeddingTaskType.RETRIEVAL_DOCUMENT)))
                .thenReturn(List.of(Optional.of(computed)));

        EmbeddingProperties props = baseProps("http://127.0.0.1:9999");
        QueryEmbeddingCacheService cacheService = new QueryEmbeddingCacheService(provider, props);
        ProductEmbeddingService svc = new ProductEmbeddingService(repo, provider, cacheService, props);

        ProductEmbeddingService.ReindexSummary summary = svc.reindexActiveProductsBatch(10, false);
        assertEquals(50, summary.batchSize(), "Batch size must be clamped to >= 50");
        assertEquals(1, summary.indexed());
        assertEquals(1, summary.skipped());
        assertEquals(0, summary.failed());
        assertEquals("gemini-embedding-001", needsIndex.getEmbeddingV2Model());
        assertEquals(768, needsIndex.getEmbeddingV2Dims());
        assertNotNull(needsIndex.getEmbeddingV2UpdatedAt());

        // Fallback when provider returns empty for query
        when(provider.embed(anyString(), eq(EmbeddingTaskType.RETRIEVAL_QUERY))).thenReturn(Optional.empty());
        assertTrue(svc.semanticSearchActiveProducts("gaming mouse", 10).isEmpty());

        // Semantic ranking when query & document vectors match
        when(provider.embed(anyString(), eq(EmbeddingTaskType.RETRIEVAL_QUERY))).thenReturn(Optional.of(computed));
        when(repo.findByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
                "ACTIVE", "gemini-embedding-001", 768)).thenReturn(new ArrayList<>(List.of(needsIndex)));
        Optional<List<Product>> hits = svc.semanticSearchActiveProducts("gaming mouse", 5);
        assertTrue(hits.isPresent());
        assertEquals(List.of(needsIndex), hits.get());

        // Empty list returns empty Optional so keyword fallback engages
        when(repo.findByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
                "ACTIVE", "gemini-embedding-001", 768)).thenReturn(Collections.emptyList());
        assertTrue(svc.semanticSearchActiveProducts("gaming mouse", 5).isEmpty());
    }
}
