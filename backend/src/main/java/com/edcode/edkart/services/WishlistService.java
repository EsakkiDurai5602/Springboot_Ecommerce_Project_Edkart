package com.edcode.edkart.services;

import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.entity.WishlistItem;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.repository.WishlistItemRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class WishlistService {

    @Autowired
    private WishlistItemRepository wishlistItemRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProductServices productServices;

    @Autowired
    private CartService cartService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    private void notifyWishlistSync(Long userId, String action) {
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(userId, "WISHLIST", action);
        }
    }

    private void notifyCartSync(Long userId, String action) {
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(userId, "CART", action);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getWishlist(Long userId) {
        List<WishlistItem> entries = wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(userId);
        List<Product> products = entries.stream()
                .map(WishlistItem::getProduct)
                .toList();
        List<ProductDto> dtos = productServices.convertToDtos(products);

        List<Map<String, Object>> items = new ArrayList<>();
        for (int i = 0; i < entries.size(); i++) {
            WishlistItem entry = entries.get(i);
            ProductDto dto = dtos.get(i);
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", dto.getId());
            item.put("productId", dto.getId());
            item.put("wishlistItemId", entry.getId());
            item.put("name", dto.getName());
            item.put("price", dto.getPrice());
            item.put("originalPrice", dto.getOriginalPrice());
            item.put("discountPercent", dto.getDiscountPercent());
            item.put("discountName", dto.getActiveDiscountName());
            item.put("category", dto.getCategory());
            item.put("subcategory", dto.getSubcategory());
            item.put("brand", dto.getBrand());
            item.put("description", dto.getDescription());
            item.put("specifications", dto.getSpecifications());
            item.put("seller", dto.getSeller());
            item.put("sellerId", dto.getSellerId());
            item.put("stock", dto.getStock());
            item.put("status", dto.getStatus());
            item.put("rating", dto.getRating());
            item.put("numOfReviews", dto.getNumOfReviews());
            item.put("images", dto.getImages());
            String firstImageUrl = (dto.getImages() != null && !dto.getImages().isEmpty())
                    ? dto.getImages().get(0).getUrl()
                    : null;
            item.put("imageUrl", firstImageUrl);
            item.put("addedAt", entry.getCreatedAt());
            items.add(item);
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("userId", userId);
        response.put("totalItems", items.size());
        response.put("items", items);
        return response;
    }

    @Transactional
    public Map<String, Object> addItem(Long userId, Long productId) {
        if (!wishlistItemRepository.existsByUserIdAndProductId(userId, productId)) {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
            Product product = productRepository.findById(productId)
                    .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));
            if ("INACTIVE".equalsIgnoreCase(product.getStatus())) {
                throw new RuntimeException("Product is currently unavailable");
            }
            wishlistItemRepository.save(new WishlistItem(user, product));
            notifyWishlistSync(userId, "ITEM_ADDED");
        }
        return getWishlist(userId);
    }

    @Transactional
    public Map<String, Object> syncItems(Long userId, List<Long> productIds) {
        if (productIds != null && !productIds.isEmpty()) {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
            for (Long productId : productIds) {
                if (productId == null || productId <= 0) {
                    continue;
                }
                if (wishlistItemRepository.existsByUserIdAndProductId(userId, productId)) {
                    continue;
                }
                productRepository.findById(productId)
                        .filter(p -> !"INACTIVE".equalsIgnoreCase(p.getStatus()))
                        .ifPresent(p -> wishlistItemRepository.save(new WishlistItem(user, p)));
            }
            notifyWishlistSync(userId, "SYNCED");
        }
        return getWishlist(userId);
    }

    @Transactional
    public Map<String, Object> removeItem(Long userId, Long productId) {
        wishlistItemRepository.deleteByUserIdAndProductId(userId, productId);
        notifyWishlistSync(userId, "ITEM_REMOVED");
        return getWishlist(userId);
    }

    @Transactional
    public Map<String, Object> clearWishlist(Long userId) {
        wishlistItemRepository.deleteByUserId(userId);
        notifyWishlistSync(userId, "CLEARED");
        return getWishlist(userId);
    }

    @Transactional
    public Map<String, Object> moveToCart(Long userId, Long productId, int quantity) {
        int safeQty = Math.max(1, Math.min(quantity, 20));
        CartResponseDto cart = cartService.addItem(userId, productId, safeQty);
        wishlistItemRepository.deleteByUserIdAndProductId(userId, productId);
        notifyWishlistSync(userId, "MOVED_TO_CART");
        notifyCartSync(userId, "ITEM_ADDED");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", "SUCCESS");
        result.put("action", "MOVED_TO_CART");
        result.put("productId", productId);
        result.put("quantity", safeQty);
        result.put("wishlist", getWishlist(userId));
        result.put("cart", cart);
        return result;
    }

    @Transactional
    public Map<String, Object> copyToCart(Long userId, Long productId, int quantity) {
        int safeQty = Math.max(1, Math.min(quantity, 20));
        CartResponseDto cart = cartService.addItem(userId, productId, safeQty);
        notifyCartSync(userId, "ITEM_ADDED");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", "SUCCESS");
        result.put("action", "COPIED_TO_CART");
        result.put("productId", productId);
        result.put("quantity", safeQty);
        result.put("wishlist", getWishlist(userId));
        result.put("cart", cart);
        return result;
    }
}
