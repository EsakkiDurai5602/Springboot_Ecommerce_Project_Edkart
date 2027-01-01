package com.edcode.edkart.ai;

import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.CartItem;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.entity.WishlistItem;
import com.edcode.edkart.repository.CartRepository;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.repository.WishlistItemRepository;
import com.edcode.edkart.services.CartService;
import com.edcode.edkart.services.DiscountService;
import com.edcode.edkart.services.RealtimeSyncService;
import com.edcode.edkart.services.WishlistService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Atomic @Transactional composite MCP workflows for EDZIA supporting both singular and plural
 * product lists. Reads live source state directly from RDS and returns strict
 * {@link EdziaToolResponse} envelopes.
 */
@Service
public class EdziaCompositeService {

    @Autowired
    private CartService cartService;

    @Autowired
    private WishlistService wishlistService;

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private WishlistItemRepository wishlistItemRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private DiscountService discountService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @Autowired(required = false)
    private EdziaAuditService auditService;

    @Autowired(required = false)
    private EdziaConversationStateService conversationStateService;

    @Transactional
    public EdziaToolResponse copyCartItemToWishlist(Long authenticatedUserId, Long productId, boolean all) {
        if (all) {
            return copyCartToWishlist(authenticatedUserId, List.of());
        }
        return transferCartToWishlist(authenticatedUserId, productId != null ? List.of(productId) : null, false, "copyCartItemToWishlist");
    }

    @Transactional
    public EdziaToolResponse copyCartToWishlist(Long authenticatedUserId, List<Long> productIdsOrEmptyForAll) {
        List<Long> normalized = (productIdsOrEmptyForAll == null || productIdsOrEmptyForAll.isEmpty())
                ? List.of()
                : productIdsOrEmptyForAll;
        return transferCartToWishlist(authenticatedUserId, normalized, false, "copyCartItemToWishlist");
    }

    @Transactional
    public EdziaToolResponse moveCartItemToWishlist(Long authenticatedUserId, Long productId, boolean all) {
        if (all) {
            return moveCartToWishlist(authenticatedUserId, List.of());
        }
        return transferCartToWishlist(authenticatedUserId, productId != null ? List.of(productId) : null, true, "moveCartItemToWishlist");
    }

    @Transactional
    public EdziaToolResponse moveCartToWishlist(Long authenticatedUserId, List<Long> productIdsOrEmptyForAll) {
        List<Long> normalized = (productIdsOrEmptyForAll == null || productIdsOrEmptyForAll.isEmpty())
                ? List.of()
                : productIdsOrEmptyForAll;
        return transferCartToWishlist(authenticatedUserId, normalized, true, "moveCartItemToWishlist");
    }

    private EdziaToolResponse transferCartToWishlist(
            Long userId,
            List<Long> productIdsOrEmptyForAll,
            boolean removeFromCart,
            String toolName) {
        Cart cart = cartService.getOrCreateCart(userId);
        List<CartItem> items = cart.getItems() == null ? List.of() : new ArrayList<>(cart.getItems());
        if (items.isEmpty()) {
            return EdziaToolResponse.emptySource(
                    toolName,
                    "Your cart is empty, so there is nothing to " + (removeFromCart ? "move" : "copy") + " to your wishlist.",
                    Map.of("cart", cartService.convertToDto(cart), "wishlist", wishlistService.getWishlist(userId))
            );
        }

        List<CartItem> targets;
        if (productIdsOrEmptyForAll == null) {
            if (items.size() == 1) {
                targets = items;
            } else {
                return EdziaToolResponse.confirmationRequired(
                        toolName,
                        "You have multiple items in your cart. Please confirm whether to "
                                + (removeFromCart ? "move" : "copy") + " all items or specify which one.",
                        Map.of("cartItemCount", items.size())
                );
            }
        } else if (productIdsOrEmptyForAll.isEmpty()) {
            targets = items;
        } else {
            Set<Long> wanted = new HashSet<>(productIdsOrEmptyForAll);
            targets = items.stream()
                    .filter(i -> i.getProduct() != null && wanted.contains(i.getProduct().getId()))
                    .toList();
            if (targets.isEmpty()) {
                return EdziaToolResponse.notFound(toolName, "None of the requested items were found in your cart.");
            }
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));

        List<Long> affectedIds = new ArrayList<>();
        List<String> affectedNames = new ArrayList<>();
        for (CartItem ci : targets) {
            Product product = ci.getProduct();
            if (product == null || product.getId() == null) {
                continue;
            }
            if (!wishlistItemRepository.existsByUserIdAndProductId(userId, product.getId())) {
                wishlistItemRepository.save(new WishlistItem(user, product));
            }
            affectedIds.add(product.getId());
            affectedNames.add(product.getName());
            if (removeFromCart) {
                cart.getItems().remove(ci);
            }
        }

        if (removeFromCart && !affectedIds.isEmpty()) {
            cart.setUpdatedAt(LocalDateTime.now());
            cartRepository.save(cart);
            publishSync(userId, "CART", "MOVED_TO_WISHLIST");
        }
        if (!affectedIds.isEmpty()) {
            publishSync(userId, "WISHLIST", removeFromCart ? "ITEM_ADDED_FROM_CART" : "ITEM_COPIED_FROM_CART");
        }

        CartResponseDto updatedCart = cartService.convertToDto(cart);
        Map<String, Object> updatedWishlist = wishlistService.getWishlist(userId);
        recordShownFromWishlist(userId, updatedWishlist);
        clearPendingIfPresent(userId);
        if (auditService != null) {
            auditService.recordSensitiveAction(userId, "USER", toolName, affectedIds.isEmpty() ? 0L : affectedIds.get(0), "SUCCESS");
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("affectedProductIds", affectedIds);
        data.put("affectedNames", affectedNames);
        data.put("cart", updatedCart);
        data.put("wishlist", updatedWishlist);

        String verb = removeFromCart ? "Moved" : "Copied";
        String msg = verb + " " + affectedIds.size() + " item(s) from your cart to your wishlist.";
        return EdziaToolResponse.success(toolName, msg, data);
    }

    @Transactional
    public EdziaToolResponse removeFromWishlist(Long authenticatedUserId, List<Long> productIdsOrEmptyForAll) {
        String toolName = "removeFromWishlist";
        List<WishlistItem> entries = wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(authenticatedUserId);
        if (entries.isEmpty()) {
            clearPendingIfPresent(authenticatedUserId);
            return EdziaToolResponse.emptySource(
                    toolName,
                    "Your wishlist is already empty.",
                    Map.of("wishlist", wishlistService.getWishlist(authenticatedUserId))
            );
        }

        List<WishlistItem> targets;
        if (productIdsOrEmptyForAll == null || productIdsOrEmptyForAll.isEmpty()) {
            targets = entries;
        } else {
            Set<Long> wanted = new HashSet<>(productIdsOrEmptyForAll);
            targets = entries.stream()
                    .filter(e -> e.getProduct() != null && wanted.contains(e.getProduct().getId()))
                    .toList();
            if (targets.isEmpty()) {
                return EdziaToolResponse.notFound(toolName, "None of the requested items were found in your wishlist.");
            }
        }

        List<Long> removedIds = new ArrayList<>();
        List<String> removedNames = new ArrayList<>();
        for (WishlistItem item : targets) {
            if (item.getProduct() == null || item.getProduct().getId() == null) {
                continue;
            }
            wishlistItemRepository.deleteByUserIdAndProductId(authenticatedUserId, item.getProduct().getId());
            removedIds.add(item.getProduct().getId());
            removedNames.add(item.getProduct().getName());
        }
        wishlistItemRepository.flush();

        if (!removedIds.isEmpty()) {
            publishSync(authenticatedUserId, "WISHLIST", "ITEMS_REMOVED");
        }

        Map<String, Object> updatedWishlist = wishlistService.getWishlist(authenticatedUserId);
        recordShownFromWishlist(authenticatedUserId, updatedWishlist);
        clearPendingIfPresent(authenticatedUserId);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("removedProductIds", removedIds);
        data.put("removedNames", removedNames);
        data.put("wishlist", updatedWishlist);

        return EdziaToolResponse.success(
                toolName,
                "Removed " + removedIds.size() + " item(s) from your wishlist.",
                data
        );
    }

    @Transactional
    public EdziaToolResponse moveWishlistItemToCart(Long authenticatedUserId, Long requestedProductId, boolean all, int quantity) {
        if (all) {
            return moveWishlistToCart(authenticatedUserId, List.of(), quantity);
        }
        return moveWishlistToCartInternal(
                authenticatedUserId,
                requestedProductId != null ? List.of(requestedProductId) : null,
                quantity
        );
    }

    @Transactional
    public EdziaToolResponse moveWishlistToCart(Long authenticatedUserId, List<Long> productIdsOrEmptyForAll, int quantity) {
        List<Long> normalized = (productIdsOrEmptyForAll == null || productIdsOrEmptyForAll.isEmpty())
                ? List.of()
                : productIdsOrEmptyForAll;
        return moveWishlistToCartInternal(authenticatedUserId, normalized, quantity);
    }

    private EdziaToolResponse moveWishlistToCartInternal(Long authenticatedUserId, List<Long> productIdsOrEmptyForAll, int quantity) {
        String toolName = "moveWishlistItemToCart";
        int safeQty = Math.max(1, Math.min(quantity, 20));
        List<WishlistItem> entries = wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(authenticatedUserId);
        if (entries.isEmpty()) {
            return EdziaToolResponse.emptySource(
                    toolName,
                    "Your wishlist is empty, so there is nothing to move to your cart.",
                    Map.of("cart", cartService.getCart(authenticatedUserId), "wishlist", wishlistService.getWishlist(authenticatedUserId))
            );
        }

        List<WishlistItem> targets;
        if (productIdsOrEmptyForAll == null) {
            if (entries.size() == 1) {
                targets = entries;
            } else {
                return EdziaToolResponse.confirmationRequired(
                        toolName,
                        "You have multiple items in your wishlist. Please specify which item to move or confirm moving all.",
                        Map.of("wishlistItemCount", entries.size())
                );
            }
        } else if (productIdsOrEmptyForAll.isEmpty()) {
            targets = entries;
        } else {
            Set<Long> wanted = new HashSet<>(productIdsOrEmptyForAll);
            targets = entries.stream()
                    .filter(e -> e.getProduct() != null && wanted.contains(e.getProduct().getId()))
                    .toList();
            if (targets.isEmpty()) {
                return EdziaToolResponse.notFound(toolName, "None of the requested items were found in your wishlist.");
            }
        }

        List<Long> movedIds = new ArrayList<>();
        List<String> skippedOutOfStock = new ArrayList<>();
        for (WishlistItem entry : targets) {
            Product liveProduct = productRepository.findById(entry.getProduct().getId()).orElse(null);
            if (liveProduct == null || "INACTIVE".equalsIgnoreCase(liveProduct.getStatus())
                    || liveProduct.getStock() == null || liveProduct.getStock() < safeQty) {
                skippedOutOfStock.add(entry.getProduct() != null ? entry.getProduct().getName() : "Unknown item");
                continue;
            }
            cartService.addItem(authenticatedUserId, liveProduct.getId(), safeQty);
            wishlistItemRepository.deleteByUserIdAndProductId(authenticatedUserId, liveProduct.getId());
            movedIds.add(liveProduct.getId());
        }

        CartResponseDto updatedCart = cartService.getCart(authenticatedUserId);
        Map<String, Object> updatedWishlist = wishlistService.getWishlist(authenticatedUserId);
        recordShownFromWishlist(authenticatedUserId, updatedWishlist);
        clearPendingIfPresent(authenticatedUserId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("movedProductIds", movedIds);
        data.put("skippedOutOfStock", skippedOutOfStock);
        data.put("cart", updatedCart);
        data.put("wishlist", updatedWishlist);

        if (movedIds.isEmpty()) {
            return EdziaToolResponse.outOfStock(
                    toolName,
                    "Cannot move to cart because the requested item(s) are out of stock.",
                    data
            );
        }

        publishSync(authenticatedUserId, "WISHLIST", "MOVED_TO_CART");
        publishSync(authenticatedUserId, "CART", "ITEM_ADDED");
        String msg = "Moved " + movedIds.size() + " item(s) from your wishlist to your cart."
                + (skippedOutOfStock.isEmpty() ? "" : " Skipped out-of-stock: " + String.join(", ", skippedOutOfStock) + ".");
        return EdziaToolResponse.success(toolName, msg, data);
    }

    @Transactional
    public EdziaToolResponse reorderFromPastOrder(Long authenticatedUserId, String orderNoOrId) {
        String toolName = "reorderFromPastOrder";
        Order order = resolveOwnedOrder(authenticatedUserId, orderNoOrId);
        if (order == null) {
            return EdziaToolResponse.notFound(toolName, "Order not found for your account.");
        }
        if (order.getUser() == null || !authenticatedUserId.equals(order.getUser().getId())) {
            return EdziaToolResponse.forbidden(toolName, "You are not authorized to reorder from another user's order.");
        }

        List<OrderItem> orderItems = order.getOrderItem();
        if (orderItems == null || orderItems.isEmpty()) {
            return EdziaToolResponse.emptySource(toolName, "That order has no items to reorder.", Map.of("orderNo", order.getOrderNo()));
        }

        List<Map<String, Object>> added = new ArrayList<>();
        List<String> skippedOutOfStock = new ArrayList<>();
        List<Map<String, Object>> priceChanged = new ArrayList<>();

        for (OrderItem oi : orderItems) {
            Product live = oi.getProduct() != null ? productRepository.findById(oi.getProduct().getId()).orElse(null) : null;
            if (live == null || "INACTIVE".equalsIgnoreCase(live.getStatus())
                    || live.getStock() == null || live.getStock() <= 0) {
                skippedOutOfStock.add(oi.getName());
                continue;
            }
            int qty = Math.min(Math.max(1, oi.getQuantity()), live.getStock());
            double currentPrice = discountService.getEffectivePricing(live).effectivePrice();
            if (Math.abs(currentPrice - oi.getPrice()) >= 0.01) {
                priceChanged.add(Map.of(
                        "productId", live.getId(),
                        "name", live.getName(),
                        "previousPrice", oi.getPrice(),
                        "currentPrice", currentPrice
                ));
            }
            cartService.addItem(authenticatedUserId, live.getId(), qty);
            added.add(Map.of("productId", live.getId(), "name", live.getName(), "quantity", qty, "unitPrice", currentPrice));
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderNo", order.getOrderNo());
        data.put("added", added);
        data.put("skippedOutOfStock", skippedOutOfStock);
        data.put("priceChanged", priceChanged);
        data.put("cart", cartService.getCart(authenticatedUserId));

        if (added.isEmpty()) {
            return EdziaToolResponse.outOfStock(toolName, "None of the items from order " + order.getOrderNo() + " are currently in stock.", data);
        }
        return EdziaToolResponse.success(
                toolName,
                "Added " + added.size() + " item(s) from order " + order.getOrderNo() + " to your cart.",
                data
        );
    }

    public com.edcode.edkart.dto.CartItemResponseDto findUniqueCartItem(CartResponseDto cart) {
        if (cart == null || cart.getItems() == null || cart.getItems().size() != 1) {
            return null;
        }
        return cart.getItems().get(0);
    }

    @SuppressWarnings("unchecked")
    private void recordShownFromWishlist(Long userId, Map<String, Object> wishlist) {
        if (conversationStateService == null || userId == null || wishlist == null) {
            return;
        }
        Object rawItems = wishlist.get("items");
        if (!(rawItems instanceof List<?> list)) {
            conversationStateService.updateLastShown(userId, List.of());
            return;
        }
        List<EdziaConversationActionState.ShownItem> shown = new ArrayList<>();
        int idx = 1;
        for (Object obj : list) {
            if (obj instanceof Map<?, ?> m) {
                Object pid = m.get("productId") != null ? m.get("productId") : m.get("id");
                Long idVal = pid instanceof Number n ? n.longValue() : null;
                String title = m.get("name") != null ? String.valueOf(m.get("name")) : "";
                if (idVal != null) {
                    shown.add(new EdziaConversationActionState.ShownItem(idx++, idVal, title, "WISHLIST"));
                }
            }
        }
        conversationStateService.updateLastShown(userId, shown);
    }

    private void clearPendingIfPresent(Long userId) {
        if (conversationStateService != null && userId != null) {
            conversationStateService.clearPendingAction(userId);
        }
    }

    private Order resolveOwnedOrder(Long userId, String orderNoOrId) {
        if (orderNoOrId == null || orderNoOrId.isBlank()) {
            List<Order> recent = orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
            return recent.isEmpty() ? null : recent.get(0);
        }
        String trimmed = orderNoOrId.trim().replace("#", "");
        Order byNo = orderRepository.findByOrderNo(trimmed).orElse(null);
        if (byNo != null) {
            return byNo;
        }
        try {
            Long id = Long.parseLong(trimmed);
            return orderRepository.findById(id).orElse(null);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private void publishSync(Long userId, String topic, String action) {
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(userId, topic, action);
        }
    }
}
