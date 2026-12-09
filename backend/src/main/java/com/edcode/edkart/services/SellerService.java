package com.edcode.edkart.services;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerAnalyticsDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class SellerService {

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private ProductServices productServices;

    public SellerProfile getProfileByUserId(Long userId) {
        return sellerProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new RuntimeException("Seller profile not found for user ID: " + userId));
    }

    public SellerProfile getProfileById(Long sellerId) {
        return sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller profile not found with ID: " + sellerId));
    }

    public List<ProductDto> getSellerProducts(Long sellerId) {
        List<Product> products = productRepository.findBySellerProfileId(sellerId);
        return products.stream()
                .map(productServices::convertToDto)
                .collect(Collectors.toList());
    }

    @Transactional
    public ProductDto createProduct(Long sellerId, Product product) {
        SellerProfile seller = getProfileById(sellerId);
        product.setSellerProfile(seller);
        product.setSeller(seller.getBusinessName());
        product.setStatus("ACTIVE");
        product.setCreatedAt(LocalDateTime.now());
        product.setUpdatedAt(LocalDateTime.now());

        Product saved = productRepository.save(product);
        return productServices.convertToDto(saved);
    }

    @Transactional
    public ProductDto updateProduct(Long sellerId, Long productId, Product productDetails) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

        if (product.getSellerProfile() == null || !product.getSellerProfile().getId().equals(sellerId)) {
            throw new RuntimeException("Forbidden: Product does not belong to this seller");
        }

        if (productDetails.getName() != null) product.setName(productDetails.getName());
        if (productDetails.getPrice() != null) product.setPrice(productDetails.getPrice());
        if (productDetails.getDescription() != null) product.setDescription(productDetails.getDescription());
        if (productDetails.getCategory() != null) product.setCategory(productDetails.getCategory());
        if (productDetails.getStock() != null) {
            product.setStock(productDetails.getStock());
            if (product.getStock() == 0) {
                product.setStatus("OUT_OF_STOCK");
            } else if ("OUT_OF_STOCK".equals(product.getStatus())) {
                product.setStatus("ACTIVE");
            }
        }
        if (productDetails.getStatus() != null) product.setStatus(productDetails.getStatus());
        if (productDetails.getImages() != null && !productDetails.getImages().isEmpty()) {
            product.setImages(productDetails.getImages());
        }
        product.setUpdatedAt(LocalDateTime.now());

        Product updated = productRepository.save(product);
        return productServices.convertToDto(updated);
    }

    @Transactional
    public ProductDto updateStock(Long sellerId, Long productId, int newStock) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

        if (product.getSellerProfile() == null || !product.getSellerProfile().getId().equals(sellerId)) {
            throw new RuntimeException("Forbidden: Product does not belong to this seller");
        }

        if (newStock < 0) {
            throw new RuntimeException("Stock quantity cannot be negative");
        }

        product.setStock(newStock);
        if (newStock == 0) {
            product.setStatus("OUT_OF_STOCK");
        } else if ("OUT_OF_STOCK".equals(product.getStatus())) {
            product.setStatus("ACTIVE");
        }
        product.setUpdatedAt(LocalDateTime.now());

        Product updated = productRepository.save(product);
        return productServices.convertToDto(updated);
    }

    public List<ProductDto> getLowStockProducts(Long sellerId, int threshold) {
        List<Product> products = productRepository.findBySellerProfileIdAndStockLessThanEqual(sellerId, threshold);
        return products.stream().map(productServices::convertToDto).collect(Collectors.toList());
    }

    public List<Order> getSellerOrders(Long sellerId) {
        return orderRepository.findOrdersBySellerProfileId(sellerId);
    }

    @Transactional
    public Order updateSellerOrderStatus(Long sellerId, String orderNo, String requestedStatus) {
        Order order = orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found"));
        boolean ownsAllItems = order.getOrderItem() != null
                && !order.getOrderItem().isEmpty()
                && order.getOrderItem().stream().allMatch(item ->
                        item.getProduct() != null
                                && item.getProduct().getSellerProfile() != null
                                && sellerId.equals(item.getProduct().getSellerProfile().getId()));
        if (!ownsAllItems) {
            throw new AccessDeniedException("This order contains products that are not all owned by your store.");
        }

        String currentStatus = order.getStatus() == null ? "" : order.getStatus().toUpperCase(Locale.ROOT);
        String nextStatus = requestedStatus == null ? "" : requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!"SHIPPED".equals(nextStatus) && !"DELIVERED".equals(nextStatus)) {
            throw new IllegalArgumentException("Invalid seller order status. Choose shipped or delivered.");
        }
        if (nextStatus.equals(currentStatus)) {
            return order;
        }
        boolean validTransition = ("PROCESSING".equals(currentStatus) && "SHIPPED".equals(nextStatus))
                || ("SHIPPED".equals(currentStatus) && "DELIVERED".equals(nextStatus));
        if (!validTransition) {
            throw new IllegalArgumentException(
                    "Invalid order status transition. Move from Processing to Shipped, then from Shipped to Delivered.");
        }

        order.setStatus(nextStatus);
        return orderRepository.save(order);
    }

    public SellerAnalyticsDto getSellerAnalytics(Long sellerId, String period) {
        SellerProfile seller = getProfileById(sellerId);
        List<Order> orders = orderRepository.findOrdersBySellerProfileId(sellerId);
        List<Product> products = productRepository.findBySellerProfileId(sellerId);

        double totalRevenue = 0.0;
        int totalUnitsSold = 0;
        Map<Long, Integer> productUnitsSold = new HashMap<>();
        Map<Long, Double> productRevenue = new HashMap<>();
        Map<Long, String> productNames = new HashMap<>();

        for (Order order : orders) {
            if (order.getOrderItem() != null) {
                for (OrderItem item : order.getOrderItem()) {
                    if (item.getProduct() != null && item.getProduct().getSellerProfile() != null
                            && item.getProduct().getSellerProfile().getId().equals(sellerId)) {
                        double itemRevenue = item.getPrice() * item.getQuantity();
                        totalRevenue += itemRevenue;
                        totalUnitsSold += item.getQuantity();

                        Long pid = item.getProduct().getId();
                        productUnitsSold.put(pid, productUnitsSold.getOrDefault(pid, 0) + item.getQuantity());
                        productRevenue.put(pid, productRevenue.getOrDefault(pid, 0.0) + itemRevenue);
                        productNames.put(pid, item.getName());
                    }
                }
            }
        }

        int lowStockCount = (int) products.stream().filter(p -> p.getStock() <= 10).count();

        List<Map<String, Object>> topProducts = productUnitsSold.entrySet().stream()
                .sorted(Map.Entry.<Long, Integer>comparingByValue().reversed())
                .limit(5)
                .map(e -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("productId", e.getKey());
                    map.put("productName", productNames.get(e.getKey()));
                    map.put("unitsSold", e.getValue());
                    map.put("revenue", productRevenue.get(e.getKey()));
                    return map;
                })
                .collect(Collectors.toList());

        return new SellerAnalyticsDto(
                sellerId,
                seller.getBusinessName(),
                Math.round(totalRevenue * 100.0) / 100.0,
                orders.size(),
                totalUnitsSold,
                lowStockCount,
                period != null ? period : "ALL_TIME",
                topProducts
        );
    }
}
