package com.edcode.edkart.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collection;
import java.util.HexFormat;
import java.util.Locale;

/**
 * Centralized cache constants, privacy-safe key hashing, and fail-open after-commit
 * eviction hooks shared across product, seller, discount, order, after-sales, and
 * moderation services.
 */
@Service
public class CatalogCacheService {

    private static final Logger logger = LoggerFactory.getLogger(CatalogCacheService.class);

    public static final String KEY_PREFIX = "edkart:v1:";
    public static final String CACHE_PRODUCT_BY_ID = "productById";
    public static final String CACHE_CATALOG_FACETS = "catalogFacets";
    public static final String CACHE_DISCOUNTED_PRODUCTS = "discountedProducts";
    public static final String CACHE_PRODUCT_LIST = "productList";
    public static final String CACHE_CATALOG_SEARCH = "catalogSearch";
    public static final String CACHE_PUBLIC_SELLER_PROFILE = "publicSellerProfile";
    public static final String WS_SYNC_CHANNEL = "edkart:v1:ws:sync";

    @Autowired(required = false)
    private CacheManager cacheManager;

    public static String buildSearchKey(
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
        String raw = String.join("|",
                norm(category), norm(subcategory), norm(brand), norm(seller),
                sellerId != null ? sellerId.toString() : "",
                minPrice != null ? minPrice.toString() : "",
                maxPrice != null ? maxPrice.toString() : "",
                norm(keyword),
                ratings != null ? ratings.toString() : "",
                Boolean.TRUE.equals(inStock) ? "1" : "0",
                minDiscount != null ? minDiscount.toString() : "",
                Boolean.TRUE.equals(discountedOnly) ? "1" : "0",
                norm(sortBy),
                String.valueOf(Math.max(0, page)),
                String.valueOf(Math.min(Math.max(1, size), 100))
        );
        return sha256Prefix(raw, 24);
    }

    public static String sha256Prefix(String input, int hexLength) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((input == null ? "" : input).getBytes(StandardCharsets.UTF_8));
            String hex = HexFormat.of().formatHex(digest);
            return hex.substring(0, Math.min(hexLength, hex.length()));
        } catch (Exception ex) {
            return Integer.toHexString((input == null ? "" : input).hashCode());
        }
    }

    public void evictProductAndCatalog(Long productId) {
        runAfterCommit(() -> {
            if (productId != null) {
                evictKey(CACHE_PRODUCT_BY_ID, productId);
            }
            clearCache(CACHE_PRODUCT_LIST);
            clearCache(CACHE_CATALOG_SEARCH);
            clearCache(CACHE_CATALOG_FACETS);
            clearCache(CACHE_DISCOUNTED_PRODUCTS);
        });
    }

    public void evictProductsAndPricing(Collection<Long> productIds) {
        runAfterCommit(() -> {
            if (productIds != null) {
                for (Long productId : productIds) {
                    if (productId != null) {
                        evictKey(CACHE_PRODUCT_BY_ID, productId);
                    }
                }
            }
            clearCache(CACHE_PRODUCT_LIST);
            clearCache(CACHE_CATALOG_SEARCH);
            clearCache(CACHE_DISCOUNTED_PRODUCTS);
        });
    }

    public void evictSellerAndCatalog(Long sellerId) {
        runAfterCommit(() -> {
            if (sellerId != null) {
                evictKey(CACHE_PUBLIC_SELLER_PROFILE, sellerId);
            }
            clearCache(CACHE_PRODUCT_BY_ID);
            clearCache(CACHE_PRODUCT_LIST);
            clearCache(CACHE_CATALOG_SEARCH);
            clearCache(CACHE_CATALOG_FACETS);
            clearCache(CACHE_DISCOUNTED_PRODUCTS);
        });
    }

    public void evictSellerProfile(Long sellerId) {
        runAfterCommit(() -> {
            if (sellerId != null) {
                evictKey(CACHE_PUBLIC_SELLER_PROFILE, sellerId);
            }
        });
    }

    public void evictAllCatalogCaches() {
        runAfterCommit(() -> {
            clearCache(CACHE_PRODUCT_BY_ID);
            clearCache(CACHE_PRODUCT_LIST);
            clearCache(CACHE_CATALOG_SEARCH);
            clearCache(CACHE_CATALOG_FACETS);
            clearCache(CACHE_DISCOUNTED_PRODUCTS);
            clearCache(CACHE_PUBLIC_SELLER_PROFILE);
        });
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private void evictKey(String cacheName, Object key) {
        if (cacheManager == null) {
            return;
        }
        try {
            Cache cache = cacheManager.getCache(cacheName);
            if (cache != null) {
                cache.evict(key);
            }
        } catch (RuntimeException ex) {
            logger.warn("Cache EVICT skipped for '{}' ({}).", cacheName, ex.getClass().getSimpleName());
        }
    }

    private void clearCache(String cacheName) {
        if (cacheManager == null) {
            return;
        }
        try {
            Cache cache = cacheManager.getCache(cacheName);
            if (cache != null) {
                cache.clear();
            }
        } catch (RuntimeException ex) {
            logger.warn("Cache CLEAR skipped for '{}' ({}).", cacheName, ex.getClass().getSimpleName());
        }
    }

    private static String norm(String val) {
        return val == null ? "" : val.trim().toLowerCase(Locale.ROOT);
    }
}
