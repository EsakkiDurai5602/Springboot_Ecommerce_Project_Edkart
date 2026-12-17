package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProductReviewDto;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.ProductServices;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/product/reviews")
public class ProductReviewController {

    @Autowired
    private ProductServices productServices;

    @PostMapping
    public ResponseEntity<Map<String, Object>> addReview(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody @Valid ProductReviewDto productReviewDto) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        ProductReviewDto saved = productServices.addReview(productReviewDto, principal.getUser());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "message", "Review Added",
                "review", saved
        ));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteReview(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        boolean isAdmin = "ADMIN".equalsIgnoreCase(principal.getRole());
        productServices.deleteReview(id, principal.getId(), isAdmin);
        return ResponseEntity.ok(Map.of("message", "Review Deleted Successfully"));
    }
}
