package com.edcode.edkart.services;

import com.edcode.edkart.entity.Coupon;
import com.edcode.edkart.repository.CouponRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

/**
 * Single authoritative server-side pricing, tax, shipping, and coupon calculation.
 * Never trusts client-submitted prices, tax, shipping, or discount values.
 */
@Service
public class OrderPricingService {

    public static final double TAX_RATE = 0.05;
    public static final double FREE_SHIPPING_THRESHOLD = 1000.0;
    public static final double STANDARD_SHIPPING_FEE = 99.0;

    private static final Map<String, Double> FALLBACK_COUPON_DISCOUNT_PERCENTS = Map.of(
            "EDKART10", 0.10,
            "SUPER20", 0.20
    );

    @Autowired(required = false)
    private CouponRepository couponRepository;

    public record PricingBreakdown(
            double subtotal,
            double tax,
            double shippingFee,
            double discount,
            String normalizedCouponCode,
            double totalAmount
    ) {}

    public PricingBreakdown calculate(double subtotal, String couponCode) {
        double roundedSubtotal = round2(Math.max(0.0, subtotal));
        double tax = round2(roundedSubtotal * TAX_RATE);
        double shippingFee = (roundedSubtotal > FREE_SHIPPING_THRESHOLD || roundedSubtotal == 0.0)
                ? 0.0
                : STANDARD_SHIPPING_FEE;

        String normalizedCoupon = null;
        double discount = 0.0;
        if (couponCode != null && !couponCode.isBlank()) {
            normalizedCoupon = couponCode.trim().toUpperCase();
            discount = resolveCouponDiscount(normalizedCoupon, roundedSubtotal);
        }

        double totalAmount = round2(Math.max(0.0, roundedSubtotal + tax + shippingFee - discount));
        return new PricingBreakdown(roundedSubtotal, tax, shippingFee, discount, normalizedCoupon, totalAmount);
    }

    private double resolveCouponDiscount(String normalizedCoupon, double roundedSubtotal) {
        if (couponRepository != null) {
            Optional<Coupon> opt = couponRepository.findByCodeIgnoreCase(normalizedCoupon);
            if (opt.isPresent()) {
                Coupon coupon = opt.get();
                if (!coupon.isCurrentlyValid(LocalDateTime.now(), roundedSubtotal)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Coupon " + normalizedCoupon + " is inactive, expired, or does not meet minimum order requirements.");
                }
                return CouponService.calculateCouponDiscount(coupon, roundedSubtotal);
            }
        }

        Double pct = FALLBACK_COUPON_DISCOUNT_PERCENTS.get(normalizedCoupon);
        if (pct == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid coupon code: " + normalizedCoupon);
        }
        return round2(roundedSubtotal * pct);
    }

    public static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
