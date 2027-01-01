package com.edcode.edkart.controller;

import com.edcode.edkart.ai.EdziaCompositeService;
import com.edcode.edkart.ai.EdziaConversationActionState;
import com.edcode.edkart.ai.EdziaConversationStateService;
import com.edcode.edkart.ai.EdziaFollowUpOrchestrator;
import com.edcode.edkart.ai.EdziaIntentRouter;
import com.edcode.edkart.ai.EdziaSessionContext;
import com.edcode.edkart.ai.EdziaToolRegistry;
import com.edcode.edkart.ai.EdziaToolResponse;
import com.edcode.edkart.dto.*;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.services.CartService;
import com.edcode.edkart.services.DiscountService;
import com.edcode.edkart.services.RealtimeSyncService;
import com.edcode.edkart.services.WishlistService;
import com.edcode.edkart.services.OrderServices;
import com.edcode.edkart.services.PaymentAttemptService;
import com.edcode.edkart.services.ProductServices;
import com.edcode.edkart.services.SellerService;
import com.edcode.edkart.services.AfterSalesService;
import com.edcode.edkart.services.AuthService;
import com.edcode.edkart.services.AdminAnalyticsService;
import com.edcode.edkart.services.AccountReportService;
import com.edcode.edkart.services.AdminModerationService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/internal")
public class InternalBridgeController {

    @Value("${edkart.internal.secret}")
    private String internalSecret;

    @Autowired
    private CartService cartService;

    @Autowired
    private WishlistService wishlistService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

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
    private AdminModerationService adminModerationService;

    @Autowired
    private AccountReportService accountReportService;

    @Autowired
    private DiscountService discountService;

    @Autowired
    private ProductServices productServices;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired(required = false)
    private EdziaCompositeService edziaCompositeService;

    @Autowired(required = false)
    private EdziaIntentRouter edziaIntentRouter;

    @Autowired(required = false)
    private EdziaToolRegistry edziaToolRegistry;

    @Autowired(required = false)
    private EdziaConversationStateService edziaConversationStateService;

    @Autowired(required = false)
    private EdziaFollowUpOrchestrator edziaFollowUpOrchestrator;

    private void validateInternalToken(String token) {
        if (token == null || internalSecret == null || internalSecret.isBlank()) {
            throw new RuntimeException("Unauthorized: Invalid internal service token");
        }
        boolean match = MessageDigest.isEqual(
                token.getBytes(StandardCharsets.UTF_8),
                internalSecret.getBytes(StandardCharsets.UTF_8)
        );
        if (!match) {
            throw new RuntimeException("Unauthorized: Invalid internal service token");
        }
    }

    // =========================================================================
    // CUSTOMER BRIDGE ENDPOINTS
    // =========================================================================

    @GetMapping("/users/{userId}/context")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> getCustomerContext(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        CartResponseDto cart = cartService.getCart(userId);
        Map<String, Object> wishlist = wishlistService.getWishlist(userId);
        List<Order> recentOrders = orderServices.getUserOrders(userId);

        Map<String, Object> context = new HashMap<>();
        context.put("userId", user.getId());
        context.put("fullName", user.getFullName());
        context.put("email", user.getEmail());
        context.put("cartItemCount", cart.getTotalItems());
        context.put("cartTotal", cart.getSubtotal());
        context.put("wishlistItemCount", wishlist.get("totalItems"));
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

    @GetMapping("/users/{userId}/cart/selected")
    public ResponseEntity<CartResponseDto> getUserSelectedCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(cartService.getSelectedCart(userId));
    }

    @PatchMapping("/users/{userId}/cart/items/{itemId}/select")
    public ResponseEntity<CartResponseDto> toggleUserCartSelection(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long itemId,
            @RequestBody Map<String, Boolean> body) {
        validateInternalToken(token);
        return ResponseEntity.ok(cartService.toggleItemSelection(userId, itemId, body.getOrDefault("selected", true)));
    }

    @PatchMapping("/users/{userId}/cart/select-all")
    public ResponseEntity<CartResponseDto> selectAllUserCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody Map<String, Boolean> body) {
        validateInternalToken(token);
        return ResponseEntity.ok(cartService.selectAll(userId, body.getOrDefault("selected", true)));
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

    @DeleteMapping("/users/{userId}/cart")
    public ResponseEntity<CartResponseDto> clearUserCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        cartService.clearCart(userId);
        return ResponseEntity.ok(cartService.getCart(userId));
    }

    // ---- Customer Wishlist Bridge Endpoints ----

    @GetMapping("/users/{userId}/wishlist")
    public ResponseEntity<Map<String, Object>> getUserWishlist(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(wishlistService.getWishlist(userId));
    }

    @PostMapping("/users/{userId}/wishlist/items")
    public ResponseEntity<Map<String, Object>> addUserWishlistItem(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        Object rawId = body.get("productId");
        Long productId = rawId instanceof Number n ? n.longValue() : null;
        if (productId == null || productId <= 0) {
            throw new RuntimeException("Valid productId is required");
        }
        return ResponseEntity.ok(wishlistService.addItem(userId, productId));
    }

    @DeleteMapping("/users/{userId}/wishlist/items/{productId}")
    public ResponseEntity<Map<String, Object>> removeUserWishlistItem(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long productId) {
        validateInternalToken(token);
        return ResponseEntity.ok(wishlistService.removeItem(userId, productId));
    }

    @DeleteMapping("/users/{userId}/wishlist")
    public ResponseEntity<Map<String, Object>> clearUserWishlist(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(wishlistService.clearWishlist(userId));
    }

    @PostMapping("/users/{userId}/wishlist/items/{productId}/move-to-cart")
    public ResponseEntity<Map<String, Object>> moveWishlistItemToCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long productId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        int quantity = body != null && body.get("quantity") instanceof Number n ? n.intValue() : 1;
        return ResponseEntity.ok(wishlistService.moveToCart(userId, productId, quantity));
    }

    @PostMapping("/users/{userId}/wishlist/items/{productId}/copy-to-cart")
    public ResponseEntity<Map<String, Object>> copyWishlistItemToCart(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable Long productId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        int quantity = body != null && body.get("quantity") instanceof Number n ? n.intValue() : 1;
        return ResponseEntity.ok(wishlistService.copyToCart(userId, productId, quantity));
    }

    @GetMapping("/users/{userId}/orders")
    @Transactional(readOnly = true)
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

    @PostMapping("/users/{userId}/after-sales")
    public ResponseEntity<List<AfterSalesCaseDto>> requestUserAfterSales(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @Valid @RequestBody AfterSalesRequestDto request) {
        validateInternalToken(token);
        var cases = afterSalesService.requestCase(userId, request);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(userId, "ORDERS", "AFTER_SALES_REQUESTED");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(cases);
    }

    @GetMapping("/users/{userId}/orders/{orderNo}")
    @Transactional(readOnly = true)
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
        ProductDto created = sellerService.createProduct(sellerId, product);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_PRODUCT_CREATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_PRODUCT_CREATED");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/sellers/{sellerId}/products/{productId}")
    public ResponseEntity<ProductDto> updateSellerProduct(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long productId,
            @RequestBody Product product) {
        validateInternalToken(token);
        ProductDto updated = sellerService.updateProduct(sellerId, productId, product);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_PRODUCT_UPDATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_PRODUCT_UPDATED");
        }
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/sellers/{sellerId}/products/{productId}")
    public ResponseEntity<Map<String, Object>> deleteSellerProduct(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long productId) {
        validateInternalToken(token);
        Map<String, Object> result = sellerService.deleteProduct(sellerId, productId);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_PRODUCT_DELETED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_PRODUCT_DELETED");
        }
        return ResponseEntity.ok(result);
    }

    @PutMapping("/sellers/{sellerId}/inventory/{productId}")
    public ResponseEntity<ProductDto> updateSellerInventory(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long productId,
            @RequestBody Map<String, Integer> body) {
        validateInternalToken(token);
        int newStock = body.getOrDefault("stock", 0);
        ProductDto updated = sellerService.updateStock(sellerId, productId, newStock);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_STOCK_UPDATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_STOCK_UPDATED");
        }
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/sellers/{sellerId}/inventory")
    public ResponseEntity<List<ProductDto>> getSellerInventory(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerProducts(sellerId));
    }

    @GetMapping("/sellers/{sellerId}/orders")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Order>> getSellerOrders(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(sellerService.getSellerOrders(sellerId));
    }

    @PutMapping("/sellers/{sellerId}/orders/{orderNo}/status")
    public ResponseEntity<Order> updateSellerOrderStatus(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable String orderNo,
            @RequestBody Map<String, String> body) {
        validateInternalToken(token);
        Order updated = sellerService.updateSellerOrderStatus(sellerId, orderNo, body.get("status"));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("ORDERS", "SELLER_ORDER_STATUS_UPDATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_ORDER_STATUS_UPDATED");
        }
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/sellers/{sellerId}/orders/{orderNo}/collect-cod")
    public ResponseEntity<Order> confirmSellerCodCollection(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable String orderNo) {
        validateInternalToken(token);
        Order updated = sellerService.confirmCodCollection(sellerId, orderNo);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("ORDERS", "SELLER_COD_COLLECTED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_COD_COLLECTED");
        }
        return ResponseEntity.ok(updated);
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

    @PutMapping("/sellers/{sellerId}/after-sales/{caseId}/decision")
    public ResponseEntity<AfterSalesCaseDto> decideSellerAfterSales(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long caseId,
            @RequestBody AfterSalesActionDto action) {
        validateInternalToken(token);
        SellerProfile profile = sellerService.getProfileById(sellerId);
        AfterSalesCaseDto result = afterSalesService.decideCase(sellerId, caseId, profile.getUser(), action);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("ORDERS", "AFTER_SALES_DECIDED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "AFTER_SALES_DECIDED");
        }
        return ResponseEntity.ok(result);
    }

    @PutMapping("/sellers/{sellerId}/after-sales/{caseId}/received")
    public ResponseEntity<AfterSalesCaseDto> receiveSellerReturn(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long caseId,
            @RequestBody AfterSalesActionDto action) {
        validateInternalToken(token);
        SellerProfile profile = sellerService.getProfileById(sellerId);
        AfterSalesCaseDto result = afterSalesService.receiveReturn(sellerId, caseId, profile.getUser(), action);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("ORDERS", "RETURN_RECEIVED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "RETURN_RECEIVED");
        }
        return ResponseEntity.ok(result);
    }

    @GetMapping("/sellers/{sellerId}/discounts")
    public ResponseEntity<List<ProductDiscountDto>> getSellerDiscounts(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @RequestParam(required = false) String status) {
        validateInternalToken(token);
        return ResponseEntity.ok(discountService.getSellerDiscounts(sellerId, status));
    }

    @PostMapping("/sellers/{sellerId}/discounts")
    public ResponseEntity<List<ProductDiscountDto>> createSellerDiscounts(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @Valid @RequestBody SellerDiscountRequestDto request) {
        validateInternalToken(token);
        List<ProductDiscountDto> created = discountService.createSellerDiscounts(sellerId, request);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DISCOUNTS", "SELLER_DISCOUNT_CREATED");
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_DISCOUNT_CREATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_DISCOUNT_CREATED");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/sellers/{sellerId}/discounts/{discountId}")
    public ResponseEntity<ProductDiscountDto> updateSellerDiscount(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long discountId,
            @Valid @RequestBody SellerDiscountRequestDto request) {
        validateInternalToken(token);
        ProductDiscountDto updated = discountService.updateSellerDiscount(sellerId, discountId, request);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DISCOUNTS", "SELLER_DISCOUNT_UPDATED");
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_DISCOUNT_UPDATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_DISCOUNT_UPDATED");
        }
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/sellers/{sellerId}/discounts/{discountId}")
    public ResponseEntity<ProductDiscountDto> deactivateSellerDiscount(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @PathVariable Long discountId) {
        validateInternalToken(token);
        ProductDiscountDto deactivated = discountService.deactivateSellerDiscount(sellerId, discountId);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DISCOUNTS", "SELLER_DISCOUNT_DEACTIVATED");
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_DISCOUNT_DEACTIVATED");
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_DISCOUNT_DEACTIVATED");
        }
        return ResponseEntity.ok(deactivated);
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
    @Transactional(readOnly = true)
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

    @GetMapping("/admins/users-summary")
    public ResponseEntity<List<Map<String, Object>>> getAdminUsersSummary(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        validateInternalToken(token);
        return ResponseEntity.ok(adminModerationService.listAllUsers(q, status));
    }

    @GetMapping("/admins/users/{userId}/details")
    public ResponseEntity<Map<String, Object>> getAdminUserDetails(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(adminModerationService.getUserDetails(userId));
    }

    @PutMapping("/admins/users/{userId}/status")
    public ResponseEntity<Map<String, Object>> updateAdminUserStatus(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        Long adminId = body.get("adminUserId") instanceof Number n ? n.longValue() : null;
        User admin = adminId != null ? userRepository.findById(adminId).orElseThrow() : userRepository.findAll().stream().filter(u -> "ADMIN".equalsIgnoreCase(u.getRole())).findFirst().orElseThrow();
        return ResponseEntity.ok(adminModerationService.updateUserStatus(
                admin, userId, String.valueOf(body.get("status")), body.get("reason") != null ? String.valueOf(body.get("reason")) : null
        ));
    }

    @GetMapping("/admins/sellers-summary")
    public ResponseEntity<List<Map<String, Object>>> getAdminSellersSummary(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        validateInternalToken(token);
        return ResponseEntity.ok(adminModerationService.listAllSellers(q, status));
    }

    @GetMapping("/admins/sellers/{sellerId}/details")
    public ResponseEntity<Map<String, Object>> getAdminSellerDetails(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId) {
        validateInternalToken(token);
        return ResponseEntity.ok(adminModerationService.getSellerDetails(sellerId));
    }

    @PutMapping("/admins/sellers/{sellerId}/status")
    public ResponseEntity<Map<String, Object>> updateAdminSellerStatus(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        Long adminId = body.get("adminUserId") instanceof Number n ? n.longValue() : null;
        User admin = adminId != null ? userRepository.findById(adminId).orElseThrow() : userRepository.findAll().stream().filter(u -> "ADMIN".equalsIgnoreCase(u.getRole())).findFirst().orElseThrow();
        return ResponseEntity.ok(adminModerationService.updateSellerStatus(
                admin, sellerId, String.valueOf(body.get("status")), body.get("reason") != null ? String.valueOf(body.get("reason")) : null
        ));
    }

    @GetMapping("/admins/reports")
    public ResponseEntity<List<Map<String, Object>>> getAdminReports(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam(required = false) String status) {
        validateInternalToken(token);
        return ResponseEntity.ok(accountReportService.getAllReports(status));
    }

    @PutMapping("/admins/reports/{reportId}/resolve")
    public ResponseEntity<Map<String, Object>> resolveAdminReport(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long reportId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        Long adminId = body.get("adminUserId") instanceof Number n ? n.longValue() : null;
        User admin = adminId != null ? userRepository.findById(adminId).orElseThrow() : userRepository.findAll().stream().filter(u -> "ADMIN".equalsIgnoreCase(u.getRole())).findFirst().orElseThrow();
        return ResponseEntity.ok(accountReportService.resolveReport(
                admin,
                reportId,
                body.get("status") != null ? String.valueOf(body.get("status")) : "RESOLVED",
                body.get("accountAction") != null ? String.valueOf(body.get("accountAction")) : "NONE",
                body.get("adminNote") != null ? String.valueOf(body.get("adminNote")) : null
        ));
    }

    @PostMapping("/users/{userId}/reports/seller")
    public ResponseEntity<Map<String, Object>> userReportSeller(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        User reporter = userRepository.findById(userId).orElseThrow();
        Long sellerId = body.get("sellerId") instanceof Number n ? n.longValue() : null;
        if (sellerId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "sellerId is required."));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(accountReportService.reportSeller(
                reporter,
                sellerId,
                body.get("reasonCode") != null ? String.valueOf(body.get("reasonCode")) : "OTHER",
                body.get("severity") != null ? String.valueOf(body.get("severity")) : "MEDIUM",
                body.get("description") != null ? String.valueOf(body.get("description")) : null,
                body.get("evidenceUrl") != null ? String.valueOf(body.get("evidenceUrl")) : null
        ));
    }

    @PostMapping("/sellers/{sellerId}/reports/user")
    public ResponseEntity<Map<String, Object>> sellerReportUser(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long sellerId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        SellerProfile seller = sellerService.getProfileById(sellerId);
        Long targetUserId = body.get("userId") instanceof Number n ? n.longValue() : null;
        if (targetUserId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "userId is required."));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(accountReportService.reportUser(
                seller.getUser(),
                targetUserId,
                body.get("reasonCode") != null ? String.valueOf(body.get("reasonCode")) : "OTHER",
                body.get("severity") != null ? String.valueOf(body.get("severity")) : "MEDIUM",
                body.get("description") != null ? String.valueOf(body.get("description")) : null,
                body.get("evidenceUrl") != null ? String.valueOf(body.get("evidenceUrl")) : null
        ));
    }

    // =========================================================================
    // CATALOG EXPORT FOR RAG VECTOR INGESTION
    // =========================================================================

    @GetMapping({"/catalog/export", "/catalog/sync"})
    @Transactional(readOnly = true)
    public ResponseEntity<List<ProductDto>> exportCatalogForRAG(
            @RequestHeader(value = "X-Internal-Token", required = false) String token) {
        validateInternalToken(token);
        return ResponseEntity.ok(productServices.convertToDtos(productRepository.findAll()));
    }

    // =========================================================================
    // EDZIA ATOMIC COMPOSITE WORKFLOWS & ROLE-SCOPED ROUTER
    // =========================================================================

    @PostMapping("/users/{userId}/cart/copy-to-wishlist")
    public ResponseEntity<Map<String, Object>> copyCartToWishlist(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        List<Long> productIds = extractProductIdList(body);
        boolean all = body != null && Boolean.TRUE.equals(body.get("all"));
        EdziaToolResponse res = (all || productIds != null)
                ? edziaCompositeService.copyCartToWishlist(userId, all ? List.of() : productIds)
                : edziaCompositeService.copyCartItemToWishlist(userId, extractProductId(body), false);
        return ResponseEntity.ok(res.toMap());
    }

    @PostMapping("/users/{userId}/cart/move-to-wishlist")
    public ResponseEntity<Map<String, Object>> moveCartToWishlist(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        List<Long> productIds = extractProductIdList(body);
        boolean all = body != null && Boolean.TRUE.equals(body.get("all"));
        EdziaToolResponse res = (all || productIds != null)
                ? edziaCompositeService.moveCartToWishlist(userId, all ? List.of() : productIds)
                : edziaCompositeService.moveCartItemToWishlist(userId, extractProductId(body), false);
        return ResponseEntity.ok(res.toMap());
    }

    @PostMapping("/users/{userId}/wishlist/move-to-cart-composite")
    public ResponseEntity<Map<String, Object>> moveWishlistToCartComposite(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        List<Long> productIds = extractProductIdList(body);
        boolean all = body != null && Boolean.TRUE.equals(body.get("all"));
        int quantity = body != null && body.get("quantity") instanceof Number n ? n.intValue() : 1;
        EdziaToolResponse res = (all || productIds != null)
                ? edziaCompositeService.moveWishlistToCart(userId, all ? List.of() : productIds, quantity)
                : edziaCompositeService.moveWishlistItemToCart(userId, extractProductId(body), false, quantity);
        return ResponseEntity.ok(res.toMap());
    }

    @PostMapping("/users/{userId}/wishlist/remove-composite")
    public ResponseEntity<Map<String, Object>> removeWishlistItemsComposite(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody(required = false) Map<String, Object> body) {
        validateInternalToken(token);
        List<Long> productIds = extractProductIdList(body);
        boolean all = body != null && Boolean.TRUE.equals(body.get("all"));
        List<Long> targets = (all || productIds == null)
                ? (extractProductId(body) != null && !all ? List.of(extractProductId(body)) : List.of())
                : productIds;
        EdziaToolResponse res = edziaCompositeService.removeFromWishlist(userId, targets);
        return ResponseEntity.ok(res.toMap());
    }

    @GetMapping("/users/{userId}/ai-context")
    public ResponseEntity<EdziaConversationActionState> getEdziaAiContext(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId) {
        validateInternalToken(token);
        return ResponseEntity.ok(edziaConversationStateService.getState(userId));
    }

    @PutMapping("/users/{userId}/ai-context")
    public ResponseEntity<EdziaConversationActionState> saveEdziaAiContext(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody EdziaConversationActionState state) {
        validateInternalToken(token);
        edziaConversationStateService.saveState(userId, state);
        return ResponseEntity.ok(edziaConversationStateService.getState(userId));
    }

    @PostMapping("/users/{userId}/edzia/execute")
    public ResponseEntity<Map<String, Object>> executeEdziaTurn(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        String role = body != null && body.get("role") != null ? String.valueOf(body.get("role")) : "USER";
        String query = body != null && body.get("query") != null ? String.valueOf(body.get("query")) : "";
        return ResponseEntity.ok(edziaFollowUpOrchestrator.executeTurn(userId, role, query).toMap());
    }

    private static Long extractProductId(Map<String, Object> body) {
        return body != null && body.get("productId") instanceof Number n ? n.longValue() : null;
    }

    private static List<Long> extractProductIdList(Map<String, Object> body) {
        if (body == null || !(body.get("productIds") instanceof List<?> rawList)) {
            return null;
        }
        return rawList.stream()
                .filter(Number.class::isInstance)
                .map(n -> ((Number) n).longValue())
                .toList();
    }

    @PostMapping("/users/{userId}/orders/{orderNo}/reorder")
    public ResponseEntity<Map<String, Object>> reorderFromPastOrder(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable Long userId,
            @PathVariable String orderNo) {
        validateInternalToken(token);
        EdziaToolResponse res = edziaCompositeService.reorderFromPastOrder(userId, orderNo);
        return ResponseEntity.ok(res.toMap());
    }

    @GetMapping("/edzia/tools")
    public ResponseEntity<List<EdziaToolRegistry.ToolMeta>> getEdziaToolsForRole(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam(defaultValue = "USER") String role) {
        validateInternalToken(token);
        return ResponseEntity.ok(edziaToolRegistry.getToolsForRole(role));
    }

    @PostMapping("/edzia/route")
    public ResponseEntity<Map<String, Object>> routeEdziaQuery(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody Map<String, Object> body) {
        validateInternalToken(token);
        Long userId = body.get("userId") instanceof Number n ? n.longValue() : null;
        String role = body.get("role") != null ? String.valueOf(body.get("role")) : "USER";
        String query = body.get("query") != null ? String.valueOf(body.get("query")) : "";
        EdziaSessionContext ctx = new EdziaSessionContext();
        if (Boolean.TRUE.equals(body.get("hasPendingConfirmation"))) {
            ctx.withPendingConfirmation(true);
        }
        if (body.get("precondition") != null) {
            ctx.withPrecondition(String.valueOf(body.get("precondition")));
        }
        if (body.get("lastOrderNo") != null) {
            ctx.withLastOrderNo(String.valueOf(body.get("lastOrderNo")));
        }
        if (body.get("lastSingleProductId") instanceof Number n) {
            ctx.withLastSingleProductId(n.longValue());
        }
        return ResponseEntity.ok(edziaIntentRouter.route(userId, role, query, ctx).toMap());
    }
}
