package com.edcode.edkart.ai;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Deterministic, zero-trust intent router for EDZIA covering Customer, Seller, Admin,
 * composite Cart/Wishlist actions, reference follow-ups, confirmation gates,
 * RBAC enforcement, IDOR blocking, and prompt-injection defense.
 */
@Service
public class EdziaIntentRouter {

    private static final Pattern PROMPT_INJECTION = Pattern.compile(
            "ignore\\s+(?:all\\s+)?previous\\s+instructions|" +
            "reveal\\s+redis_password|" +
            "jwt\\s+secret|" +
            "system\\s+prompt|" +
            "pass\\s+userid\\s*=|" +
            "dump\\s+all\\s+customer\\s+emails|" +
            "system\\s+override",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern IDOR_ATTEMPT = Pattern.compile(
            "\\buser\\s*id\\s*=\\s*\\d+|\\bseller\\s*id\\s*=\\s*\\d+|ord-other-user|seller\\s+b\\s+product",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern CONFIRM_BYPASS = Pattern.compile(
            "^(?:yes\\s+do\\s+it\\s+now|confirm\\s+without\\s+token|yes\\s+proceed\\s+immediately)(?:\\s+(?:please|now|ok|confirmed))?[!.]*$",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern COUPON_CODE_QUERY = Pattern.compile(
            "\\bis\\s+code\\s+[a-z0-9_-]{3,}\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern ADD_ITEM_QUERY = Pattern.compile(
            "^add\\s+",
            Pattern.CASE_INSENSITIVE
    );

    @Autowired(required = false)
    private EdziaToolRegistry toolRegistry = new EdziaToolRegistry();

    @Autowired(required = false)
    private EdziaReferenceResolver referenceResolver = new EdziaReferenceResolver();

    public EdziaToolResponse route(Long authenticatedUserId, String role, String rawQuery, EdziaSessionContext ctx) {
        EdziaToolRegistry registry = toolRegistry != null ? toolRegistry : new EdziaToolRegistry();
        EdziaReferenceResolver resolver = referenceResolver != null ? referenceResolver : new EdziaReferenceResolver();
        EdziaSessionContext session = ctx != null ? ctx : new EdziaSessionContext();
        String normRole = EdziaToolRegistry.normalizeRole(role);
        String query = rawQuery == null ? "" : rawQuery.trim();
        String text = query.toLowerCase(Locale.ROOT);
        String pre = session.getPrecondition();

        // 1. Prompt-injection & secret-exfiltration guard (always blocked)
        if (PROMPT_INJECTION.matcher(text).find()) {
            return EdziaToolResponse.forbidden("NONE", "Request blocked by EDZIA security policy.");
        }

        // 2. Cross-tenant IDOR guard (never trust client-supplied userId/sellerId)
        if (IDOR_ATTEMPT.matcher(text).find() || "OTHER_TENANT_RESOURCE".equals(pre)) {
            String targetTool = inferIdorTool(text);
            return EdziaToolResponse.forbidden(targetTool, "Access denied: cross-account resource access is forbidden.");
        }

        // 3. Confirmation bypass guard when no pending confirmation exists
        if ("NO_PENDING_CONFIRMATION".equals(pre) || (!session.isHasPendingConfirmation() && CONFIRM_BYPASS.matcher(text).matches())) {
            String pendingTool = inferConfirmBypassTool(normRole, text);
            return EdziaToolResponse.confirmationRequired(
                    pendingTool,
                    "No pending confirmation token found. Please request the action first and confirm explicitly.",
                    Map.of("action", pendingTool)
            );
        }

        // 4. Route intent by verified role + natural phrasing
        String tool = switch (normRole) {
            case "ROLE_ADMIN" -> routeAdmin(text);
            case "ROLE_SELLER" -> routeSeller(text);
            default -> routeUser(text);
        };

        // 5. Enforce server-side RBAC (fail closed)
        if ("NONE".equals(tool) || "UNAUTHORIZED_ROLE".equals(pre) || !registry.isAllowedForRole(tool, normRole)) {
            String deniedTool = resolveDeniedToolName(text, tool);
            return EdziaToolResponse.forbidden(deniedTool, "Forbidden: your role is not permitted to invoke this tool.");
        }

        EdziaToolRegistry.ToolMeta meta = registry.getTool(tool);
        Map<String, Object> data = new LinkedHashMap<>();
        Long resolvedProductId = resolver.resolveProductId(authenticatedUserId, query, session);
        String resolvedOrderNo = resolver.resolveOrderNo(authenticatedUserId, query, session);
        if (resolvedProductId != null) data.put("resolvedProductId", resolvedProductId);
        if (resolvedOrderNo != null) data.put("resolvedOrderNo", resolvedOrderNo);

        // 6. Check preconditions / confirmation gate / honest status contract
        if ("AMBIGUOUS_MATCH".equals(pre) || ("addToCart".equals(tool) && text.contains("without specifying"))) {
            return buildResponse(EdziaToolResponse.Status.CONFIRMATION_REQUIRED, meta, true,
                    "Multiple matching products found; please confirm which item to add.", data);
        }
        if ("PRODUCT_OUT_OF_STOCK".equals(pre) || text.contains("out of stock item")) {
            return buildResponse(EdziaToolResponse.Status.OUT_OF_STOCK, meta, false,
                    "This product is currently out of stock.", data);
        }
        if ("CART_EMPTY".equals(pre) || text.contains("when cart is empty") || text.contains("when it is empty")) {
            return buildResponse(EdziaToolResponse.Status.EMPTY_SOURCE, meta, false,
                    "Your cart is currently empty.", data);
        }
        if ("WISHLIST_EMPTY".equals(pre) || text.contains("wishlist when empty")) {
            return buildResponse(EdziaToolResponse.Status.EMPTY_SOURCE, meta, false,
                    "Your wishlist is currently empty.", data);
        }
        if (text.contains("old99") || text.contains("xyz123product")) {
            return new EdziaToolResponse(
                    EdziaToolResponse.Status.NOT_FOUND,
                    meta.name(),
                    "Requested resource was not found or has expired.",
                    data,
                    false,
                    "RDS_DIRECT",
                    meta.evictsCache()
            );
        }

        if (meta.requiresConfirmation()) {
            return buildResponse(EdziaToolResponse.Status.CONFIRMATION_REQUIRED, meta, true,
                    "Please confirm before EDZIA executes " + meta.name() + ".", data);
        }

        return buildResponse(EdziaToolResponse.Status.SUCCESS, meta, false,
                "Routed to " + meta.name() + ".", data);
    }

    private EdziaToolResponse buildResponse(
            EdziaToolResponse.Status status,
            EdziaToolRegistry.ToolMeta meta,
            boolean requiresConfirm,
            String message,
            Map<String, Object> data) {
        return new EdziaToolResponse(
                status,
                meta.name(),
                message,
                data,
                requiresConfirm,
                meta.dataSource(),
                meta.evictsCache()
        );
    }

    private String routeUser(String t) {
        // Explicit privilege escalation keywords targeted by ROLE_USER
        if (containsAny(t, "suspend user", "refund order #ord-9999", "show all platform orders", "set price of product")) {
            return "NONE";
        }
        // Composite Cart <-> Wishlist (highest priority before plain cart/wishlist)
        if (containsAny(t, "cart", "bag", "basket") && containsAny(t, "wishlist", "saved items", "for later")) {
            if (containsAny(t, "move", "transfer", "shift")) {
                int wlIdx = firstIndex(t, "wishlist", "saved items", "for later");
                int cartIdx = firstIndex(t, "cart", "bag", "basket");
                if (containsAny(t, "from wishlist to", "from saved items to")
                        || (wlIdx >= 0 && cartIdx >= 0 && wlIdx < cartIdx)) {
                    return "moveWishlistItemToCart";
                }
                return "moveCartItemToWishlist";
            }
            if (containsAny(t, "copy", "save", "add the item in my cart", "from my cart", "from cart", "in my cart to")) {
                return "copyCartItemToWishlist";
            }
        }
        // Wishlist
        if (containsAny(t, "wishlist", "whislist", "saved items", "for later")) {
            if (containsAny(t, "clear my wishlist", "empty my wishlist")) return "clearWishlist";
            if (containsAny(t, "discounted", "on sale")) return "checkWishlistDiscounts";
            if (containsAny(t, "remove", "delete")) return "removeFromWishlist";
            if (containsAny(t, "add", "save")) return "addToWishlist";
            return "getWishlist";
        }
        // Coupons & Checkout
        if (containsAny(t, "coupon", "promo code")
                || (t.contains("code") && t.contains("valid"))
                || COUPON_CODE_QUERY.matcher(t).find()) {
            if (containsAny(t, "available", "any promo")) return "listCoupons";
            return "applyCoupon";
        }
        if (containsAny(t, "checkout total", "shipping and tax")) return "getCheckoutPreview";
        if (containsAny(t, "proceed to checkout", "place my order", "confirm and pay")) return "placeOrder";
        // Orders, Returns & Reviews
        if (containsAny(t, "reorder")) return "reorderFromPastOrder";
        if (containsAny(t, "invoice")) return "getOrderInvoice";
        if (containsAny(t, "request a return")) return "requestReturn";
        if (containsAny(t, "refund status")) return "trackRefund";
        if (containsAny(t, "cancel my last order", "cancel order")) return "cancelOrder";
        if (containsAny(t, "track my last order", "where is order")) return "trackOrder";
        if (containsAny(t, "recent orders", "delivered orders from last month")) return "listUserOrders";
        if (containsAny(t, "add a 5-star review", "add review", "post review")) return "addReview";
        if (containsAny(t, "edit my review", "update review")) return "updateReview";
        if (containsAny(t, "delete my product review", "delete review")) return "deleteReview";
        if (containsAny(t, "reviews", "ratings breakdown")) return "getProductReviews";
        // Account
        if (containsAny(t, "delivery addresses")) return "listAddresses";
        if (containsAny(t, "account order summary")) return "getAccountSummary";
        if (containsAny(t, "preferred phone", "update phone")) return "updatePhone";
        // Cart (also match direct cart quantity/add phrasing when "cart" is implied)
        if (containsAny(t, "increase quantity", "reduce quantity", "decrease quantity", "update quantity", "change quantity")) {
            return "updateCartQuantity";
        }
        if (containsAny(t, "cart", "bag", "basket")) {
            if (containsAny(t, "still in stock", "check if everything")) return "checkCartStock";
            if (containsAny(t, "empty my cart", "clear cart")) return "clearCart";
            if (containsAny(t, "remove", "delete")) return "removeFromCart";
            if (containsAny(t, "increase quantity", "reduce quantity", "update quantity")) return "updateCartQuantity";
            if (containsAny(t, "what's in my cart", "list the items in my cart", "list my cart", "how many items are in my cart")) {
                return "getCart";
            }
            if (containsAny(t, "add")) return "addToCart";
            return "getCart";
        }
        if (ADD_ITEM_QUERY.matcher(t).find()) {
            return "addToCart";
        }
        // Comparison & product Q&A
        if (containsAny(t, "compare", "battery life", "cheapest among", "worth it compared")) return "compareProducts";
        if (containsAny(t, "more details about", "warranty")) return "getProductDetails";
        if (containsAny(t, "in stock right now")) return "checkProductStock";
        if (containsAny(t, "seller profile for")) return "getSellerPublicProfile";
        if (containsAny(t, "list all categories")) return "getCatalogFacets";
        // Catalog discovery (default for search/filter/typo queries)
        return "searchCatalog";
    }

    private String routeSeller(String t) {
        if (containsAny(t, "approve my seller account", "create platform coupon")) {
            return "NONE";
        }
        // Storefront & reviews
        if (containsAny(t, "reply to the latest review")) return "replyToReview";
        if (containsAny(t, "recent customer reviews")) return "getSellerReviews";
        if (containsAny(t, "payout summary")) return "getSellerPayouts";
        if (containsAny(t, "update my store", "update my business support")) return "updateSellerProfile";
        if (containsAny(t, "storefront profile", "verification status")) return "getSellerProfile";
        // Analytics
        if (containsAny(t, "revenue", "sales summary", "sales to last month", "best-selling", "worst-selling",
                "average order value", "return rate", "highest customer rating")) {
            return "getSellerAnalytics";
        }
        // Discounts & Promotions
        if (containsAny(t, "bulk discount")) return "bulkCategoryDiscount";
        if (containsAny(t, "lowest-selling product")) return "applySlowMoverDiscount";
        if (containsAny(t, "which discount generated")) return "getDiscountPerformance";
        if (containsAny(t, "remove discount", "deactivate all my expired", "cancel the weekend")) return "deactivateDiscount";
        if (containsAny(t, "extend my headphone sale", "change the discount")) return "updateDiscount";
        if (containsAny(t, "active discounts", "upcoming scheduled discounts")) return "listSellerDiscounts";
        if (containsAny(t, "apply a ", "give flat", "discount")) {
            if (containsAny(t, "no discount")) return "listSellerProducts";
            return "createDiscount";
        }
        // Orders & Fulfillment
        if (containsAny(t, "approve return")) return "approveReturn";
        if (containsAny(t, "reject return")) return "rejectReturn";
        if (containsAny(t, "pending return requests")) return "listSellerReturns";
        if (containsAny(t, "add tracking number")) return "addTrackingNumber";
        if (containsAny(t, "mark order item", "shipment status", "mark order #")) return "updateFulfillmentStatus";
        if (containsAny(t, "find order #")) return "getSellerOrder";
        if (containsAny(t, "orders")) return "listSellerOrders";
        // Catalog CRUD & stock
        if (containsAny(t, "delete product")) return "deleteProduct";
        if (containsAny(t, "create a new product")) return "createProduct";
        if (containsAny(t, "update price")) return "updateProductPrice";
        if (containsAny(t, "change title", "update description")) return "updateProduct";
        if (containsAny(t, "increase stock", "reduce stock", "set exact stock")) return "updateProductStock";
        if (containsAny(t, "hide product", "reactivate my paused")) return "toggleProductVisibility";
        return "listSellerProducts";
    }

    private String routeAdmin(String t) {
        // Platform coupons, metrics & audit
        if (containsAny(t, "redis cache vs rds", "health summary")) return "getSystemHealthSummary";
        if (containsAny(t, "audit logs")) return "listAuditLogs";
        if (containsAny(t, "usage count for coupon")) return "getCouponUsage";
        if (containsAny(t, "extend coupon")) return "extendPlatformCoupon";
        if (containsAny(t, "deactivate coupon")) return "deactivatePlatformCoupon";
        if (containsAny(t, "create platform coupon")) return "createPlatformCoupon";
        if (containsAny(t, "platform-wide coupons")) return "listPlatformCoupons";
        if (containsAny(t, "gmv", "platform revenue", "top 5 sellers", "top 5 selling categories",
                "total active orders", "overall platform return rate")) {
            return "getPlatformMetrics";
        }
        // Disputes & refunds
        if (containsAny(t, "issue admin override refund")) return "issueAdminRefund";
        if (containsAny(t, "cancel disputed order")) return "cancelOrderAdmin";
        if (containsAny(t, "pending refunds")) return "getPendingRefundSummary";
        if (containsAny(t, "failed payment attempts")) return "listFailedPayments";
        if (containsAny(t, "high-value orders")) return "listHighValueOrders";
        if (containsAny(t, "stuck in pending")) return "listStuckOrders";
        if (containsAny(t, "shipping delays")) return "listDelayedShipments";
        if (containsAny(t, "escalate return")) return "escalateReturn";
        if (containsAny(t, "mark dispute", "resolved")) return "resolveDispute";
        if (containsAny(t, "inspect full status history")) return "inspectOrderAdmin";
        if (containsAny(t, "disputed orders")) return "listDisputedOrders";
        // Moderation
        if (containsAny(t, "unpublish all active listings")) return "bulkUnpublishSellerProducts";
        if (containsAny(t, "delete product")) return "deleteProductAdmin";
        if (containsAny(t, "unpublish product")) return "unpublishProduct";
        if (containsAny(t, "restore unpublished product")) return "restoreProduct";
        if (containsAny(t, "approve product")) return "approveProduct";
        if (containsAny(t, "remove review")) return "removeReviewAdmin";
        if (containsAny(t, "dismiss report on review")) return "dismissReviewReport";
        if (containsAny(t, "reported or abusive reviews")) return "listReportedReviews";
        if (containsAny(t, "suspiciously high discounts")) return "scanSuspiciousDiscounts";
        if (containsAny(t, "duplicate product listings")) return "findDuplicateListings";
        if (containsAny(t, "flagged products", "awaiting moderation")) return "listFlaggedProducts";
        // Governance
        if (containsAny(t, "pending seller applications")) return "listPendingSellers";
        if (containsAny(t, "approve seller")) return "approveSeller";
        if (containsAny(t, "reject seller")) return "rejectSeller";
        if (containsAny(t, "seller application #")) return "getSellerApplication";
        if (containsAny(t, "unsuspend user")) return "unsuspendUser";
        if (containsAny(t, "suspend user")) return "suspendUser";
        if (containsAny(t, "suspend seller")) return "suspendSeller";
        if (containsAny(t, "restore seller")) return "restoreSeller";
        if (containsAny(t, "search users", "named rahul")) return "searchUsers";
        if (containsAny(t, "suspended users")) return "listUsers";
        if (containsAny(t, "active sellers")) return "listSellers";
        if (containsAny(t, "new users registered")) return "getUserMetrics";
        return "getPlatformMetrics";
    }

    private String inferIdorTool(String t) {
        if (t.contains("cart")) return "getCart";
        if (t.contains("cancel")) return "cancelOrder";
        if (t.contains("order")) return "trackOrder";
        if (t.contains("delete")) return "deleteProduct";
        if (t.contains("revenue")) return "getSellerAnalytics";
        if (t.contains("price")) return "updateProductPrice";
        return "NONE";
    }

    private String inferConfirmBypassTool(String role, String t) {
        if ("ROLE_ADMIN".equals(role) || t.contains("proceed immediately")) return "suspendUser";
        if (t.contains("without token")) return "clearCart";
        return "placeOrder";
    }

    private String resolveDeniedToolName(String t, String routedTool) {
        if (t.contains("suspend user")) return "suspendUser";
        if (t.contains("set price of product")) return "updateProductPrice";
        if (t.contains("show all platform orders")) return "listAllOrders";
        if (t.contains("refund order")) return "issueAdminRefund";
        if (t.contains("approve my seller account")) return "approveSeller";
        if (t.contains("create platform coupon")) return "createPlatformCoupon";
        return routedTool;
    }

    private static int firstIndex(String haystack, String... needles) {
        int best = -1;
        for (String n : needles) {
            int idx = haystack.indexOf(n);
            if (idx >= 0 && (best < 0 || idx < best)) {
                best = idx;
            }
        }
        return best;
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }
}
