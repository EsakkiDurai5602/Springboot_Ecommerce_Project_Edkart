package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerPublicProfileDto;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.services.SellerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/sellers")
public class PublicSellerController {

    @Autowired
    private SellerService sellerService;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @GetMapping("/by-name")
    public ResponseEntity<Map<String, Object>> getPublicSellerByName(@RequestParam String name) {
        String target = name == null ? "" : name.trim().toLowerCase();
        SellerProfile sp = sellerProfileRepository.findAll().stream()
                .filter(s -> s.getBusinessName() != null && s.getBusinessName().trim().toLowerCase().equals(target))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Seller not found: " + name));
        return getPublicSellerStore(sp.getId());
    }

    @GetMapping("/{sellerId}/public")
    public ResponseEntity<Map<String, Object>> getPublicSellerStore(@PathVariable Long sellerId) {
        SellerPublicProfileDto sp = sellerService.getPublicProfileById(sellerId);
        List<ProductDto> products = sellerService.getSellerProducts(sellerId).stream()
                .filter(p -> !"INACTIVE".equalsIgnoreCase(p.getStatus()))
                .toList();

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", sp.getId());
        profile.put("businessName", sp.getBusinessName());
        profile.put("businessDescription", sp.getBusinessDescription());
        profile.put("verificationStatus", sp.getVerificationStatus());
        profile.put("moderationStatus", sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus());
        profile.put("createdAt", sp.getCreatedAt());
        profile.put("productsCount", products.size());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("seller", profile);
        result.put("products", products);
        return ResponseEntity.ok(result);
    }
}
