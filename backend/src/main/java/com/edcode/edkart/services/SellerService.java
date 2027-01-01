package com.edcode.edkart.services;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerAnalyticsDto;
import com.edcode.edkart.dto.SellerPublicProfileDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.ProductImage;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.RefundRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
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
    private RefundRepository refundRepository;

    @Autowired
    private ProductServices productServices;

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    @Autowired(required = false)
    private com.edcode.edkart.embedding.ProductEmbeddingService productEmbeddingService;

    public SellerProfile getProfileByUserId(Long userId) {
        return sellerProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new RuntimeException("Seller profile not found for user ID: " + userId));
    }

    public SellerProfile getProfileById(Long sellerId) {
        return sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller profile not found with ID: " + sellerId));
    }

    @Cacheable(cacheNames = CatalogCacheService.CACHE_PUBLIC_SELLER_PROFILE, key = "#sellerId", condition = "#sellerId != null")
    @Transactional(readOnly = true)
    public SellerPublicProfileDto getPublicProfileById(Long sellerId) {
        SellerProfile sp = getProfileById(sellerId);
        return new SellerPublicProfileDto(
                sp.getId(),
                sp.getBusinessName(),
                sp.getBusinessDescription(),
                sp.getVerificationStatus(),
                sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus(),
                sp.getCreatedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<ProductDto> getSellerProducts(Long sellerId) {
        List<Product> products = productRepository.findBySellerProfileId(sellerId);
        return products.stream()
                .map(this::convertSellerProduct)
                .collect(Collectors.toList());
    }

    @Transactional
    public ProductDto createProduct(Long sellerId, Product product) {
        if (product.getName() == null || product.getName().isBlank()
                || product.getDescription() == null || product.getDescription().isBlank()
                || product.getCategory() == null || product.getCategory().isBlank()
                || product.getPrice() == null || product.getPrice() < 0
                || product.getStock() == null || product.getStock() < 0
                || (product.getCostPrice() != null && product.getCostPrice() < 0)) {
            throw new IllegalArgumentException("Provide a product name, category, description, non-negative price, and non-negative stock and cost.");
        }
        if (product.getName().trim().length() > 255) {
            throw new IllegalArgumentException("Product name must be 255 characters or fewer.");
        }
        if (product.getDescription().trim().length() > 5000) {
            throw new IllegalArgumentException("Product description must be 5000 characters or fewer.");
        }
        SellerProfile seller = getProfileById(sellerId);
        product.setSellerProfile(seller);
        product.setSeller(seller.getBusinessName());
        product.setStatus("ACTIVE");
        product.setCreatedAt(LocalDateTime.now());
        product.setUpdatedAt(LocalDateTime.now());
        product.setImages(normalizeSellerImages(product, product.getImages(), true));

        Product saved = productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(saved.getId());
        }
        if (productEmbeddingService != null) {
            productEmbeddingService.scheduleProductReindex(saved.getId());
        }
        return convertSellerProduct(saved);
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
        if (productDetails.getCostPrice() != null) {
            if (productDetails.getCostPrice() < 0) {
                throw new IllegalArgumentException("Unit cost cannot be negative.");
            }
            product.setCostPrice(productDetails.getCostPrice());
        }
        if (productDetails.getDescription() != null) {
            if (productDetails.getDescription().isBlank()) {
                throw new IllegalArgumentException("Product description cannot be blank.");
            }
            if (productDetails.getDescription().trim().length() > 5000) {
                throw new IllegalArgumentException("Product description must be 5000 characters or fewer.");
            }
            product.setDescription(productDetails.getDescription().trim());
        }
        if (productDetails.getCategory() != null) product.setCategory(productDetails.getCategory());
        if (productDetails.getSubcategory() != null) product.setSubcategory(productDetails.getSubcategory().trim());
        if (productDetails.getBrand() != null) product.setBrand(productDetails.getBrand().trim());
        if (productDetails.getSpecifications() != null) product.setSpecifications(productDetails.getSpecifications().trim());
        if (productDetails.getStock() != null) {
            product.setStock(productDetails.getStock());
            if (product.getStock() == 0) {
                product.setStatus("OUT_OF_STOCK");
            } else if ("OUT_OF_STOCK".equals(product.getStatus())) {
                product.setStatus("ACTIVE");
            }
        }
        if (productDetails.getStatus() != null) product.setStatus(productDetails.getStatus());
        if (productDetails.getImages() != null) {
            product.setImages(normalizeSellerImages(product, productDetails.getImages(), true));
        }
        product.setUpdatedAt(LocalDateTime.now());

        Product updated = productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(updated.getId());
        }
        if (productEmbeddingService != null) {
            productEmbeddingService.scheduleProductReindex(updated.getId());
        }
        return convertSellerProduct(updated);
    }

    private List<ProductImage> normalizeSellerImages(Product owner, List<ProductImage> rawImages, boolean enforceBounds) {
        List<ProductImage> cleaned = new ArrayList<>();
        Set<String> seenUrls = new HashSet<>();
        if (rawImages != null) {
            for (ProductImage img : rawImages) {
                if (img == null || img.getUrl() == null || img.getUrl().isBlank()) {
                    continue;
                }
                String url = img.getUrl().trim();
                if (url.length() > 1000) {
                    throw new IllegalArgumentException("Image URL must be 1000 characters or fewer.");
                }
                boolean safeScheme = url.startsWith("https://")
                        || url.startsWith("http://")
                        || url.startsWith("/uploads/")
                        || url.startsWith("/assets/");
                if (!safeScheme) {
                    throw new IllegalArgumentException("Each product image must be an uploaded file or an http(s):// image URL.");
                }
                if (seenUrls.add(url)) {
                    cleaned.add(new ProductImage(url, owner));
                }
            }
        }
        if (enforceBounds && (cleaned.size() < 2 || cleaned.size() > 5)) {
            throw new IllegalArgumentException("Please provide between 2 and 5 unique product images (uploaded files or image links).");
        }
        return cleaned;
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
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(updated.getId());
        }
        return convertSellerProduct(updated);
    }

    @Transactional
    public Map<String, Object> deleteProduct(Long sellerId, Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

        if (product.getSellerProfile() == null || !product.getSellerProfile().getId().equals(sellerId)) {
            throw new AccessDeniedException("Forbidden: Product does not belong to this seller");
        }

        String productName = product.getName();
        try {
            productRepository.delete(product);
            productRepository.flush();
            if (catalogCacheService != null) {
                catalogCacheService.evictProductAndCatalog(productId);
            }
            return Map.of("productId", productId, "name", productName, "mode", "DELETED");
        } catch (Exception ex) {
            // Product is referenced by historical orders/cart/wishlist; archive safely instead of breaking records
            product.setStatus("INACTIVE");
            product.setStock(0);
            product.setUpdatedAt(LocalDateTime.now());
            productRepository.save(product);
            if (catalogCacheService != null) {
                catalogCacheService.evictProductAndCatalog(productId);
            }
            return Map.of("productId", productId, "name", productName, "mode", "ARCHIVED");
        }
    }

    @Transactional(readOnly = true)
    public List<ProductDto> getLowStockProducts(Long sellerId, int threshold) {
        List<Product> products = productRepository.findBySellerProfileIdAndStockLessThanEqual(sellerId, threshold);
        return products.stream().map(this::convertSellerProduct).collect(Collectors.toList());
    }

    private ProductDto convertSellerProduct(Product product) {
        ProductDto dto = productServices.convertToDto(product);
        dto.setCostPrice(product.getCostPrice());
        return dto;
    }

    @Transactional(readOnly = true)
    public List<Order> getSellerOrders(Long sellerId) {
        List<Order> orders = orderRepository.findOrdersBySellerProfileId(sellerId);
        orders.forEach(o -> o.getOrderItem().size());
        return orders;
    }

    @Transactional
    public Order updateSellerOrderStatus(Long sellerId, String orderNo, String requestedStatus) {
        Order order = orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found"));
        String nextStatus = requestedStatus == null ? "" : requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!"SHIPPED".equals(nextStatus) && !"DELIVERED".equals(nextStatus)) {
            throw new IllegalArgumentException("Invalid seller order status. Choose shipped or delivered.");
        }
        List<OrderItem> ownedItems = order.getOrderItem().stream()
                .filter(item -> item.getProduct() != null
                        && item.getProduct().getSellerProfile() != null
                        && sellerId.equals(item.getProduct().getSellerProfile().getId()))
                .collect(Collectors.toList());
        if (ownedItems.isEmpty()) {
            throw new AccessDeniedException("This order does not contain products owned by your store.");
        }

        List<OrderItem> transitionItems = ownedItems.stream()
                .filter(item -> nextStatus.equals("SHIPPED")
                        ? "PROCESSING".equalsIgnoreCase(item.getFulfillmentStatus())
                        : "SHIPPED".equalsIgnoreCase(item.getFulfillmentStatus()))
                .collect(Collectors.toList());
        if (transitionItems.isEmpty()) {
            throw new IllegalArgumentException("No items in your store are ready for this status transition.");
        }
        for (OrderItem item : transitionItems) {
            item.setFulfillmentStatus(nextStatus);
            if ("DELIVERED".equals(nextStatus)) {
                item.setDeliveredAt(LocalDateTime.now());
            }
        }
        refreshOrderStatus(order);
        return orderRepository.save(order);
    }

    @Transactional
    public Order confirmCodCollection(Long sellerId, String orderNo) {
        Order order = orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found"));
        if (order.getPaymentMethod() == null
                || !(order.getPaymentMethod().toUpperCase(Locale.ROOT).contains("COD")
                || order.getPaymentMethod().toLowerCase(Locale.ROOT).contains("cash on delivery"))) {
            throw new IllegalArgumentException("This order was not placed with cash on delivery.");
        }

        List<OrderItem> ownedItems = order.getOrderItem().stream()
                .filter(item -> item.getProduct() != null
                        && item.getProduct().getSellerProfile() != null
                        && sellerId.equals(item.getProduct().getSellerProfile().getId()))
                .collect(Collectors.toList());
        if (ownedItems.isEmpty()) {
            throw new AccessDeniedException("This order does not contain products owned by your store.");
        }
        if (ownedItems.stream().anyMatch(item -> {
            String status = item.getFulfillmentStatus() == null
                    ? "" : item.getFulfillmentStatus().toUpperCase(Locale.ROOT);
            return !"DELIVERED".equals(status) && !"CANCELLED".equals(status) && !"RETURNED".equals(status);
        })) {
            throw new IllegalArgumentException("Cash on delivery can only be confirmed after your items are delivered.");
        }
        List<OrderItem> deliveredItems = ownedItems.stream()
                .filter(item -> "DELIVERED".equalsIgnoreCase(item.getFulfillmentStatus()))
                .collect(Collectors.toList());
        if (deliveredItems.isEmpty()) {
            throw new IllegalArgumentException("There are no delivered items to collect cash for.");
        }
        deliveredItems.forEach(item -> item.setPaymentCollected(true));
        boolean allItemsSettled = order.getOrderItem().stream().allMatch(item ->
                "CANCELLED".equalsIgnoreCase(item.getFulfillmentStatus())
                        || Boolean.TRUE.equals(item.getPaymentCollected()));
        if (allItemsSettled) {
            double collectedAmount = OrderPaymentAmounts.collectedCashOnDeliveryAmount(order);
            double refunded = Optional.ofNullable(refundRepository.sumCompletedForOrder(order.getId())).orElse(0.0);
            if (collectedAmount > 0.0) {
                order.setPaymentStatus(refunded <= 0.0
                        ? "PAID"
                        : refunded + 0.009 >= collectedAmount ? "REFUNDED" : "PARTIALLY_REFUNDED");
            }
        }
        return orderRepository.save(order);
    }

    private void refreshOrderStatus(Order order) {
        List<String> statuses = order.getOrderItem().stream()
                .map(item -> item.getFulfillmentStatus() == null
                        ? "" : item.getFulfillmentStatus().toUpperCase(Locale.ROOT))
                .collect(Collectors.toList());
        if (statuses.stream().allMatch(status -> "CANCELLED".equals(status) || "RETURNED".equals(status))) {
            order.setStatus(statuses.stream().allMatch("CANCELLED"::equals) ? "CANCELLED" : "RETURNED");
        } else if (statuses.stream().allMatch(status -> "DELIVERED".equals(status)
                || "RETURNED".equals(status) || "CANCELLED".equals(status))) {
            order.setStatus("DELIVERED");
        } else if (statuses.stream().anyMatch("SHIPPED"::equals)) {
            order.setStatus("SHIPPED");
        } else {
            order.setStatus("PROCESSING");
        }
    }

    @Transactional(readOnly = true)
    public SellerAnalyticsDto getSellerAnalytics(Long sellerId, String period) {
        SellerProfile seller = getProfileById(sellerId);
        List<Order> orders = orderRepository.findOrdersBySellerProfileId(sellerId);
        List<Product> products = productRepository.findBySellerProfileId(sellerId);

        double totalRevenue = 0.0;
        double totalCost = 0.0;
        double inventoryValue = 0.0;
        int totalUnitsSold = 0;
        int totalStock = 0;
        int productsMissingCost = 0;
        boolean costDataComplete = true;
        boolean soldCostDataComplete = true;
        Set<String> soldOrders = new HashSet<>();
        Map<Long, Integer> productUnitsSold = new HashMap<>();
        Map<Long, Double> productRevenue = new HashMap<>();
        Map<Long, String> productNames = new HashMap<>();

        for (Order order : orders) {
            if (order.getOrderItem() != null) {
                for (OrderItem item : order.getOrderItem()) {
                    if (item.getProduct() != null && item.getProduct().getSellerProfile() != null
                            && item.getProduct().getSellerProfile().getId().equals(sellerId)) {
                        String fulfillmentStatus = item.getFulfillmentStatus() == null
                                ? "" : item.getFulfillmentStatus().toUpperCase(Locale.ROOT);
                        int units = Boolean.TRUE.equals(item.getPaymentCollected())
                                && ("DELIVERED".equals(fulfillmentStatus) || "RETURNED".equals(fulfillmentStatus))
                                ? Math.max(0, item.getQuantity() - item.getCancelledQuantity() - item.getReturnedQuantity())
                                : 0;
                        if (units == 0) {
                            continue;
                        }
                        double itemRevenue = item.getPrice() * units;
                        totalRevenue += itemRevenue;
                        totalUnitsSold += units;
                        soldOrders.add(order.getOrderNo());

                        Long pid = item.getProduct().getId();
                        productUnitsSold.put(pid, productUnitsSold.getOrDefault(pid, 0) + units);
                        productRevenue.put(pid, productRevenue.getOrDefault(pid, 0.0) + itemRevenue);
                        productNames.put(pid, item.getName());
                        if (item.getCostPrice() == null) {
                            costDataComplete = false;
                            soldCostDataComplete = false;
                        } else {
                            totalCost += item.getCostPrice() * units;
                        }
                    }
                }
            }
        }

        int lowStockCount = (int) products.stream().filter(p -> p.getStock() <= 10).count();
        for (Product product : products) {
            totalStock += product.getStock();
            if (product.getCostPrice() == null) {
                productsMissingCost++;
                costDataComplete = false;
            } else {
                inventoryValue += product.getCostPrice() * product.getStock();
            }
        }

        List<Map<String, Object>> topProducts = productUnitsSold.entrySet().stream()
                .sorted(Map.Entry.<Long, Integer>comparingByValue().reversed())
                .limit(5)
                .map(e -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("productId", e.getKey());
                    map.put("productName", productNames.get(e.getKey()));
                    map.put("unitsSold", e.getValue());
                    map.put("revenue", productRevenue.get(e.getKey()));
                    Product product = products.stream()
                            .filter(candidate -> candidate.getId().equals(e.getKey()))
                            .findFirst()
                            .orElse(null);
                    if (product != null && product.getCostPrice() != null) {
                        map.put("grossProfit", productRevenue.get(e.getKey())
                                - product.getCostPrice() * e.getValue());
                    }
                    return map;
                })
                .collect(Collectors.toList());

        SellerAnalyticsDto analytics = new SellerAnalyticsDto(
                sellerId,
                seller.getBusinessName(),
                Math.round(totalRevenue * 100.0) / 100.0,
                soldOrders.size(),
                totalUnitsSold,
                lowStockCount,
                period != null ? period : "ALL_TIME",
                topProducts
        );
        analytics.setTotalProducts(products.size());
        analytics.setTotalStock(totalStock);
        analytics.setInventoryValue(productsMissingCost == 0 ? Math.round(inventoryValue * 100.0) / 100.0 : null);
        analytics.setGrossProfit(soldCostDataComplete
                ? Math.round((totalRevenue - totalCost) * 100.0) / 100.0
                : null);
        analytics.setCostDataComplete(costDataComplete);
        analytics.setProductsMissingCost(productsMissingCost);
        return analytics;
    }
}
