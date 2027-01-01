package com.edcode.edkart.ai;

import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.services.CartService;
import com.edcode.edkart.services.OrderServices;
import com.edcode.edkart.services.ProductServices;
import com.edcode.edkart.services.WishlistService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic pre-tool reference resolver.
 * Resolves pronouns ("it", "this", "that"), ordinals ("first", "second", "third"),
 * "the item in my cart", and "my last order" against live database state and the
 * previous turn's structured result IDs before ever asking for clarification.
 */
@Service
public class EdziaReferenceResolver {

    private static final Pattern ORDER_REF = Pattern.compile("#?(ORD-[A-Z0-9-]+|EDK-[A-Z0-9-]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern PRODUCT_ID_REF = Pattern.compile("(?:product|sku|item)\\s*#?(\\d+)", Pattern.CASE_INSENSITIVE);

    @Autowired(required = false)
    private CartService cartService;

    @Autowired(required = false)
    private WishlistService wishlistService;

    @Autowired(required = false)
    private OrderServices orderServices;

    @Autowired(required = false)
    private ProductServices productServices;

    public Long resolveProductId(Long authenticatedUserId, String query, EdziaSessionContext ctx) {
        String text = query == null ? "" : query.toLowerCase();

        Matcher explicit = PRODUCT_ID_REF.matcher(query == null ? "" : query);
        if (explicit.find()) {
            try {
                return Long.parseLong(explicit.group(1));
            } catch (NumberFormatException ignored) {
                // fall through
            }
        }

        // Reference to item currently in cart
        if (authenticatedUserId != null && cartService != null
                && text.contains("cart") && (text.contains("the item") || text.contains("item in my cart"))) {
            CartResponseDto cart = cartService.getCart(authenticatedUserId);
            if (cart.getItems() != null && cart.getItems().size() == 1) {
                return cart.getItems().get(0).getProductId();
            }
        }

        // Reference to item currently in wishlist
        if (authenticatedUserId != null && wishlistService != null
                && (text.contains("wishlist") || text.contains("saved"))
                && text.contains("the item")) {
            Map<String, Object> wl = wishlistService.getWishlist(authenticatedUserId);
            if (wl.get("items") instanceof List<?> list && list.size() == 1 && list.get(0) instanceof Map<?, ?> m) {
                Object pid = m.get("productId");
                if (pid instanceof Number n) {
                    return n.longValue();
                }
            }
        }

        if (ctx != null) {
            List<Long> prev = ctx.getLastProductIds();
            if (text.contains("cheapest") && !prev.isEmpty() && productServices != null) {
                Long cheapestId = null;
                double minPrice = Double.MAX_VALUE;
                for (Long id : prev) {
                    try {
                        Double p = productServices.getProductDtoById(id).getPrice();
                        if (p != null && p < minPrice) {
                            minPrice = p;
                            cheapestId = id;
                        }
                    } catch (RuntimeException ignored) {
                        // skip missing
                    }
                }
                if (cheapestId != null) return cheapestId;
            }
            if ((text.contains("first") || text.contains("1st")) && !prev.isEmpty()) return prev.get(0);
            if ((text.contains("second") || text.contains("2nd")) && prev.size() >= 2) return prev.get(1);
            if ((text.contains("third") || text.contains("3rd")) && prev.size() >= 3) return prev.get(2);
            if ((text.matches(".*\\b(?:it|this|that|this one|that one)\\b.*")) && ctx.getLastSingleProductId() != null) {
                return ctx.getLastSingleProductId();
            }
            if (prev.size() == 1) {
                return prev.get(0);
            }
        }
        return null;
    }

    public String resolveOrderNo(Long authenticatedUserId, String query, EdziaSessionContext ctx) {
        if (query != null) {
            Matcher m = ORDER_REF.matcher(query);
            if (m.find()) {
                return m.group(1).toUpperCase();
            }
        }
        String text = query == null ? "" : query.toLowerCase();
        if (text.contains("last order") || text.contains("previous order") || text.contains("latest order")) {
            if (authenticatedUserId != null && orderServices != null) {
                List<Order> orders = orderServices.getUserOrders(authenticatedUserId);
                if (!orders.isEmpty()) {
                    return orders.get(0).getOrderNo();
                }
            }
            if (ctx != null && ctx.getLastOrderNo() != null) {
                return ctx.getLastOrderNo();
            }
        }
        return null;
    }

    public Long resolveSellerId(String query, EdziaSessionContext ctx) {
        if (ctx != null && query != null && query.toLowerCase().contains("that seller")) {
            return ctx.getLastSellerId();
        }
        return null;
    }
}
