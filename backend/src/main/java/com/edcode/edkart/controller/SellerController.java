package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerAnalyticsDto;
import com.edcode.edkart.dto.AfterSalesActionDto;
import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.SellerService;
import com.edcode.edkart.services.AfterSalesService;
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

    @Autowired
    private AfterSalesService afterSalesService;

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
            @RequestBody Product product) {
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

    @PostMapping("/orders/{orderNo}/collect-cod")
    public ResponseEntity<Order> confirmCodCollection(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable String orderNo) {
        Long sellerId = resolveSellerId(principal);
        return ResponseEntity.ok(sellerService.confirmCodCollection(sellerId, orderNo));
    }

    @GetMapping("/after-sales")
    public ResponseEntity<List<AfterSalesCaseDto>> getAfterSalesCases(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(afterSalesService.getSellerCases(resolveSellerId(principal)));
    }

    @PutMapping("/after-sales/{caseId}/decision")
    public ResponseEntity<AfterSalesCaseDto> decideAfterSalesCase(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long caseId,
            @RequestBody AfterSalesActionDto action) {
        return ResponseEntity.ok(afterSalesService.decideCase(resolveSellerId(principal), caseId, principal.getUser(), action));
    }

    @PutMapping("/after-sales/{caseId}/received")
    public ResponseEntity<AfterSalesCaseDto> receiveReturn(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long caseId,
            @RequestBody AfterSalesActionDto action) {
        return ResponseEntity.ok(afterSalesService.receiveReturn(resolveSellerId(principal), caseId, principal.getUser(), action));
    }

    @PostMapping("/after-sales/{caseId}/cod-refund")
    public ResponseEntity<AfterSalesCaseDto> recordCodRefund(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long caseId,
            @RequestBody AfterSalesActionDto action) {
        return ResponseEntity.ok(afterSalesService.recordCodRefund(resolveSellerId(principal), caseId, principal.getUser(), action));
    }

    @PostMapping("/after-sales/{caseId}/refund/retry")
    public ResponseEntity<AfterSalesCaseDto> retryRefund(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long caseId) {
        return ResponseEntity.ok(afterSalesService.retryRefund(resolveSellerId(principal), caseId, principal.getUser()));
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
