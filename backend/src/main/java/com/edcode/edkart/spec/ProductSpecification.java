package com.edcode.edkart.spec;

import com.edcode.edkart.entity.Product;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Map;

public class ProductSpecification {

    private static final Map<String, List<String>> CATEGORY_SYNONYMS = Map.of(
            "smartphones", List.of("smartphones", "smartphone", "mobile", "mobiles", "phone", "phones"),
            "laptops", List.of("laptops", "laptop", "notebook", "notebooks", "computers", "computer"),
            "audio", List.of("audio", "headphones", "headphone", "earbuds", "speakers", "speaker"),
            "wearables", List.of("wearables", "wearable", "smartwatch", "smartwatches", "watch", "watches"),
            "accessories", List.of("accessories", "accessory", "mouse", "mice", "keyboard", "keyboards", "charger"),
            "gaming", List.of("gaming", "console", "consoles", "playstation", "ps5", "xbox"),
            "electronics", List.of("electronics", "tv", "tvs", "television", "televisions", "smart home")
    );

    public static Specification<Product> hasCategory(String category) {
        return (root, query, cb) -> {
            if (category == null || category.isBlank() || "all".equalsIgnoreCase(category.trim())) {
                return null;
            }
            String normalized = category.trim().toLowerCase();
            List<String> accepted = CATEGORY_SYNONYMS.getOrDefault(normalized, List.of(normalized));
            return cb.lower(cb.trim(root.get("category"))).in(accepted);
        };
    }

    public static Specification<Product> hasPrice(Double min, Double max) {
        return (root, query, cb) -> {
            if (max == null && min == null) return null;
            if (max == null) return cb.greaterThanOrEqualTo(root.get("price"), min);
            if (min == null) return cb.lessThanOrEqualTo(root.get("price"), max);
            return cb.between(root.get("price"), min, max);
        };
    }

    public static Specification<Product> hasKeyword(String keyword) {
        return (root, query, cb) -> {
            if (keyword == null || keyword.isBlank()) {
                return null;
            }
            String search = "%" + keyword.trim().toLowerCase() + "%";
            return cb.or(
                    cb.like(cb.lower(root.get("name")), search),
                    cb.like(cb.lower(root.get("description")), search),
                    cb.like(cb.lower(root.get("category")), search),
                    cb.like(cb.lower(root.get("seller")), search)
            );
        };
    }

    public static Specification<Product> hasRatings(Double ratings) {
        return (root, query, cb) -> {
            if (ratings == null || ratings <= 0) {
                return null;
            }
            return cb.greaterThanOrEqualTo(root.get("rating"), ratings);
        };
    }

    public static Specification<Product> isInStock(Boolean inStock) {
        return (root, query, cb) -> {
            if (!Boolean.TRUE.equals(inStock)) {
                return null;
            }
            return cb.greaterThan(root.get("stock"), 0);
        };
    }
}
