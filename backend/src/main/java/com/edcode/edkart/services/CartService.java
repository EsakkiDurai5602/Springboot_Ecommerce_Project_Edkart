package com.edcode.edkart.services;

import com.edcode.edkart.dto.CartItemResponseDto;
import com.edcode.edkart.dto.CartResponseDto;
import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.CartItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.CartItemRepository;
import com.edcode.edkart.repository.CartRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class CartService {

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private CartItemRepository cartItemRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Transactional
    public Cart getOrCreateCart(Long userId) {
        return cartRepository.findByUserId(userId).orElseGet(() -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
            Cart newCart = new Cart(user);
            return cartRepository.save(newCart);
        });
    }

    public CartResponseDto getCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        return convertToDto(cart);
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

        // Find existing cart item or create new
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
            existingItem.setUnitPrice(product.getPrice()); // Keep price fresh
        } else {
            if (quantity > product.getStock()) {
                throw new RuntimeException("Requested quantity (" + quantity + ") exceeds available stock (" + product.getStock() + ")");
            }
            CartItem newItem = new CartItem(cart, product, quantity, product.getPrice());
            cart.getItems().add(newItem);
        }

        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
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
            item.setUnitPrice(product.getPrice());
        }

        cart.setUpdatedAt(LocalDateTime.now());
        Cart saved = cartRepository.save(cart);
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
        return convertToDto(saved);
    }

    @Transactional
    public void clearCart(Long userId) {
        Cart cart = getOrCreateCart(userId);
        cart.getItems().clear();
        cart.setUpdatedAt(LocalDateTime.now());
        cartRepository.save(cart);
    }

    public CartResponseDto convertToDto(Cart cart) {
        List<CartItemResponseDto> itemDtos = new ArrayList<>();
        double subtotal = 0.0;
        int totalItems = 0;

        if (cart.getItems() != null) {
            for (CartItem item : cart.getItems()) {
                Product p = item.getProduct();
                String imageUrl = null;
                if (p.getImages() != null && !p.getImages().isEmpty()) {
                    imageUrl = p.getImages().get(0).getUrl();
                    if (imageUrl == null) imageUrl = p.getImages().get(0).getPublicId();
                }

                double itemTotal = item.getUnitPrice() * item.getQuantity();
                subtotal += itemTotal;
                totalItems += item.getQuantity();

                itemDtos.add(new CartItemResponseDto(
                        item.getId(),
                        p.getId(),
                        p.getName(),
                        p.getCategory(),
                        p.getDescription(),
                        item.getUnitPrice(),
                        item.getQuantity(),
                        imageUrl,
                        p.getStock(),
                        p.getSeller(),
                        itemTotal
                ));
            }
        }

        return new CartResponseDto(cart.getId(), cart.getUser().getId(), itemDtos, totalItems, subtotal);
    }
}
