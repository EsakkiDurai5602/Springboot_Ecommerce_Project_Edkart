package com.edcode.edkart.embedding;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Gemini Embedding API client using `x-goog-api-key` header (never URL query params),
 * explicit connect/read timeouts, bounded exponential-backoff retries on 429/5xx/timeouts,
 * L2 normalization for truncated 768-dimension vectors, and strict fail-open logging
 * (never logs API keys, headers, raw upstream error bodies, stack traces, or user prompts).
 */
@Service
@ConditionalOnExpression("'${edkart.embedding.enabled:false}' == 'true' && '${edkart.embedding.provider:gemini}'.equalsIgnoreCase('gemini')")
public class GeminiEmbeddingClient implements EmbeddingProvider {

    private static final Logger logger = LoggerFactory.getLogger(GeminiEmbeddingClient.class);
    private static final int MAX_BATCH_REQUESTS = 100;

    @FunctionalInterface
    public interface Sleeper {
        void sleep(long millis) throws InterruptedException;
    }

    private final EmbeddingProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final Sleeper sleeper;

    @Autowired
    public GeminiEmbeddingClient(EmbeddingProperties properties, ObjectMapper objectMapper) {
        this(
                properties,
                objectMapper,
                HttpClient.newBuilder()
                        .connectTimeout(Duration.ofMillis(Math.max(500, properties.getConnectTimeoutMs())))
                        .build(),
                Thread::sleep
        );
    }

    public GeminiEmbeddingClient(
            EmbeddingProperties properties,
            ObjectMapper objectMapper,
            HttpClient httpClient,
            Sleeper sleeper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
        this.sleeper = sleeper != null ? sleeper : Thread::sleep;
    }

    @Override
    public String getModelName() {
        String model = properties.getModel();
        return (model == null || model.isBlank()) ? "gemini-embedding-001" : model.trim();
    }

    @Override
    public int getDimensions() {
        return properties.getDimensions() > 0 ? properties.getDimensions() : 768;
    }

    @Override
    public Optional<float[]> embed(String text, EmbeddingTaskType taskType) {
        if (!isConfigured()) {
            return Optional.empty();
        }
        int maxLen = taskType == EmbeddingTaskType.RETRIEVAL_DOCUMENT
                ? properties.getMaxDocumentLength()
                : properties.getMaxQueryLength();
        String sanitized = QueryTextSanitizer.sanitize(text, maxLen);
        if (sanitized.isEmpty()) {
            return Optional.empty();
        }

        String model = getModelName();
        int dims = getDimensions();
        URI endpoint = URI.create(trimmedBaseUrl() + "/models/" + model + ":embedContent");
        Map<String, Object> body = buildSingleRequestBody(model, sanitized, taskType, dims);

        Optional<JsonNode> responseNode = executeWithRetry(endpoint, body, "embedContent");
        if (responseNode.isEmpty()) {
            return Optional.empty();
        }
        return parseVector(responseNode.get().path("embedding").path("values"), dims);
    }

    @Override
    public List<Optional<float[]>> embedBatch(List<String> texts, EmbeddingTaskType taskType) {
        if (texts == null || texts.isEmpty()) {
            return Collections.emptyList();
        }
        if (!isConfigured()) {
            return new ArrayList<>(Collections.nCopies(texts.size(), Optional.empty()));
        }

        String model = getModelName();
        int dims = getDimensions();
        int maxLen = taskType == EmbeddingTaskType.RETRIEVAL_DOCUMENT
                ? properties.getMaxDocumentLength()
                : properties.getMaxQueryLength();
        URI endpoint = URI.create(trimmedBaseUrl() + "/models/" + model + ":batchEmbedContents");

        List<Optional<float[]>> results = new ArrayList<>(texts.size());
        for (int start = 0; start < texts.size(); start += MAX_BATCH_REQUESTS) {
            int end = Math.min(start + MAX_BATCH_REQUESTS, texts.size());
            List<Map<String, Object>> requests = new ArrayList<>(end - start);
            List<Integer> requestPositions = new ArrayList<>(end - start);
            List<Optional<float[]>> chunkResults = new ArrayList<>(Collections.nCopies(end - start, Optional.empty()));

            for (int i = start; i < end; i++) {
                String sanitized = QueryTextSanitizer.sanitize(texts.get(i), maxLen);
                if (!sanitized.isEmpty()) {
                    requests.add(buildSingleRequestBody(model, sanitized, taskType, dims));
                    requestPositions.add(i - start);
                }
            }

            if (!requests.isEmpty()) {
                Optional<JsonNode> responseNode = executeWithRetry(
                        endpoint, Map.of("requests", requests), "batchEmbedContents");
                if (responseNode.isPresent()) {
                    JsonNode embeddings = responseNode.get().path("embeddings");
                    if (embeddings.isArray()) {
                        for (int j = 0; j < requestPositions.size() && j < embeddings.size(); j++) {
                            Optional<float[]> vec = parseVector(embeddings.get(j).path("values"), dims);
                            chunkResults.set(requestPositions.get(j), vec);
                        }
                    }
                }
            }
            results.addAll(chunkResults);
        }
        return results;
    }

    private Map<String, Object> buildSingleRequestBody(
            String model, String sanitizedText, EmbeddingTaskType taskType, int dims) {
        Map<String, Object> req = new LinkedHashMap<>();
        req.put("model", "models/" + model);
        req.put("content", Map.of("parts", List.of(Map.of("text", sanitizedText))));
        req.put("taskType", taskType.name());
        req.put("outputDimensionality", dims);
        return req;
    }

    private Optional<JsonNode> executeWithRetry(URI endpoint, Map<String, Object> payload, String operation) {
        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(payload);
        } catch (Exception ex) {
            logger.warn("Embedding {} serialization failed ({}).", operation, ex.getClass().getSimpleName());
            return Optional.empty();
        }

        int maxRetries = Math.max(0, properties.getMaxRetries());
        long baseBackoffMs = Math.max(50L, properties.getInitialBackoffMs());
        Duration readTimeout = Duration.ofMillis(Math.max(500, properties.getReadTimeoutMs()));

        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(readTimeout)
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", properties.getApiKey().trim())
                .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                .build();

        for (int attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                int status = response.statusCode();
                if (status >= 200 && status < 300) {
                    return Optional.of(objectMapper.readTree(response.body()));
                }
                boolean retryable = status == 429 || (status >= 500 && status < 600);
                if (!retryable || attempt >= maxRetries) {
                    logger.warn("Embedding {} rejected with HTTP {} (attempt {}/{}).",
                            operation, status, attempt + 1, maxRetries + 1);
                    return Optional.empty();
                }
                logger.warn("Embedding {} transient HTTP {} (retrying {}/{}).",
                        operation, status, attempt + 1, maxRetries);
            } catch (HttpTimeoutException ex) {
                if (attempt >= maxRetries) {
                    logger.warn("Embedding {} timed out after {} attempts.", operation, attempt + 1);
                    return Optional.empty();
                }
                logger.warn("Embedding {} timed out (retrying {}/{}).", operation, attempt + 1, maxRetries);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                logger.warn("Embedding {} interrupted.", operation);
                return Optional.empty();
            } catch (IOException ex) {
                if (attempt >= maxRetries) {
                    logger.warn("Embedding {} network failure ({}).", operation, ex.getClass().getSimpleName());
                    return Optional.empty();
                }
            } catch (Exception ex) {
                logger.warn("Embedding {} failed ({}).", operation, ex.getClass().getSimpleName());
                return Optional.empty();
            }

            long jitter = ThreadLocalRandom.current().nextLong(0, 75);
            long sleepMs = (baseBackoffMs << Math.min(attempt, 4)) + jitter;
            try {
                sleeper.sleep(sleepMs);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private Optional<float[]> parseVector(JsonNode valuesNode, int expectedDims) {
        if (!valuesNode.isArray() || valuesNode.size() != expectedDims) {
            logger.warn("Embedding vector rejected: unexpected dimension count {} (expected {}).",
                    valuesNode.isArray() ? valuesNode.size() : -1, expectedDims);
            return Optional.empty();
        }
        float[] vector = new float[expectedDims];
        double normSq = 0.0;
        for (int i = 0; i < expectedDims; i++) {
            double d = valuesNode.get(i).asDouble(Double.NaN);
            if (!Double.isFinite(d)) {
                return Optional.empty();
            }
            float f = (float) d;
            vector[i] = f;
            normSq += (double) f * f;
        }
        if (normSq <= 0.0) {
            return Optional.empty();
        }
        // Matryoshka truncated dimensions benefit from L2 normalization so dot product == cosine similarity
        float norm = (float) Math.sqrt(normSq);
        for (int i = 0; i < expectedDims; i++) {
            vector[i] /= norm;
        }
        return Optional.of(vector);
    }

    private boolean isConfigured() {
        if (!properties.isEnabled()) {
            return false;
        }
        String key = properties.getApiKey();
        if (key == null || key.isBlank()) {
            return false;
        }
        return true;
    }

    private String trimmedBaseUrl() {
        String base = properties.getBaseUrl();
        if (base == null || base.isBlank()) {
            return "https://generativelanguage.googleapis.com/v1beta";
        }
        return base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
    }
}
