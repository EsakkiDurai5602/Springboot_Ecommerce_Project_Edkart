package com.edcode.edkart.services;

import com.edcode.edkart.dto.CouponDto;
import com.edcode.edkart.entity.Coupon;
import com.edcode.edkart.repository.CouponRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class CouponService {

    @Autowired
    private CouponRepository couponRepository;

    @PostConstruct
    @Transactional
    public void ensureDefaultCoupons() {
        LocalDateTime now = LocalDateTime.now();
        if (!couponRepository.existsByCodeIgnoreCase("EDKART10")) {
            Coupon c1 = new Coupon();
            c1.setCode("EDKART10");
            c1.setDescription("10% Instant Discount on Tech & Lifestyle");
            c1.setDiscountType("PERCENTAGE");
            c1.setDiscountValue(10.0);
            c1.setMinOrderAmount(0.0);
            c1.setStartDate(now.minusDays(1));
            c1.setEndDate(now.plusYears(5));
            c1.setActive(true);
            c1.setCreatedAt(now);
            c1.setUpdatedAt(now);
            couponRepository.save(c1);
        }
        if (!couponRepository.existsByCodeIgnoreCase("SUPER20")) {
            Coupon c2 = new Coupon();
            c2.setCode("SUPER20");
            c2.setDescription("20% Mega Festive Discount");
            c2.setDiscountType("PERCENTAGE");
            c2.setDiscountValue(20.0);
            c2.setMinOrderAmount(0.0);
            c2.setStartDate(now.minusDays(1));
            c2.setEndDate(now.plusYears(5));
            c2.setActive(true);
            c2.setCreatedAt(now);
            c2.setUpdatedAt(now);
            couponRepository.save(c2);
        }
    }

    @Transactional(readOnly = true)
    public List<CouponDto> getAllCoupons() {
        return couponRepository.findAll().stream().map(this::toDto).toList();
    }

    @Transactional
    public CouponDto createCoupon(CouponDto dto) {
        String code = normalizeCode(dto.getCode());
        if (couponRepository.existsByCodeIgnoreCase(code)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon code already exists: " + code);
        }
        validateCouponInput(dto);
        LocalDateTime now = LocalDateTime.now();
        Coupon coupon = new Coupon();
        applyDto(coupon, dto, code, now);
        coupon.setCreatedAt(now);
        return toDto(couponRepository.save(coupon));
    }

    @Transactional
    public CouponDto updateCoupon(Long id, CouponDto dto) {
        Coupon coupon = couponRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Coupon not found"));
        String code = normalizeCode(dto.getCode());
        couponRepository.findByCodeIgnoreCase(code).ifPresent(existing -> {
            if (!existing.getId().equals(id)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon code already exists: " + code);
            }
        });
        validateCouponInput(dto);
        applyDto(coupon, dto, code, LocalDateTime.now());
        return toDto(couponRepository.save(coupon));
    }

    @Transactional
    public void deleteCoupon(Long id) {
        if (!couponRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Coupon not found");
        }
        couponRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> validateCouponForPreview(String code, double subtotal) {
        String normalized = normalizeCode(code);
        Coupon coupon = couponRepository.findByCodeIgnoreCase(normalized)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid coupon code: " + normalized));

        LocalDateTime now = LocalDateTime.now();
        if (!Boolean.TRUE.equals(coupon.getActive())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon " + normalized + " is currently inactive.");
        }
        if ((coupon.getStartDate() != null && now.isBefore(coupon.getStartDate()))
                || (coupon.getEndDate() != null && now.isAfter(coupon.getEndDate()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon " + normalized + " is expired or not yet active.");
        }
        if (coupon.getUsageLimit() != null && coupon.getUsageCount() >= coupon.getUsageLimit()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon " + normalized + " usage limit reached.");
        }
        if (subtotal < coupon.getMinOrderAmount()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Minimum order of ₹" + coupon.getMinOrderAmount() + " required for coupon " + normalized);
        }

        double discount = calculateCouponDiscount(coupon, subtotal);
        return Map.of(
                "valid", true,
                "code", coupon.getCode(),
                "discountType", coupon.getDiscountType(),
                "discountValue", coupon.getDiscountValue(),
                "discountAmount", discount,
                "description", coupon.getDescription() != null ? coupon.getDescription() : ""
        );
    }

    public static double calculateCouponDiscount(Coupon coupon, double subtotal) {
        double raw;
        if ("FIXED".equalsIgnoreCase(coupon.getDiscountType())) {
            raw = coupon.getDiscountValue();
        } else {
            raw = subtotal * (coupon.getDiscountValue() / 100.0);
        }
        if (coupon.getMaxDiscountAmount() != null && coupon.getMaxDiscountAmount() > 0) {
            raw = Math.min(raw, coupon.getMaxDiscountAmount());
        }
        raw = Math.min(raw, subtotal);
        return Math.round(Math.max(0.0, raw) * 100.0) / 100.0;
    }

    private void validateCouponInput(CouponDto dto) {
        String type = dto.getDiscountType() != null ? dto.getDiscountType().trim().toUpperCase(Locale.ROOT) : "";
        if (!"PERCENTAGE".equals(type) && !"FIXED".equals(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon discountType must be PERCENTAGE or FIXED.");
        }
        if (dto.getDiscountValue() == null || dto.getDiscountValue() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon discountValue must be greater than zero.");
        }
        if ("PERCENTAGE".equals(type) && dto.getDiscountValue() > 90.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Percentage coupon cannot exceed 90%.");
        }
        if (dto.getStartDate() != null && dto.getEndDate() != null && !dto.getEndDate().isAfter(dto.getStartDate())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon endDate must be after startDate.");
        }
    }

    private void applyDto(Coupon coupon, CouponDto dto, String code, LocalDateTime now) {
        coupon.setCode(code);
        coupon.setDescription(dto.getDescription());
        coupon.setDiscountType(dto.getDiscountType().trim().toUpperCase(Locale.ROOT));
        coupon.setDiscountValue(Math.round(dto.getDiscountValue() * 100.0) / 100.0);
        coupon.setMinOrderAmount(dto.getMinOrderAmount() != null ? Math.max(0.0, dto.getMinOrderAmount()) : 0.0);
        coupon.setMaxDiscountAmount(dto.getMaxDiscountAmount());
        coupon.setStartDate(dto.getStartDate() != null ? dto.getStartDate() : now.minusDays(1));
        coupon.setEndDate(dto.getEndDate() != null ? dto.getEndDate() : now.plusYears(1));
        coupon.setActive(dto.getActive() == null || dto.getActive());
        coupon.setUsageLimit(dto.getUsageLimit());
        coupon.setUpdatedAt(now);
    }

    private String normalizeCode(String code) {
        if (code == null || code.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coupon code is required.");
        }
        return code.trim().toUpperCase(Locale.ROOT);
    }

    private CouponDto toDto(Coupon c) {
        CouponDto dto = new CouponDto();
        dto.setId(c.getId());
        dto.setCode(c.getCode());
        dto.setDescription(c.getDescription());
        dto.setDiscountType(c.getDiscountType());
        dto.setDiscountValue(c.getDiscountValue());
        dto.setMinOrderAmount(c.getMinOrderAmount());
        dto.setMaxDiscountAmount(c.getMaxDiscountAmount());
        dto.setStartDate(c.getStartDate());
        dto.setEndDate(c.getEndDate());
        dto.setActive(c.getActive());
        dto.setUsageLimit(c.getUsageLimit());
        dto.setUsageCount(c.getUsageCount());
        return dto;
    }
}
