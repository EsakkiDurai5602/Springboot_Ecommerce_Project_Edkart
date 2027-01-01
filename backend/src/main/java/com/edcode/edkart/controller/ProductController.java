package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.embedding.ProductEmbeddingService;
import com.edcode.edkart.embedding.QueryTextSanitizer;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.ProductServices;
import com.edcode.edkart.services.RealtimeSyncService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    @Autowired
    private ProductServices productServices;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @Autowired(required = false)
    private ProductEmbeddingService productEmbeddingService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllProducts(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        Map<String, Object> products = productServices.getProductList(page, size);
        return ResponseEntity.ok(products);
    }

    @GetMapping("/{id}")
    public ProductDto getSingleProduct(@PathVariable Long id) {
        return productServices.getProductDtoById(id);
    }

    @GetMapping("/search")
    public List<ProductDto> searchProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String subcategory,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) String seller,
            @RequestParam(required = false) Long sellerId,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Double ratings,
            @RequestParam(required = false) Double rating,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) Double minDiscount,
            @RequestParam(required = false) Boolean discountedOnly,
            @RequestParam(required = false) String sortBy) {
        Double effectiveRating = ratings != null ? ratings : rating;
        return productServices.filterProducts(
                category, subcategory, brand, seller, sellerId,
                minPrice, maxPrice, keyword, effectiveRating, inStock, minDiscount, discountedOnly, sortBy
        );
    }

    @GetMapping("/catalog")
    public ResponseEntity<Map<String, Object>> searchCatalogPaginated(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String subcategory,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) String seller,
            @RequestParam(required = false) Long sellerId,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Double ratings,
            @RequestParam(required = false) Double rating,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) Double minDiscount,
            @RequestParam(required = false) Boolean discountedOnly,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        Double effectiveRating = ratings != null ? ratings : rating;
        return ResponseEntity.ok(productServices.searchCatalogPaginated(
                category, subcategory, brand, seller, sellerId,
                minPrice, maxPrice, keyword, effectiveRating, inStock, minDiscount, discountedOnly, sortBy, page, size
        ));
    }

    @GetMapping("/facets")
    public ResponseEntity<Map<String, Object>> getCatalogFacets() {
        return ResponseEntity.ok(productServices.getCatalogFacets());
    }

    @GetMapping("/discounted")
    public ResponseEntity<List<ProductDto>> getDiscountedProducts() {
        return ResponseEntity.ok(productServices.getDiscountedProducts());
    }

    @GetMapping("/semantic-search")
    public ResponseEntity<Map<String, Object>> semanticSearch(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "24") int size) {
        String sanitized = QueryTextSanitizer.sanitize(keyword, 500);
        int safeSize = Math.min(Math.max(1, size), 100);
        if (productEmbeddingService != null && !sanitized.isEmpty()) {
            var semanticHits = productEmbeddingService.semanticSearchActiveProducts(sanitized, safeSize);
            if (semanticHits.isPresent()) {
                List<ProductDto> dtos = productServices.convertToDtos(semanticHits.get());
                return ResponseEntity.ok(Map.of(
                        "mode", "SEMANTIC",
                        "products", dtos,
                        "totalElements", dtos.size()
                ));
            }
        }
        // Fail-open fallback to RDS SQL/keyword search (never leaks upstream embedding errors)
        List<ProductDto> fallback = productServices.filterProducts(
                null, null, null, null, null, null, null, sanitized, null, null, null, false, "featured");
        List<ProductDto> limited = fallback.subList(0, Math.min(safeSize, fallback.size()));
        return ResponseEntity.ok(Map.of(
                "mode", "KEYWORD_FALLBACK",
                "products", limited,
                "totalElements", limited.size()
        ));
    }

    @PostMapping
    public ResponseEntity<ProductDto> createProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody Product product) {
        ProductDto created = productServices.createProduct(product, principal);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("PRODUCTS", "CREATED");
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<ProductDto> updateProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Product product) {
        ProductDto updated = productServices.updateProduct(id, product, principal);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("PRODUCTS", "UPDATED");
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id) {
        productServices.deleteProduct(id, principal);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("PRODUCTS", "DELETED");
        return ResponseEntity.ok(Map.of("message", "Product deleted successfully"));
    }
}
