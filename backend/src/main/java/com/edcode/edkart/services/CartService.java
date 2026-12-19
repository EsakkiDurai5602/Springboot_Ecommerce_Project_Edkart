package com.edcode.edkart.services;

import com.edcode.edkart.dto.CartItemResponseDto;
import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.CartItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.ProductDiscount;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.CartRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class CartService {

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DiscountService discountService;

    @Autowired
    private OrderPricingService orderPricingService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    private void notifyCartSync(Long userId, String action) {
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(userId, "CART", action);
        }
    }

    @Transactional
    public Cart getOrCreateCart(Long userId) {
        return cartRepository.findByUserId(userId).orElseGet(() -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
            Cart newCart = new Cart(user);
            return cartRepository.save(newCart);
        });
    }

    @Transactional
    public CartResponseDto getCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        return convertToDto(cart);
    }

    @Transactional
    public CartResponseDto getSelectedCart(Long userId) {
        CartResponseDto full = getCart(userId);
        List<CartItemResponseDto> selectedOnly = full.getItems().stream()
                .filter(item -> Boolean.TRUE.equals(item.getSelected()))
                .toList();
        CartResponseDto result = new CartResponseDto(
                full.getId(),
                full.getUserId(),
                selectedOnly,
                full.getSelectedItemCount(),
                full.getSelectedSubtotal()
        );
        result.setSelectedItemCount(full.getSelectedItemCount());
        result.setSelectedSubtotal(full.getSelectedSubtotal());
        result.setSelectedProductDiscount(full.getSelectedProductDiscount());
        result.setSelectedTax(full.getSelectedTax());
        result.setSelectedShippingFee(full.getSelectedShippingFee());
        result.setSelectedTotalAmount(full.getSelectedTotalAmount());
        return result;
    }

    @Transactional
    public CartResponseDto addItem(Long userId, Long productId, int quantity) {
        if (quantity <= 0) {
            throw new RuntimeException("Quantity must be greater than zero");
        }

        Cart cart = getOrCreateCart(userId);
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

        if ("INACTIVE".equalsIgnoreCase(product.getStatus())) {
            throw new RuntimeException("Product is currently unavailable");
        }

        if (product.getStock() <= 0) {
            throw new RuntimeException("Product is out of stock");
        }

        double effectivePrice = discountService.getEffectivePricing(product).effectivePrice();

        CartItem existingItem = cart.getItems().stream()
                .filter(item -> item.getProduct().getId().equals(productId))
                .findFirst()
                .orElse(null);

        if (existingItem != null) {
            int newQuantity = existingItem.getQuantity() + quantity;
            if (newQuantity > product.getStock()) {
                throw new RuntimeException("Cannot add more. Only " + product.getStock() + " units available in stock");
            }
            existingItem.setQuantity(newQuantity);
            existingItem.setUnitPrice(effectivePrice);
            existingItem.setSelected(true);
        } else {
            if (quantity > product.getStock()) {
                throw new RuntimeException("Requested quantity (" + quantity + ") exceeds available stock (" + product.getStock() + ")");
            }
            CartItem newItem = new CartItem(cart, product, quantity, effectivePrice);
            newItem.setSelected(true);
            cart.getItems().add(newItem);
        }

        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
        notifyCartSync(userId, "ITEM_ADDED");
        return convertToDto(saved);
    }

    @Transactional
    public CartResponseDto updateItem(Long userId, Long cartItemId, int quantity) {
        Cart cart = getOrCreateCart(userId);
        CartItem item = cart.getItems().stream()
                .filter(i -> i.getId().equals(cartItemId))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Cart item not found"));

        if (quantity <= 0) {
            cart.getItems().remove(item);
        } else {
            Product product = item.getProduct();
            if (quantity > product.getStock()) {
                throw new RuntimeException("Requested quantity (" + quantity + ") exceeds stock (" + product.getStock() + ")");
            }
            item.setQuantity(quantity);
            item.setUnitPrice(discountService.getEffectivePricing(product).effectivePrice());
        }

        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
        notifyCartSync(userId, "ITEM_UPDATED");
        return convertToDto(saved);
    }

    @Transactional
    public CartResponseDto toggleItemSelection(Long userId, Long cartItemId, boolean selected) {
        Cart cart = getOrCreateCart(userId);
        CartItem item = cart.getItems().stream()
                .filter(i -> i.getId().equals(cartItemId))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Cart item not found"));
        item.setSelected(selected);
        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
        notifyCartSync(userId, "SELECTION_UPDATED");
        return convertToDto(saved);
    }

    @Transactional
    public CartResponseDto selectAll(Long userId, boolean selected) {
        Cart cart = getOrCreateCart(userId);
        if (cart.getItems() != null) {
            cart.getItems().forEach(item -> item.setSelected(selected));
        }
        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
        notifyCartSync(userId, "SELECTION_UPDATED");
        return convertToDto(saved);
    }

    @Transactional
    public CartResponseDto removeItem(Long userId, Long cartItemId) {
        Cart cart = getOrCreateCart(userId);
        boolean removed = cart.getItems().removeIf(item -> item.getId().equals(cartItemId));
        if (!removed) {
            throw new RuntimeException("Item not found in your cart");
        }
        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
        notifyCartSync(userId, "ITEM_REMOVED");
        return convertToDto(saved);
    }

    @Transactional
    public void removePurchasedItems(Long userId, Collection<Long> purchasedProductIds) {
        if (purchasedProductIds == null || purchasedProductIds.isEmpty()) {
            return;
        }
        Cart cart = getOrCreateCart(userId);
        Set<Long> pidSet = new HashSet<>(purchasedProductIds);
        boolean modified = cart.getItems().removeIf(item -> item.getProduct() != null && pidSet.contains(item.getProduct().getId()));
        if (modified) {
            cart.setUpdatedAt(LocalDateTime.now());
            cartRepository.save(cart);
            notifyCartSync(userId, "PURCHASED_REMOVED");
        }
    }

    @Transactional
    public void clearCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        cart.getItems().clear();
        cart.setUpdatedAt(LocalDateTime.now());
        cartRepository.save(cart);
        notifyCartSync(userId, "CLEARED");
    }

    public CartResponseDto convertToDto(Cart cart) {
        List<CartItemResponseDto> itemDtos = new ArrayList<>();
        double subtotal = 0.0;
        int totalItems = 0;
        int selectedItemCount = 0;
        double selectedSubtotal = 0.0;
        double selectedProductDiscount = 0.0;

        List<CartItem> items = cart.getItems() != null ? cart.getItems() : Collections.emptyList();
        List<Long> productIds = items.stream()
                .map(CartItem::getProduct)
                .filter(Objects::nonNull)
                .map(Product::getId)
                .toList();
        Map<Long, ProductDiscount> activeDiscounts = discountService.getActiveDiscountsByProductIds(productIds);

        for (CartItem item : items) {
            Product p = item.getProduct();
            String imageUrl = null;
            if (p.getImages() != null && !p.getImages().isEmpty()) {
                imageUrl = p.getImages().get(0).getUrl();
                if (imageUrl == null) imageUrl = p.getImages().get(0).getPublicId();
            }

            DiscountService.EffectivePricing ep = discountService.computeEffectivePricing(p, activeDiscounts.get(p.getId()));
            double currentUnitPrice = ep.effectivePrice();
            double itemTotal = OrderPricingService.round2(currentUnitPrice * item.getQuantity());
            boolean isSelected = Boolean.TRUE.equals(item.getSelected());

            subtotal += itemTotal;
            totalItems += item.getQuantity();
            if (isSelected) {
                selectedItemCount += item.getQuantity();
                selectedSubtotal += itemTotal;
                selectedProductDiscount += OrderPricingService.round2(ep.discountAmount() * item.getQuantity());
            }

            CartItemResponseDto dto = new CartItemResponseDto(
                    item.getId(),
                    p.getId(),
                    p.getName(),
                    p.getCategory(),
                    p.getDescription(),
                    currentUnitPrice,
                    item.getQuantity(),
                    imageUrl,
                    p.getStock(),
                    p.getSeller(),
                    itemTotal
            );
            dto.setSelected(isSelected);
            dto.setOriginalPrice(ep.originalPrice());
            dto.setDiscountPercent(ep.discountPercent());
            itemDtos.add(dto);
        }

        subtotal = OrderPricingService.round2(subtotal);
        selectedSubtotal = OrderPricingService.round2(selectedSubtotal);
        selectedProductDiscount = OrderPricingService.round2(selectedProductDiscount);
        OrderPricingService.PricingBreakdown selectedBreakdown = orderPricingService.calculate(selectedSubtotal, null);

        CartResponseDto response = new CartResponseDto(cart.getId(), cart.getUser().getId(), itemDtos, totalItems, subtotal);
        response.setSelectedItemCount(selectedItemCount);
        response.setSelectedSubtotal(selectedSubtotal);
        response.setSelectedProductDiscount(selectedProductDiscount);
        response.setSelectedTax(selectedBreakdown.tax());
        response.setSelectedShippingFee(selectedBreakdown.shippingFee());
        response.setSelectedTotalAmount(selectedBreakdown.totalAmount());
        return response;
    }
}
