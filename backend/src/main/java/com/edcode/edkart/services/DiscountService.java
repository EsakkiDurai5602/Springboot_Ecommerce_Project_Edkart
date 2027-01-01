package com.edcode.edkart.services;

import com.edcode.edkart.dto.ProductDiscountDto;
import com.edcode.edkart.dto.SellerDiscountRequestDto;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.ProductDiscount;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.ProductDiscountRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class DiscountService {

    public static final double MAX_PERCENTAGE_DISCOUNT = 90.0;

    @Autowired
    private ProductDiscountRepository discountRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    public record EffectivePricing(
            double originalPrice,
            double effectivePrice,
            double discountAmount,
            double discountPercent,
            ProductDiscount activeDiscount
    ) {}

    public EffectivePricing computeEffectivePricing(Product product, ProductDiscount discount) {
        double originalPrice = product.getPrice() != null ? round2(product.getPrice()) : 0.0;
        if (discount == null || !discount.isCurrentlyEffective(LocalDateTime.now()) || originalPrice <= 0.0) {
            return new EffectivePricing(originalPrice, originalPrice, 0.0, 0.0, null);
        }

        double discountAmount;
        if ("PERCENTAGE".equalsIgnoreCase(discount.getDiscountType())) {
            discountAmount = round2(originalPrice * (discount.getDiscountValue() / 100.0));
        } else {
            discountAmount = round2(Math.min(discount.getDiscountValue(), originalPrice - 1.0));
        }
        discountAmount = Math.max(0.0, Math.min(discountAmount, Math.max(0.0, originalPrice - 1.0)));
        double effectivePrice = round2(Math.max(1.0, originalPrice - discountAmount));
        double pct = originalPrice > 0.0 ? round2((discountAmount / originalPrice) * 100.0) : 0.0;
        return new EffectivePricing(originalPrice, effectivePrice, discountAmount, pct, discount);
    }

    @Transactional(readOnly = true)
    public Map<Long, ProductDiscount> getActiveDiscountsByProductIds(Collection<Long> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<ProductDiscount> active = discountRepository.findActiveForProducts(productIds, LocalDateTime.now());
        Map<Long, ProductDiscount> map = new HashMap<>();
        for (ProductDiscount d : active) {
            if (d.getProduct() != null && !map.containsKey(d.getProduct().getId())) {
                map.put(d.getProduct().getId(), d);
            }
        }
        return map;
    }

    @Transactional(readOnly = true)
    public ProductDiscount getActiveDiscountForProduct(Long productId) {
        if (productId == null) return null;
        return getActiveDiscountsByProductIds(List.of(productId)).get(productId);
    }

    @Transactional(readOnly = true)
    public EffectivePricing getEffectivePricing(Product product) {
        if (product == null || product.getId() == null) {
            return new EffectivePricing(0.0, 0.0, 0.0, 0.0, null);
        }
        ProductDiscount active = getActiveDiscountForProduct(product.getId());
        return computeEffectivePricing(product, active);
    }

    @Transactional(readOnly = true)
    public List<ProductDiscountDto> getSellerDiscounts(Long sellerId, String statusFilter) {
        LocalDateTime now = LocalDateTime.now();
        List<ProductDiscount> all = discountRepository.findBySellerIdOrderByCreatedAtDesc(sellerId);
        return all.stream()
                .map(d -> toDto(d, now))
                .filter(dto -> statusFilter == null || statusFilter.isBlank() || "ALL".equalsIgnoreCase(statusFilter)
                        || statusFilter.equalsIgnoreCase(dto.getStatus()))
                .toList();
    }

    @Transactional
    public List<ProductDiscountDto> createSellerDiscounts(Long sellerId, SellerDiscountRequestDto request) {
        validateDiscountRequest(request);
        SellerProfile seller = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new IllegalArgumentException("Seller profile not found with ID: " + sellerId));

        List<Long> targetProductIds = resolveTargetProductIds(request);
        if (targetProductIds.isEmpty()) {
            throw new IllegalArgumentException("Provide at least one product ID for this discount.");
        }

        LocalDateTime now = LocalDateTime.now();
        List<ProductDiscount> toSave = new ArrayList<>();
        for (Long pid : targetProductIds) {
            Product product = productRepository.findById(pid)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found with ID: " + pid));
            if (product.getSellerProfile() == null || !product.getSellerProfile().getId().equals(sellerId)) {
                throw new AccessDeniedException("Forbidden: Product #" + pid + " does not belong to your seller account.");
            }
            validateProductSpecificDiscountBounds(product, request.getDiscountType(), request.getDiscountValue());

            ProductDiscount discount = new ProductDiscount();
            discount.setSeller(seller);
            discount.setProduct(product);
            discount.setName(request.getName().trim());
            discount.setDiscountType(request.getDiscountType().trim().toUpperCase(Locale.ROOT));
            discount.setDiscountValue(round2(request.getDiscountValue()));
            discount.setStartDate(request.getStartDate());
            discount.setEndDate(request.getEndDate());
            discount.setActive(request.getActive() == null || request.getActive());
            discount.setCreatedAt(now);
            discount.setUpdatedAt(now);
            toSave.add(discount);
        }

        List<ProductDiscount> saved = discountRepository.saveAll(toSave);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductsAndPricing(targetProductIds);
        }
        return saved.stream().map(d -> toDto(d, now)).toList();
    }

    @Transactional
    public ProductDiscountDto updateSellerDiscount(Long sellerId, Long discountId, SellerDiscountRequestDto request) {
        validateDiscountRequest(request);
        ProductDiscount discount = discountRepository.findByIdAndSellerId(discountId, sellerId)
                .orElseThrow(() -> new AccessDeniedException("Discount not found or does not belong to your seller account."));

        Product product = discount.getProduct();
        validateProductSpecificDiscountBounds(product, request.getDiscountType(), request.getDiscountValue());

        LocalDateTime now = LocalDateTime.now();
        discount.setName(request.getName().trim());
        discount.setDiscountType(request.getDiscountType().trim().toUpperCase(Locale.ROOT));
        discount.setDiscountValue(round2(request.getDiscountValue()));
        discount.setStartDate(request.getStartDate());
        discount.setEndDate(request.getEndDate());
        if (request.getActive() != null) {
            discount.setActive(request.getActive());
        }
        discount.setUpdatedAt(now);
        ProductDiscount saved = discountRepository.save(discount);
        if (catalogCacheService != null && product != null) {
            catalogCacheService.evictProductsAndPricing(List.of(product.getId()));
        }
        return toDto(saved, now);
    }

    @Transactional
    public ProductDiscountDto deactivateSellerDiscount(Long sellerId, Long discountId) {
        ProductDiscount discount = discountRepository.findByIdAndSellerId(discountId, sellerId)
                .orElseThrow(() -> new AccessDeniedException("Discount not found or does not belong to your seller account."));
        discount.setActive(false);
        discount.setUpdatedAt(LocalDateTime.now());
        ProductDiscount saved = discountRepository.save(discount);
        if (catalogCacheService != null && saved.getProduct() != null) {
            catalogCacheService.evictProductsAndPricing(List.of(saved.getProduct().getId()));
        }
        return toDto(saved, LocalDateTime.now());
    }

    private List<Long> resolveTargetProductIds(SellerDiscountRequestDto request) {
        LinkedHashSet<Long> ids = new LinkedHashSet<>();
        if (request.getProductId() != null) {
            ids.add(request.getProductId());
        }
        if (request.getProductIds() != null) {
            for (Long pid : request.getProductIds()) {
                if (pid != null) ids.add(pid);
            }
        }
        return new ArrayList<>(ids);
    }

    private void validateDiscountRequest(SellerDiscountRequestDto request) {
        if (request == null) {
            throw new IllegalArgumentException("Discount details are required.");
        }
        String type = request.getDiscountType() != null ? request.getDiscountType().trim().toUpperCase(Locale.ROOT) : "";
        if (!"PERCENTAGE".equals(type) && !"FIXED".equals(type)) {
            throw new IllegalArgumentException("Discount type must be PERCENTAGE or FIXED.");
        }
        if (request.getDiscountValue() == null || request.getDiscountValue() <= 0) {
            throw new IllegalArgumentException("Discount value must be greater than zero.");
        }
        if ("PERCENTAGE".equals(type) && (request.getDiscountValue() < 1.0 || request.getDiscountValue() > MAX_PERCENTAGE_DISCOUNT)) {
            throw new IllegalArgumentException("Percentage discount must be between 1% and " + (int) MAX_PERCENTAGE_DISCOUNT + "%.");
        }
        if (request.getStartDate() == null || request.getEndDate() == null) {
            throw new IllegalArgumentException("Start date and end date are required.");
        }
        if (!request.getEndDate().isAfter(request.getStartDate())) {
            throw new IllegalArgumentException("End date must be after start date.");
        }
    }

    private void validateProductSpecificDiscountBounds(Product product, String discountType, Double discountValue) {
        if ("FIXED".equalsIgnoreCase(discountType) && product.getPrice() != null) {
            if (discountValue >= product.getPrice()) {
                throw new IllegalArgumentException(
                        "Fixed discount (₹" + discountValue + ") must be less than product price (₹" + product.getPrice() + ") for " + product.getName());
            }
        }
    }

    private ProductDiscountDto toDto(ProductDiscount d, LocalDateTime now) {
        ProductDiscountDto dto = new ProductDiscountDto();
        dto.setId(d.getId());
        dto.setSellerId(d.getSeller() != null ? d.getSeller().getId() : null);
        if (d.getProduct() != null) {
            dto.setProductId(d.getProduct().getId());
            dto.setProductName(d.getProduct().getName());
            EffectivePricing ep = computeEffectivePricing(d.getProduct(), d);
            dto.setOriginalPrice(d.getProduct().getPrice());
            dto.setDiscountedPrice(ep.effectivePrice());
        }
        dto.setName(d.getName());
        dto.setDiscountType(d.getDiscountType());
        dto.setDiscountValue(d.getDiscountValue());
        dto.setStartDate(d.getStartDate());
        dto.setEndDate(d.getEndDate());
        dto.setActive(d.getActive());
        dto.setStatus(d.resolveStatus(now));
        dto.setCreatedAt(d.getCreatedAt());
        return dto;
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
