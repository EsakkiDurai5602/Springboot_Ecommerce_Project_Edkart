package com.edcode.edkart.controller;

import com.edcode.edkart.dto.*;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.services.CartService;
import com.edcode.edkart.services.OrderServices;
import com.edcode.edkart.services.PaymentAttemptService;
import com.edcode.edkart.services.ProductServices;
import com.edcode.edkart.services.SellerService;
import com.edcode.edkart.services.AfterSalesService;
import com.edcode.edkart.services.AuthService;
import com.edcode.edkart.services.AdminAnalyticsService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/internal")
public class InternalBridgeController {

    @Value("${edkart.internal.secret:edkart-ai-internal-secret-key-2026}")
    private String internalSecret;

    @Autowired
    private CartService cartService;

    @Autowired
    private OrderServices orderServices;

    @Autowired
    private PaymentAttemptService paymentAttemptService;

    @Autowired
    private SellerService sellerService;

    @Autowired
    private AfterSalesService afterSalesService;

    @Autowired
    private AuthService authService;

    @Autowired
    private AdminAnalyticsService adminAnalyticsService;

    @Autowired
    private ProductServices productServices;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    private void validateInternalToken(String token) {
        if (token == null || !token.equals(internalSecret)) {
            throw new RuntimeException("Unauthorized: Invalid internal service token");
        }
    }

    // =========================================================================
    // CUSTOMER BRIDGE ENDPOINTS
    // =========================================================================

    @GetMapping("/users/{userId}/context")
    public ResponseEntity<Map<String, Object>> getCustomerContext(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        CartResponseDto cart = cartService.getCart(userId);
        List<Order> recentOrders = orderServices.getUserOrders(userId);

        Map<String, Object> context = new HashMap<>();
        context.put("userId", user.getId());
        context.put("fullName", user.getFullName());
        context.put("email", user.getEmail());
        context.put("cartItemCount", cart.getTotalItems());
        context.put("cartTotal", cart.getSubtotal());
        context.put("recentOrdersCount", recentOrders.size());
        context.put("recentOrders", recentOrders.stream().limit(5).collect(Collectors.toList()));

        return ResponseEntity.ok(context);
    }

    @GetMapping({"/users/{userId}/cart", "/customer/{userId}/cart"})
    public ResponseEntity<CartResponseDto> getUserCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(cartService.getCart(userId));
    }

    @PostMapping("/users/{userId}/cart/items")
    public ResponseEntity<CartResponseDto> addItemToUserCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @Valid @RequestBody AddToCartRequest request) {
        validateInternalToken(token);
        CartResponseDto cart = cartService.addItem(userId, request.getProductId(), request.getQuantity());
        return ResponseEntity.ok(cart);
    }

    @PutMapping("/users/{userId}/cart/items/{itemId}")
    public ResponseEntity<CartResponseDto> updateCartItem(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long itemId,
            @Valid @RequestBody UpdateCartItemRequest request) {
        validateInternalToken(token);
        CartResponseDto cart = cartService.updateItem(userId, itemId, request.getQuantity());
        return ResponseEntity.ok(cart);
    }

    @DeleteMapping("/users/{userId}/cart/items/{itemId}")
    public ResponseEntity<CartResponseDto> removeCartItem(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long itemId) {
        validateInternalToken(token);
        CartResponseDto cart = cartService.removeItem(userId, itemId);
        return ResponseEntity.ok(cart);
    }

    @GetMapping("/users/{userId}/orders")
    public ResponseEntity<List<Order>> getUserOrders(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(orderServices.getUserOrders(userId));
    }

    @GetMapping("/users/{userId}/payment-attempts")
    public ResponseEntity<List<PaymentAttemptDto>> getUserPaymentAttempts(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(paymentAttemptService.getAttemptsForUser(userId));
    }

    @GetMapping("/users/{userId}/after-sales")
    public ResponseEntity<List<AfterSalesCaseDto>> getUserAfterSales(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(afterSalesService.getCustomerCases(userId));
    }

    @GetMapping("/users/{userId}/orders/{orderNo}")
    public ResponseEntity<Order> getUserOrderDetail(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable String orderNo) {
        validateInternalToken(token);
        Order order = orderServices.getOrderForUser(orderNo, userId, false);
        return ResponseEntity.ok(order);
    }

    // =========================================================================
    // SELLER BRIDGE ENDPOINTS
    // =========================================================================

    @GetMapping("/sellers/{sellerId}/profile")
    public ResponseEntity<SellerProfile> getSellerProfile(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getProfileById(sellerId));
    }

    @GetMapping("/sellers/{sellerId}/products")
    public ResponseEntity<List<ProductDto>> getSellerProducts(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerProducts(sellerId));
    }

    @PostMapping("/sellers/{sellerId}/products")
    public ResponseEntity<ProductDto> createSellerProduct(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @Valid @RequestBody Product product) {
        validateInternalToken(token);
        return ResponseEntity.status(HttpStatus.CREATED).body(sellerService.createProduct(sellerId, product));
    }

    @PutMapping("/sellers/{sellerId}/products/{productId}")
    public ResponseEntity<ProductDto> updateSellerProduct(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long productId,
            @RequestBody Product product) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.updateProduct(sellerId, productId, product));
    }

    @PutMapping("/sellers/{sellerId}/inventory/{productId}")
    public ResponseEntity<ProductDto> updateSellerInventory(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long productId,
            @RequestBody Map<String, Integer> body) {
        validateInternalToken(token);
        int newStock = body.getOrDefault("stock", 0);
        return ResponseEntity.ok(sellerService.updateStock(sellerId, productId, newStock));
    }

    @GetMapping("/sellers/{sellerId}/inventory")
    public ResponseEntity<List<ProductDto>> getSellerInventory(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerProducts(sellerId));
    }

    @GetMapping("/sellers/{sellerId}/orders")
    public ResponseEntity<List<Order>> getSellerOrders(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerOrders(sellerId));
    }

    @GetMapping("/sellers/{sellerId}/analytics")
    public ResponseEntity<SellerAnalyticsDto> getSellerAnalytics(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @RequestParam(defaultValue = "ALL_TIME") String period) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerAnalytics(sellerId, period));
    }

    @GetMapping("/sellers/{sellerId}/after-sales")
    public ResponseEntity<List<AfterSalesCaseDto>> getSellerAfterSales(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(afterSalesService.getSellerCases(sellerId));
    }

    // =========================================================================
    // ADMIN BRIDGE ENDPOINTS (credential fields are never serialized)
    // =========================================================================

    @GetMapping("/admins/analytics")
    public ResponseEntity<AdminAnalyticsDto> getAdminAnalytics(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);
        return ResponseEntity.ok(adminAnalyticsService.getPlatformAnalytics());
    }

    @GetMapping("/admins/after-sales")
    public ResponseEntity<List<AfterSalesCaseDto>> getAdminAfterSales(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);
        return ResponseEntity.ok(afterSalesService.getAllCases());
    }

    @GetMapping("/admins/orders")
    public ResponseEntity<List<Order>> getAdminOrders(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);
        return ResponseEntity.ok(orderServices.getAllOrders());
    }

    @GetMapping("/admins/users")
    public ResponseEntity<List<UserDto>> getAdminUsers(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);
        return ResponseEntity.ok(userRepository.findAll().stream()
                .map(authService::convertToDto)
                .collect(Collectors.toList()));
    }

    // =========================================================================
    // CATALOG EXPORT FOR RAG VECTOR INGESTION
    // =========================================================================

    @GetMapping({"/catalog/export", "/catalog/sync"})
    public ResponseEntity<List<Map<String, Object>>> exportCatalogForRAG(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);

        List<Product> products = productRepository.findAll();
        List<Map<String, Object>> catalog = products.stream().map(p -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", p.getId());
            map.put("name", p.getName());
            map.put("description", p.getDescription());
            map.put("category", p.getCategory());
            map.put("price", p.getPrice());
            map.put("stock", p.getStock());
            map.put("status", p.getStatus());
            map.put("seller", p.getSeller());
            map.put("sellerId", p.getSellerProfile() != null ? p.getSellerProfile().getId() : null);
            map.put("rating", p.getRating());
            map.put("numOfReviews", p.getNumOfReviews());
            if (p.getImages() != null && !p.getImages().isEmpty()) {
                map.put("imageUrl", p.getImages().get(0).getUrl() != null ? p.getImages().get(0).getUrl() : p.getImages().get(0).getPublicId());
            }
            return map;
        }).collect(Collectors.toList());

        return ResponseEntity.ok(catalog);
    }
}
