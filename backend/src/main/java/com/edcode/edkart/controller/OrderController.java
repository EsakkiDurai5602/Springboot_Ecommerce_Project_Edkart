package com.edcode.edkart.controller;

import com.edcode.edkart.dto.OrderCreated;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.OrderServices;
import com.edcode.edkart.services.SellerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @Autowired
    public OrderServices orderServices;

    @Autowired
    private SellerService sellerService;

    @PostMapping
    public ResponseEntity<?> createOrder(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody OrderRequestDto request) {
        User user = principal != null ? principal.getUser() : null;
        OrderCreated orderNo = orderServices.processOrder(user, request);
        return ResponseEntity.ok().body(orderNo);
    }

    @GetMapping("/my-orders")
    public ResponseEntity<List<Order>> getMyOrders(@AuthenticationPrincipal CustomUserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        List<Order> orders = orderServices.getUserOrders(principal.getId());
        return ResponseEntity.ok(orders);
    }

    @GetMapping("/{orderNo}")
    public ResponseEntity<?> getOrder(
            @PathVariable String orderNo,
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        if (principal == null) {
            // For backward compatibility if unauthenticated call arrives
            Order order = orderServices.getOrder(orderNo);
            return ResponseEntity.ok().body(order);
        }
        boolean isAdmin = "ADMIN".equalsIgnoreCase(principal.getRole());
        Order order = orderServices.getOrderForUser(orderNo, principal.getId(), isAdmin);
        return ResponseEntity.ok().body(order);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getAllOrders() {
        return ResponseEntity.ok().body(orderServices.getAllOrders());
    }

    @PutMapping("/{orderNo}/status")
    @PreAuthorize("hasAnyRole('SELLER', 'ADMIN')")
    public ResponseEntity<?> updateOrderStatus(
            @PathVariable String orderNo,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        String status = body.getOrDefault("status", "PROCESSING");
        if ("ADMIN".equalsIgnoreCase(principal.getRole())) {
            Order order = orderServices.updateOrderStatus(orderNo, status);
            return ResponseEntity.ok().body(order);
        }

        Long sellerId = principal.getSellerId();
        if (sellerId == null) {
            sellerId = sellerService.getProfileByUserId(principal.getId()).getId();
        }
        Order order = sellerService.updateSellerOrderStatus(sellerId, orderNo, status);
        return ResponseEntity.ok().body(order);
    }
}
