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

@RestController
@RequestMapping("/api/cart")
public class CartController {

    @Autowired
    private CartService cartService;

    @GetMapping
    public ResponseEntity<CartResponseDto> getCart(@AuthenticationPrincipal CustomUserPrincipal principal) {
        CartResponseDto cart = cartService.getCart(principal.getId());
        return ResponseEntity.ok(cart);
    }

    @PostMapping("/items")
    public ResponseEntity<CartResponseDto> addItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody AddToCartRequest request) {
        CartResponseDto cart = cartService.addItem(principal.getId(), request.getProductId(), request.getQuantity());
        return ResponseEntity.ok(cart);
    }

    @PutMapping("/items/{itemId}")
    public ResponseEntity<CartResponseDto> updateItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long itemId,
            @Valid @RequestBody UpdateCartItemRequest request) {
        CartResponseDto cart = cartService.updateItem(principal.getId(), itemId, request.getQuantity());
        return ResponseEntity.ok(cart);
    }

    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<CartResponseDto> removeItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long itemId) {
        CartResponseDto cart = cartService.removeItem(principal.getId(), itemId);
        return ResponseEntity.ok(cart);
    }

    @DeleteMapping
    public ResponseEntity<Void> clearCart(@AuthenticationPrincipal CustomUserPrincipal principal) {
        cartService.clearCart(principal.getId());
        return ResponseEntity.noContent().build();
    }
}
