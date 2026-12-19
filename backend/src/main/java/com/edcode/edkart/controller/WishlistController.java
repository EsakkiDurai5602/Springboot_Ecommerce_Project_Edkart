package com.edcode.edkart.controller;

import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.WishlistService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/wishlist")
public class WishlistController {

    @Autowired
    private WishlistService wishlistService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getWishlist(@AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(wishlistService.getWishlist(principal.getId()));
    }

    @PostMapping("/items")
    public ResponseEntity<Map<String, Object>> addItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        Long productId = toLong(body.get("productId"));
        if (productId == null || productId <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "Valid productId is required"));
        }
        return ResponseEntity.ok(wishlistService.addItem(principal.getId(), productId));
    }

    @PostMapping("/sync")
    public ResponseEntity<Map<String, Object>> syncItems(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        Object raw = body.get("productIds");
        List<Long> ids = raw instanceof List<?> list
                ? list.stream().map(WishlistController::toLong).filter(v -> v != null && v > 0).toList()
                : List.of();
        return ResponseEntity.ok(wishlistService.syncItems(principal.getId(), ids));
    }

    @DeleteMapping("/items/{productId}")
    public ResponseEntity<Map<String, Object>> removeItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long productId) {
        return ResponseEntity.ok(wishlistService.removeItem(principal.getId(), productId));
    }

    @DeleteMapping
    public ResponseEntity<Map<String, Object>> clearWishlist(@AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(wishlistService.clearWishlist(principal.getId()));
    }

    @PostMapping("/items/{productId}/move-to-cart")
    public ResponseEntity<Map<String, Object>> moveToCart(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long productId,
            @RequestBody(required = false) Map<String, Object> body) {
        int qty = body != null ? toInt(body.get("quantity"), 1) : 1;
        return ResponseEntity.ok(wishlistService.moveToCart(principal.getId(), productId, qty));
    }

    @PostMapping("/items/{productId}/copy-to-cart")
    public ResponseEntity<Map<String, Object>> copyToCart(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long productId,
            @RequestBody(required = false) Map<String, Object> body) {
        int qty = body != null ? toInt(body.get("quantity"), 1) : 1;
        return ResponseEntity.ok(wishlistService.copyToCart(principal.getId(), productId, qty));
    }

    private static Long toLong(Object val) {
        if (val instanceof Number n) return n.longValue();
        if (val instanceof String s) {
            try {
                return Long.parseLong(s.trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private static int toInt(Object val, int fallback) {
        if (val instanceof Number n) return n.intValue();
        if (val instanceof String s) {
            try {
                return Integer.parseInt(s.trim());
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }
}
