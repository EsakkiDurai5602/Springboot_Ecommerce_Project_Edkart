package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerAnalyticsDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.SellerService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/seller")
@PreAuthorize("hasAnyRole('SELLER', 'ADMIN')")
public class SellerController {

    @Autowired
    private SellerService sellerService;

    private Long resolveSellerId(CustomUserPrincipal principal) {
        if (principal == null) {
            throw new RuntimeException("Unauthenticated seller request");
        }
        Long sellerId = principal.getSellerId();
        if (sellerId == null) {
            // Check if seller profile exists by userId
            SellerProfile profile = sellerService.getProfileByUserId(principal.getId());
            sellerId = profile.getId();
        }
        return sellerId;
    }

    @GetMapping("/profile")
    public ResponseEntity<SellerProfile> getProfile(@AuthenticationPrincipal CustomUserPrincipal principal) {
        Long sellerId = resolveSellerId(principal);
        SellerProfile profile = sellerService.getProfileById(sellerId);
        return ResponseEntity.ok(profile);
    }

    @GetMapping("/products")
    public ResponseEntity<List<ProductDto>> getMyProducts(@AuthenticationPrincipal CustomUserPrincipal principal) {
        Long sellerId = resolveSellerId(principal);
        List<ProductDto> products = sellerService.getSellerProducts(sellerId);
        return ResponseEntity.ok(products);
    }

    @PostMapping("/products")
    public ResponseEntity<ProductDto> createProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody Product product) {
        Long sellerId = resolveSellerId(principal);
        ProductDto created = sellerService.createProduct(sellerId, product);
        return ResponseEntity.ok(created);
    }

    @PutMapping("/products/{id}")
    public ResponseEntity<ProductDto> updateProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Product product) {
        Long sellerId = resolveSellerId(principal);
        ProductDto updated = sellerService.updateProduct(sellerId, id, product);
        return ResponseEntity.ok(updated);
    }

    @PutMapping("/products/{id}/stock")
    public ResponseEntity<ProductDto> updateStock(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Integer> body) {
        Long sellerId = resolveSellerId(principal);
        Integer stock = body.getOrDefault("stock", 0);
        ProductDto updated = sellerService.updateStock(sellerId, id, stock);
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/inventory")
    public ResponseEntity<List<ProductDto>> getInventory(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestParam(defaultValue = "10") int lowStockThreshold) {
        Long sellerId = resolveSellerId(principal);
        List<ProductDto> products = sellerService.getSellerProducts(sellerId);
        return ResponseEntity.ok(products);
    }

    @GetMapping("/inventory/low-stock")
    public ResponseEntity<List<ProductDto>> getLowStock(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestParam(defaultValue = "10") int threshold) {
        Long sellerId = resolveSellerId(principal);
        List<ProductDto> products = sellerService.getLowStockProducts(sellerId, threshold);
        return ResponseEntity.ok(products);
    }

    @GetMapping("/orders")
    public ResponseEntity<List<Order>> getMyOrders(@AuthenticationPrincipal CustomUserPrincipal principal) {
        Long sellerId = resolveSellerId(principal);
        List<Order> orders = sellerService.getSellerOrders(sellerId);
        return ResponseEntity.ok(orders);
    }

    @PutMapping("/orders/{orderNo}/status")
    public ResponseEntity<Order> updateMyOrderStatus(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable String orderNo,
            @RequestBody Map<String, String> body) {
        Long sellerId = resolveSellerId(principal);
        Order order = sellerService.updateSellerOrderStatus(sellerId, orderNo, body.get("status"));
        return ResponseEntity.ok(order);
    }

    @GetMapping("/analytics")
    public ResponseEntity<SellerAnalyticsDto> getAnalytics(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestParam(defaultValue = "ALL_TIME") String period) {
        Long sellerId = resolveSellerId(principal);
        SellerAnalyticsDto analytics = sellerService.getSellerAnalytics(sellerId, period);
        return ResponseEntity.ok(analytics);
    }
}
