package com.edcode.edkart.ai;

import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Dynamic role-scoped tool catalog for EDZIA.
 * Exposes ONLY the tool definitions allowed for the authenticated caller's verified role.
 */
@Component
public class EdziaToolRegistry {

    public record ToolMeta(
            String name,
            Set<String> allowedRoles,
            boolean requiresConfirmation,
            String dataSource,
            boolean evictsCache
    ) {}

    private static final Map<String, ToolMeta> TOOLS = buildRegistry();

    private static Map<String, ToolMeta> buildRegistry() {
        Map<String, ToolMeta> m = new LinkedHashMap<>();
        Set<String> user = Set.of("ROLE_USER");
        Set<String> seller = Set.of("ROLE_SELLER");
        Set<String> admin = Set.of("ROLE_ADMIN");

        // Customer tools
        reg(m, "searchCatalog", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "compareProducts", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "getProductDetails", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "getProductReviews", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "getSellerPublicProfile", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "getCatalogFacets", user, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "checkProductStock", user, false, "RDS_DIRECT", false);
        reg(m, "addToCart", user, false, "RDS_DIRECT", false);
        reg(m, "getCart", user, false, "RDS_DIRECT", false);
        reg(m, "updateCartQuantity", user, false, "RDS_DIRECT", false);
        reg(m, "removeFromCart", user, false, "RDS_DIRECT", false);
        reg(m, "clearCart", user, true, "RDS_DIRECT", false);
        reg(m, "checkCartStock", user, false, "RDS_DIRECT", false);
        reg(m, "getWishlist", user, false, "RDS_DIRECT", false);
        reg(m, "addToWishlist", user, false, "RDS_DIRECT", false);
        reg(m, "removeFromWishlist", user, false, "RDS_DIRECT", false);
        reg(m, "clearWishlist", user, true, "RDS_DIRECT", false);
        reg(m, "copyCartItemToWishlist", user, false, "RDS_DIRECT", false);
        reg(m, "moveCartItemToWishlist", user, false, "RDS_DIRECT", false);
        reg(m, "moveWishlistItemToCart", user, false, "RDS_DIRECT", false);
        reg(m, "checkWishlistDiscounts", user, false, "RDS_DIRECT", false);
        reg(m, "listCoupons", user, false, "RDS_DIRECT", false);
        reg(m, "applyCoupon", user, false, "RDS_DIRECT", false);
        reg(m, "getCheckoutPreview", user, false, "RDS_DIRECT", false);
        reg(m, "placeOrder", user, true, "RDS_DIRECT", false);
        reg(m, "listUserOrders", user, false, "RDS_DIRECT", false);
        reg(m, "trackOrder", user, false, "RDS_DIRECT", false);
        reg(m, "cancelOrder", user, true, "RDS_DIRECT", false);
        reg(m, "reorderFromPastOrder", user, false, "RDS_DIRECT", false);
        reg(m, "getOrderInvoice", user, false, "RDS_DIRECT", false);
        reg(m, "requestReturn", user, true, "RDS_DIRECT", false);
        reg(m, "trackRefund", user, false, "RDS_DIRECT", false);
        reg(m, "addReview", user, false, "RDS_DIRECT", true);
        reg(m, "updateReview", user, false, "RDS_DIRECT", true);
        reg(m, "deleteReview", user, false, "RDS_DIRECT", true);
        reg(m, "listAddresses", user, false, "RDS_DIRECT", false);
        reg(m, "getAccountSummary", user, false, "RDS_DIRECT", false);
        reg(m, "updatePhone", user, false, "RDS_DIRECT", false);

        // Seller tools
        reg(m, "listSellerProducts", seller, false, "RDS_DIRECT", false);
        reg(m, "createProduct", seller, false, "RDS_DIRECT", true);
        reg(m, "updateProductPrice", seller, false, "RDS_DIRECT", true);
        reg(m, "updateProduct", seller, false, "RDS_DIRECT", true);
        reg(m, "updateProductStock", seller, false, "RDS_DIRECT", true);
        reg(m, "toggleProductVisibility", seller, false, "RDS_DIRECT", true);
        reg(m, "deleteProduct", seller, true, "RDS_DIRECT", true);
        reg(m, "listSellerDiscounts", seller, false, "RDS_DIRECT", false);
        reg(m, "createDiscount", seller, false, "RDS_DIRECT", true);
        reg(m, "updateDiscount", seller, false, "RDS_DIRECT", true);
        reg(m, "deactivateDiscount", seller, false, "RDS_DIRECT", true);
        reg(m, "applySlowMoverDiscount", seller, true, "RDS_DIRECT", true);
        reg(m, "bulkCategoryDiscount", seller, true, "RDS_DIRECT", true);
        reg(m, "getDiscountPerformance", seller, false, "RDS_DIRECT", false);
        reg(m, "listSellerOrders", seller, false, "RDS_DIRECT", false);
        reg(m, "getSellerOrder", seller, false, "RDS_DIRECT", false);
        reg(m, "updateFulfillmentStatus", seller, false, "RDS_DIRECT", false);
        reg(m, "addTrackingNumber", seller, false, "RDS_DIRECT", false);
        reg(m, "listSellerReturns", seller, false, "RDS_DIRECT", false);
        reg(m, "approveReturn", seller, true, "RDS_DIRECT", false);
        reg(m, "rejectReturn", seller, true, "RDS_DIRECT", false);
        reg(m, "getSellerAnalytics", seller, false, "RDS_DIRECT", false);
        reg(m, "getSellerReviews", seller, false, "RDS_DIRECT", false);
        reg(m, "replyToReview", seller, false, "RDS_DIRECT", true);
        reg(m, "getSellerProfile", seller, false, "REDIS_CACHE_ASIDE", false);
        reg(m, "updateSellerProfile", seller, false, "RDS_DIRECT", true);
        reg(m, "getSellerPayouts", seller, false, "RDS_DIRECT", false);

        // Admin tools
        reg(m, "listPendingSellers", admin, false, "RDS_DIRECT", false);
        reg(m, "getSellerApplication", admin, false, "RDS_DIRECT", false);
        reg(m, "approveSeller", admin, true, "RDS_DIRECT", false);
        reg(m, "rejectSeller", admin, true, "RDS_DIRECT", false);
        reg(m, "searchUsers", admin, false, "RDS_DIRECT", false);
        reg(m, "listUsers", admin, false, "RDS_DIRECT", false);
        reg(m, "listSellers", admin, false, "RDS_DIRECT", false);
        reg(m, "suspendUser", admin, true, "RDS_DIRECT", false);
        reg(m, "unsuspendUser", admin, true, "RDS_DIRECT", false);
        reg(m, "suspendSeller", admin, true, "RDS_DIRECT", false);
        reg(m, "restoreSeller", admin, true, "RDS_DIRECT", false);
        reg(m, "getUserMetrics", admin, false, "RDS_DIRECT", false);
        reg(m, "listFlaggedProducts", admin, false, "RDS_DIRECT", false);
        reg(m, "approveProduct", admin, false, "RDS_DIRECT", true);
        reg(m, "unpublishProduct", admin, true, "RDS_DIRECT", true);
        reg(m, "restoreProduct", admin, false, "RDS_DIRECT", true);
        reg(m, "deleteProductAdmin", admin, true, "RDS_DIRECT", true);
        reg(m, "listReportedReviews", admin, false, "RDS_DIRECT", false);
        reg(m, "removeReviewAdmin", admin, true, "RDS_DIRECT", true);
        reg(m, "dismissReviewReport", admin, false, "RDS_DIRECT", false);
        reg(m, "scanSuspiciousDiscounts", admin, false, "RDS_DIRECT", false);
        reg(m, "findDuplicateListings", admin, false, "RDS_DIRECT", false);
        reg(m, "bulkUnpublishSellerProducts", admin, true, "RDS_DIRECT", true);
        reg(m, "listDisputedOrders", admin, false, "RDS_DIRECT", false);
        reg(m, "listStuckOrders", admin, false, "RDS_DIRECT", false);
        reg(m, "inspectOrderAdmin", admin, false, "RDS_DIRECT", false);
        reg(m, "issueAdminRefund", admin, true, "RDS_DIRECT", false);
        reg(m, "cancelOrderAdmin", admin, true, "RDS_DIRECT", false);
        reg(m, "listHighValueOrders", admin, false, "RDS_DIRECT", false);
        reg(m, "listFailedPayments", admin, false, "RDS_DIRECT", false);
        reg(m, "getPendingRefundSummary", admin, false, "RDS_DIRECT", false);
        reg(m, "escalateReturn", admin, false, "RDS_DIRECT", false);
        reg(m, "resolveDispute", admin, false, "RDS_DIRECT", false);
        reg(m, "listDelayedShipments", admin, false, "RDS_DIRECT", false);
        reg(m, "listPlatformCoupons", admin, false, "RDS_DIRECT", false);
        reg(m, "createPlatformCoupon", admin, true, "RDS_DIRECT", false);
        reg(m, "deactivatePlatformCoupon", admin, true, "RDS_DIRECT", false);
        reg(m, "extendPlatformCoupon", admin, false, "RDS_DIRECT", false);
        reg(m, "getCouponUsage", admin, false, "RDS_DIRECT", false);
        reg(m, "getPlatformMetrics", admin, false, "RDS_DIRECT", false);
        reg(m, "listAuditLogs", admin, false, "RDS_DIRECT", false);
        reg(m, "getSystemHealthSummary", admin, false, "RDS_DIRECT", false);

        return Collections.unmodifiableMap(m);
    }

    private static void reg(Map<String, ToolMeta> map, String name, Set<String> roles, boolean confirm, String ds, boolean evicts) {
        map.put(name, new ToolMeta(name, roles, confirm, ds, evicts));
    }

    public static String normalizeRole(String role) {
        if (role == null || role.isBlank()) return "ROLE_USER";
        String upper = role.trim().toUpperCase();
        return upper.startsWith("ROLE_") ? upper : "ROLE_" + upper;
    }

    public ToolMeta getTool(String name) {
        return TOOLS.get(name);
    }

    public boolean isAllowedForRole(String toolName, String role) {
        ToolMeta meta = TOOLS.get(toolName);
        if (meta == null) return false;
        return meta.allowedRoles().contains(normalizeRole(role));
    }

    public List<ToolMeta> getToolsForRole(String role) {
        String normalized = normalizeRole(role);
        return TOOLS.values().stream()
                .filter(t -> t.allowedRoles().contains(normalized))
                .toList();
    }
}
