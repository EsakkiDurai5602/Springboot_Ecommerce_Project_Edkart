package com.edcode.edkart.embedding;

import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

/**
 * Offline/disabled fallback embedding provider used in standalone H2 tests and whenever
 * external embedding calls are disabled. Performs zero network I/O.
 */
@Service
@ConditionalOnExpression("!('${edkart.embedding.enabled:false}' == 'true' && '${edkart.embedding.provider:gemini}'.equalsIgnoreCase('gemini'))")
public class StubEmbeddingProvider implements EmbeddingProvider {

    private final EmbeddingProperties properties;

    public StubEmbeddingProvider(EmbeddingProperties properties) {
        this.properties = properties;
    }

    @Override
    public Optional<float[]> embed(String text, EmbeddingTaskType taskType) {
        return Optional.empty();
    }

    @Override
    public List<Optional<float[]>> embedBatch(List<String> texts, EmbeddingTaskType taskType) {
        if (texts == null || texts.isEmpty()) {
            return Collections.emptyList();
        }
        return new ArrayList<>(Collections.nCopies(texts.size(), Optional.empty()));
    }

    @Override
    public String getModelName() {
        String model = properties.getModel();
        return (model == null || model.isBlank()) ? "stub-embedding-768" : model.trim();
    }

    @Override
    public int getDimensions() {
        return properties.getDimensions() > 0 ? properties.getDimensions() : 768;
    }
}
