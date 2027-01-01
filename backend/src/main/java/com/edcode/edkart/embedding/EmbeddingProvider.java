package com.edcode.edkart.embedding;

import java.util.List;
import java.util.Optional;

/**
 * Pluggable embedding provider contract allowing Gemini in production and a zero-network stub in tests.
 */
public interface EmbeddingProvider {

    Optional<float[]> embed(String text, EmbeddingTaskType taskType);

    List<Optional<float[]>> embedBatch(List<String> texts, EmbeddingTaskType taskType);

    String getModelName();

    int getDimensions();
}
