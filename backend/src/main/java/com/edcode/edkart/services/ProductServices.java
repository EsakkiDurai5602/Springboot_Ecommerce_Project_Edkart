package com.edcode.edkart.services;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.ProductImageDto;
import com.edcode.edkart.dto.ProductReviewDto;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.ProductDiscount;
import com.edcode.edkart.entity.ProductReview;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.ProductReviewRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.spec.ProductSpecification;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ProductServices {

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private ProductReviewRepository productReviewRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private DiscountService discountService;

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    @Autowired(required = false)
    private com.edcode.edkart.embedding.ProductEmbeddingService productEmbeddingService;

    @Cacheable(
            cacheNames = CatalogCacheService.CACHE_PRODUCT_LIST,
            key = "T(java.lang.Math).max(0, #page) + ':' + T(java.lang.Math).min(T(java.lang.Math).max(1, #size), 200)"
    )
    @Transactional(readOnly = true)
    public Map<String, Object> getProductList(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 200);
        Pageable pageable = PageRequest.of(safePage, safeSize);
        Page<Product> products = productRepository.findAll(pageable);
        List<ProductDto> productDto = convertToDtos(products.getContent());
        Map<String, Object> response = new HashMap<>();
        response.put("products", productDto);
        response.put("total products", products.getTotalElements());
        response.put("totalElements", products.getTotalElements());
        response.put("totalPages", products.getTotalPages());
        response.put("page", safePage);
        response.put("size", safeSize);
        return response;
    }

    @Transactional(readOnly = true)
    public Product getProductById(Long id) {
        return productRepository.findById(id).orElseThrow(() -> new RuntimeException("Product not found"));
    }

    @Cacheable(cacheNames = CatalogCacheService.CACHE_PRODUCT_BY_ID, key = "#id", condition = "#id != null")
    @Transactional(readOnly = true)
    public ProductDto getProductDtoById(Long id) {
        return convertToDto(getProductById(id));
    }

    @Transactional(readOnly = true)
    public List<ProductDto> filterProducts(String category, Double minPrice, Double maxPrice, String keyword, Double ratings) {
        return filterProducts(category, minPrice, maxPrice, keyword, ratings, false, "featured");
    }

    @Transactional(readOnly = true)
    public List<ProductDto> filterProducts(
            String category,
            Double minPrice,
            Double maxPrice,
            String keyword,
            Double ratings,
            Boolean inStock,
            String sortBy) {
        return filterProducts(category, null, null, null, null, minPrice, maxPrice, keyword, ratings, inStock, null, false, sortBy);
    }

    @Transactional(readOnly = true)
    public List<ProductDto> filterProducts(
            String category,
            String subcategory,
            String brand,
            String seller,
            Long sellerId,
            Double minPrice,
            Double maxPrice,
            String keyword,
            Double ratings,
            Boolean inStock,
            Double minDiscount,
            Boolean discountedOnly,
            String sortBy) {
        Specification<Product> spec = Specification.allOf(
                ProductSpecification.hasCategory(category),
                ProductSpecification.hasSubcategory(subcategory),
                ProductSpecification.hasBrand(brand),
                ProductSpecification.hasSeller(seller),
                ProductSpecification.hasSellerId(sellerId),
                ProductSpecification.hasKeyword(keyword),
                ProductSpecification.hasRatings(ratings),
                ProductSpecification.isInStock(inStock)
        );

        // Fetch matching base spec, compute authoritative discounted prices, then apply price/discount filter & sort
        List<Product> candidates = productRepository.findAll(spec);
        List<ProductDto> dtos = convertToDtos(candidates);

        return dtos.stream()
                .filter(p -> minPrice == null || (p.getPrice() != null && p.getPrice() >= minPrice))
                .filter(p -> maxPrice == null || (p.getPrice() != null && p.getPrice() <= maxPrice))
                .filter(p -> !Boolean.TRUE.equals(discountedOnly) || (p.getDiscountPercent() != null && p.getDiscountPercent() > 0))
                .filter(p -> minDiscount == null || minDiscount <= 0 || (p.getDiscountPercent() != null && p.getDiscountPercent() >= minDiscount))
                .sorted(buildDtoComparator(sortBy))
                .toList();
    }

    @Cacheable(
            cacheNames = CatalogCacheService.CACHE_CATALOG_SEARCH,
            key = "T(com.edcode.edkart.services.CatalogCacheService).buildSearchKey(#category,#subcategory,#brand,#seller,#sellerId,#minPrice,#maxPrice,#keyword,#ratings,#inStock,#minDiscount,#discountedOnly,#sortBy,#page,#size)"
    )
    @Transactional(readOnly = true)
    public Map<String, Object> searchCatalogPaginated(
            String category,
            String subcategory,
            String brand,
            String seller,
            Long sellerId,
            Double minPrice,
            Double maxPrice,
            String keyword,
            Double ratings,
            Boolean inStock,
            Double minDiscount,
            Boolean discountedOnly,
            String sortBy,
            int page,
            int size) {
        List<ProductDto> allMatches = filterProducts(
                category, subcategory, brand, seller, sellerId,
                minPrice, maxPrice, keyword, ratings, inStock, minDiscount, discountedOnly, sortBy
        );

        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        int totalElements = allMatches.size();
        int totalPages = Math.max(1, (int) Math.ceil((double) totalElements / safeSize));
        int fromIndex = Math.min(safePage * safeSize, totalElements);
        int toIndex = Math.min(fromIndex + safeSize, totalElements);

        List<ProductDto> paged = allMatches.subList(fromIndex, toIndex);

        Map<String, Object> response = new HashMap<>();
        response.put("products", paged);
        response.put("totalElements", totalElements);
        response.put("totalPages", totalPages);
        response.put("page", safePage);
        response.put("size", safeSize);
        response.put("facets", getCatalogFacets());
        return response;
    }

    @Cacheable(cacheNames = CatalogCacheService.CACHE_CATALOG_FACETS, key = "'all'")
    @Transactional(readOnly = true)
    public Map<String, Object> getCatalogFacets() {
        List<Product> all = productRepository.findAll();
        Set<String> categories = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        Set<String> subcategories = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        Set<String> brands = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        Set<String> sellers = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);

        for (Product p : all) {
            if (p.getCategory() != null && !p.getCategory().isBlank()) categories.add(p.getCategory().trim());
            if (p.getSubcategory() != null && !p.getSubcategory().isBlank()) subcategories.add(p.getSubcategory().trim());
            if (p.getBrand() != null && !p.getBrand().isBlank()) brands.add(p.getBrand().trim());
            if (p.getSeller() != null && !p.getSeller().isBlank()) sellers.add(p.getSeller().trim());
        }

        return Map.of(
                "categories", new ArrayList<>(categories),
                "subcategories", new ArrayList<>(subcategories),
                "brands", new ArrayList<>(brands),
                "sellers", new ArrayList<>(sellers)
        );
    }

    @Cacheable(cacheNames = CatalogCacheService.CACHE_DISCOUNTED_PRODUCTS, key = "'all'")
    @Transactional(readOnly = true)
    public List<ProductDto> getDiscountedProducts() {
        return filterProducts(null, null, null, null, null, null, null, null, null, false, 1.0, true, "highest_discount");
    }

    private Comparator<ProductDto> buildDtoComparator(String sortBy) {
        if ("price_asc".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing(p -> p.getPrice() != null ? p.getPrice() : 0.0);
        } else if ("price_desc".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDto p) -> p.getPrice() != null ? p.getPrice() : 0.0).reversed();
        } else if ("rating".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDto p) -> p.getRating() != null ? p.getRating() : 0.0).reversed();
        } else if ("popularity".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDto p) -> p.getNumOfReviews() != null ? p.getNumOfReviews() : 0).reversed()
                    .thenComparing(Comparator.comparing((ProductDto p) -> p.getRating() != null ? p.getRating() : 0.0).reversed());
        } else if ("highest_discount".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDto p) -> p.getDiscountPercent() != null ? p.getDiscountPercent() : 0.0).reversed();
        } else if ("newest".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDto p) -> p.getId() != null ? p.getId() : 0L).reversed();
        }
        return (a, b) -> 0;
    }

    @Transactional
    public ProductReviewDto addReview(ProductReviewDto productReviewDto, User author) {
        Product product = productRepository.findById(productReviewDto.getId())
                .orElseThrow(() -> new RuntimeException("Product not found"));

        ProductReview productReview = new ProductReview();
        productReview.setComment(productReviewDto.getComment().trim());
        productReview.setRating(productReviewDto.getRating());
        productReview.setProduct(product);
        productReview.setUser(author);
        productReview.setCreatedAt(LocalDateTime.now());
        ProductReview saved = productReviewRepository.save(productReview);
        product.getReviews().add(saved);

        recalculateRatingStats(product);
        productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(product.getId());
        }

        ProductReviewDto dto = new ProductReviewDto();
        dto.setId(saved.getId());
        dto.setComment(saved.getComment());
        dto.setRating(saved.getRating());
        if (author != null) {
            dto.setUserId(author.getId());
            dto.setAuthorName(author.getFullName());
        }
        return dto;
    }

    @Transactional
    public void deleteReview(Long reviewId, Long userId, boolean isAdmin) {
        ProductReview review = productReviewRepository.findById(reviewId)
                .orElseThrow(() -> new RuntimeException("Review not found"));

        if (!isAdmin) {
            if (review.getUser() == null || !review.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("You can only delete your own reviews.");
            }
        }

        Product product = review.getProduct();
        product.getReviews().remove(review);
        productReviewRepository.delete(review);
        recalculateRatingStats(product);
        productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(product.getId());
        }
    }

    private void recalculateRatingStats(Product product) {
        List<ProductReview> reviews = product.getReviews();
        int count = reviews != null ? reviews.size() : 0;
        product.setNumOfReviews(count);
        if (count == 0) {
            product.setRating(0.0);
        } else {
            double avg = reviews.stream()
                    .filter(r -> r.getRating() != null)
                    .mapToDouble(ProductReview::getRating)
                    .average()
                    .orElse(0.0);
            product.setRating(Math.round(avg * 10.0) / 10.0);
        }
    }

    @Transactional
    public ProductDto createProduct(Product product, CustomUserPrincipal principal) {
        if (principal != null && !"ADMIN".equalsIgnoreCase(principal.getRole())) {
            SellerProfile profile = resolveSellerProfile(principal);
            product.setSellerProfile(profile);
            product.setSeller(profile.getBusinessName());
        }
        product.setRating(0.0);
        product.setNumOfReviews(0);
        if (product.getStock() != null && product.getStock() == 0) {
            product.setStatus("OUT_OF_STOCK");
        } else {
            product.setStatus("ACTIVE");
        }
        product.setCreatedAt(LocalDateTime.now());
        product.setUpdatedAt(LocalDateTime.now());
        if (product.getImages() != null) {
            product.getImages().forEach(img -> img.setProduct(product));
        }
        Product saved = productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(saved.getId());
        }
        if (productEmbeddingService != null) {
            productEmbeddingService.scheduleProductReindex(saved.getId());
        }
        return convertToDto(saved);
    }

    @Transactional
    public ProductDto updateProduct(Long id, Product productDetails, CustomUserPrincipal principal) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found"));
        enforceOwnership(product, principal);

        if (productDetails.getName() != null && !productDetails.getName().isBlank()) {
            product.setName(productDetails.getName().trim());
        }
        if (productDetails.getPrice() != null) {
            if (productDetails.getPrice() < 0) throw new IllegalArgumentException("Price must be >= 0");
            product.setPrice(productDetails.getPrice());
        }
        if (productDetails.getCostPrice() != null) {
            if (productDetails.getCostPrice() < 0) throw new IllegalArgumentException("Cost price must be >= 0");
            product.setCostPrice(productDetails.getCostPrice());
        }
        if (productDetails.getCategory() != null && !productDetails.getCategory().isBlank()) {
            product.setCategory(productDetails.getCategory().trim());
        }
        if (productDetails.getSubcategory() != null) {
            product.setSubcategory(productDetails.getSubcategory().trim());
        }
        if (productDetails.getBrand() != null) {
            product.setBrand(productDetails.getBrand().trim());
        }
        if (productDetails.getSpecifications() != null) {
            product.setSpecifications(productDetails.getSpecifications().trim());
        }
        if (productDetails.getDescription() != null && !productDetails.getDescription().isBlank()) {
            product.setDescription(productDetails.getDescription().trim());
        }
        if (productDetails.getSeller() != null && "ADMIN".equalsIgnoreCase(principal != null ? principal.getRole() : "")) {
            product.setSeller(productDetails.getSeller().trim());
        }
        if (productDetails.getStock() != null) {
            if (productDetails.getStock() < 0) throw new IllegalArgumentException("Stock must be >= 0");
            product.setStock(productDetails.getStock());
            if (productDetails.getStock() == 0) {
                product.setStatus("OUT_OF_STOCK");
            } else if ("OUT_OF_STOCK".equals(product.getStatus())) {
                product.setStatus("ACTIVE");
            }
        }
        if (productDetails.getStatus() != null && !productDetails.getStatus().isBlank()) {
            product.setStatus(productDetails.getStatus().trim().toUpperCase());
        }
        if (productDetails.getImages() != null && !productDetails.getImages().isEmpty()) {
            product.getImages().clear();
            productDetails.getImages().forEach(img -> {
                img.setProduct(product);
                product.getImages().add(img);
            });
        }
        product.setUpdatedAt(LocalDateTime.now());
        Product updated = productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(updated.getId());
        }
        if (productEmbeddingService != null) {
            productEmbeddingService.scheduleProductReindex(updated.getId());
        }
        return convertToDto(updated);
    }

    @Transactional
    public void deleteProduct(Long id, CustomUserPrincipal principal) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found"));
        enforceOwnership(product, principal);
        productRepository.delete(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(id);
        }
    }

    private void enforceOwnership(Product product, CustomUserPrincipal principal) {
        if (principal == null) {
            throw new AccessDeniedException("Authentication is required.");
        }
        if ("ADMIN".equalsIgnoreCase(principal.getRole())) {
            return;
        }
        SellerProfile seller = resolveSellerProfile(principal);
        if (product.getSellerProfile() == null || !product.getSellerProfile().getId().equals(seller.getId())) {
            throw new RuntimeException("Forbidden: Product does not belong to this seller");
        }
    }

    private SellerProfile resolveSellerProfile(CustomUserPrincipal principal) {
        return sellerProfileRepository.findByUserId(principal.getId())
                .orElseThrow(() -> new AccessDeniedException("Seller profile is required for this operation."));
    }

    public List<ProductDto> convertToDtos(List<Product> products) {
        if (products == null || products.isEmpty()) {
            return Collections.emptyList();
        }
        List<Long> ids = products.stream().map(Product::getId).filter(Objects::nonNull).toList();
        Map<Long, ProductDiscount> discountMap = discountService.getActiveDiscountsByProductIds(ids);
        return products.stream()
                .map(p -> convertToDto(p, discountMap.get(p.getId())))
                .collect(Collectors.toList());
    }

    public ProductDto convertToDto(Product product) {
        ProductDiscount active = product.getId() != null ? discountService.getActiveDiscountForProduct(product.getId()) : null;
        return convertToDto(product, active);
    }

    public ProductDto convertToDto(Product product, ProductDiscount activeDiscount) {
        ProductDto dto = new ProductDto();
        dto.setId(product.getId());
        dto.setName(product.getName());

        DiscountService.EffectivePricing ep = discountService.computeEffectivePricing(product, activeDiscount);
        dto.setPrice(ep.effectivePrice());
        dto.setOriginalPrice(ep.originalPrice());
        dto.setDiscountAmount(ep.discountAmount());
        dto.setDiscountPercent(ep.discountPercent());
        if (ep.activeDiscount() != null) {
            dto.setActiveDiscountId(ep.activeDiscount().getId());
            dto.setActiveDiscountName(ep.activeDiscount().getName());
            dto.setActiveDiscountType(ep.activeDiscount().getDiscountType());
        }

        dto.setDescription(product.getDescription());
        dto.setSpecifications(product.getSpecifications());
        dto.setRating(product.getRating());
        dto.setCategory(product.getCategory());
        dto.setSubcategory(product.getSubcategory());
        dto.setBrand(product.getBrand());
        dto.setSeller(product.getSeller());
        dto.setSellerId(product.getSellerId());
        dto.setStatus(product.getStatus());
        dto.setStock(product.getStock());
        dto.setNumOfReviews(product.getNumOfReviews());

        List<ProductReviewDto> productReviewDto = product.getReviews()
                .stream()
                .map(review -> {
                    ProductReviewDto reviewDto = new ProductReviewDto();
                    reviewDto.setId(review.getId());
                    reviewDto.setComment(review.getComment());
                    reviewDto.setRating(review.getRating());
                    if (review.getUser() != null) {
                        reviewDto.setUserId(review.getUser().getId());
                        reviewDto.setAuthorName(review.getUser().getFullName());
                    }
                    return reviewDto;
                })
                .collect(Collectors.toList());

        dto.setReviews(productReviewDto);

        List<ProductImageDto> productImageDto = product.getImages().stream().map(image -> {
            String url = image.getUrl() != null ? image.getUrl() : image.getPublicId();
            return new ProductImageDto(url);
        }).collect(Collectors.toList());

        dto.setImages(productImageDto);
        return dto;
    }
}
