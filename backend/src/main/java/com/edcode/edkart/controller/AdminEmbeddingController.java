package com.edcode.edkart.controller;

import com.edcode.edkart.embedding.EmbeddingProperties;
import com.edcode.edkart.embedding.ProductEmbeddingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Admin-only management endpoints for inspecting and backfilling versioned `embedding_v2` vectors.
 */
@RestController
@RequestMapping("/api/admin/embeddings")
@PreAuthorize("hasRole('ADMIN')")
public class AdminEmbeddingController {

    private final ProductEmbeddingService productEmbeddingService;
    private final EmbeddingProperties embeddingProperties;

    @Autowired
    public AdminEmbeddingController(
            ProductEmbeddingService productEmbeddingService,
            EmbeddingProperties embeddingProperties) {
        this.productEmbeddingService = productEmbeddingService;
        this.embeddingProperties = embeddingProperties;
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getEmbeddingStatus() {
        return ResponseEntity.ok(productEmbeddingService.getStatus());
    }

    @PostMapping("/reindex")
    public ResponseEntity<Map<String, Object>> reindexActiveProducts(
            @RequestParam(required = false) Integer batchSize,
            @RequestParam(defaultValue = "false") boolean force) {
        int requested = batchSize != null ? batchSize : embeddingProperties.getBatchSize();
        ProductEmbeddingService.ReindexSummary summary = productEmbeddingService.reindexActiveProductsBatch(requested, force);
        return ResponseEntity.ok(summary.toMap());
    }
}
