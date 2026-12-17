package com.edcode.edkart.controller;

import com.edcode.edkart.dto.AddToCartRequest;
import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.dto.UpdateCartItemRequest;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.CartService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/cart")
public class CartController {

    @Autowired
    private CartService cartService;

    @GetMapping
    public ResponseEntity<CartResponseDto> getCart(@AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getCart(principal.getId()));
    }

    @GetMapping("/selected")
    public ResponseEntity<CartResponseDto> getSelectedCart(@AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getSelectedCart(principal.getId()));
    }

    @PostMapping("/items")
    public ResponseEntity<CartResponseDto> addItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody AddToCartRequest request) {
        return ResponseEntity.ok(cartService.addItem(principal.getId(), request.getProductId(), request.getQuantity()));
    }

    @PutMapping("/items/{itemId}")
    public ResponseEntity<CartResponseDto> updateItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long itemId,
            @Valid @RequestBody UpdateCartItemRequest request) {
        return ResponseEntity.ok(cartService.updateItem(principal.getId(), itemId, request.getQuantity()));
    }

    @PatchMapping("/items/{itemId}/select")
    public ResponseEntity<CartResponseDto> toggleItemSelection(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long itemId,
            @RequestBody Map<String, Boolean> body) {
        boolean selected = body.getOrDefault("selected", true);
        return ResponseEntity.ok(cartService.toggleItemSelection(principal.getId(), itemId, selected));
    }

    @PatchMapping("/select-all")
    public ResponseEntity<CartResponseDto> selectAll(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Boolean> body) {
        boolean selected = body.getOrDefault("selected", true);
        return ResponseEntity.ok(cartService.selectAll(principal.getId(), selected));
    }

    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<CartResponseDto> removeItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long itemId) {
        return ResponseEntity.ok(cartService.removeItem(principal.getId(), itemId));
    }

    @DeleteMapping
    public ResponseEntity<Void> clearCart(@AuthenticationPrincipal CustomUserPrincipal principal) {
        cartService.clearCart(principal.getId());
        return ResponseEntity.noContent().build();
    }
}
