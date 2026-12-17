package com.edcode.edkart.spec;

import com.edcode.edkart.entity.Product;
import org.springframework.data.jpa.domain.Specification;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class ProductSpecification {

    private static final List<List<String>> CATEGORY_GROUPS = List.of(
            List.of("smartphones", "smartphone", "mobile", "mobiles", "phone", "phones"),
            List.of("laptops", "laptop", "notebook", "notebooks", "computers", "computer"),
            List.of("headphones", "headphone", "audio", "earbuds", "speakers", "speaker"),
            List.of("smartwatches", "smartwatch", "wearables", "wearable", "watch", "watches"),
            List.of("cameras", "camera", "dslr", "mirrorless"),
            List.of("gaming accessories", "gaming", "console", "consoles", "playstation", "ps5", "xbox"),
            List.of("computer accessories", "accessories", "accessory", "mouse", "mice", "keyboard", "keyboards", "charger"),
            List.of("electronics", "tv", "tvs", "television", "televisions", "smart home"),
            List.of("home appliances", "appliances", "appliance"),
            List.of("fashion", "apparel", "clothing", "clothes"),
            List.of("footwear", "shoes", "shoe", "sneakers", "boots"),
            List.of("books", "book", "literature"),
            List.of("home & kitchen", "home and kitchen", "kitchen", "home")
    );

    private static final Map<String, List<String>> SYNONYM_TO_GROUP = buildSynonymMap();

    private static Map<String, List<String>> buildSynonymMap() {
        Map<String, List<String>> map = new HashMap<>();
        for (List<String> group : CATEGORY_GROUPS) {
            for (String term : group) {
                map.put(term, group);
            }
        }
        return Map.copyOf(map);
    }

    public static Specification<Product> hasCategory(String category) {
        return (root, query, cb) -> {
            if (category == null || category.isBlank() || "all".equalsIgnoreCase(category.trim())) {
                return null;
            }
            String normalized = category.trim().toLowerCase();
            List<String> accepted = SYNONYM_TO_GROUP.getOrDefault(normalized, List.of(normalized));
            return cb.lower(cb.trim(root.get("category"))).in(accepted);
        };
    }

    public static Specification<Product> hasSubcategory(String subcategory) {
        return (root, query, cb) -> {
            if (subcategory == null || subcategory.isBlank() || "all".equalsIgnoreCase(subcategory.trim())) {
                return null;
            }
            return cb.equal(cb.lower(cb.trim(root.get("subcategory"))), subcategory.trim().toLowerCase());
        };
    }

    public static Specification<Product> hasBrand(String brand) {
        return (root, query, cb) -> {
            if (brand == null || brand.isBlank() || "all".equalsIgnoreCase(brand.trim())) {
                return null;
            }
            return cb.equal(cb.lower(cb.trim(root.get("brand"))), brand.trim().toLowerCase());
        };
    }

    public static Specification<Product> hasSeller(String seller) {
        return (root, query, cb) -> {
            if (seller == null || seller.isBlank() || "all".equalsIgnoreCase(seller.trim())) {
                return null;
            }
            String search = "%" + seller.trim().toLowerCase() + "%";
            return cb.like(cb.lower(root.get("seller")), search);
        };
    }

    public static Specification<Product> hasSellerId(Long sellerId) {
        return (root, query, cb) -> {
            if (sellerId == null) {
                return null;
            }
            return cb.equal(root.get("sellerProfile").get("id"), sellerId);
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
                    cb.like(cb.lower(cb.coalesce(root.get("subcategory"), "")), search),
                    cb.like(cb.lower(cb.coalesce(root.get("brand"), "")), search),
                    cb.like(cb.lower(cb.coalesce(root.get("specifications"), "")), search),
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
