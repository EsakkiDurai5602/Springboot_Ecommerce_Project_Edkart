package com.edcode.edkart.controller;

import com.edcode.edkart.services.CouponService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/coupons")
public class CouponController {

    @Autowired
    private CouponService couponService;

    @PostMapping("/validate")
    public ResponseEntity<Map<String, Object>> validateCoupon(@RequestBody Map<String, Object> body) {
        String code = body.get("code") != null ? body.get("code").toString() : "";
        double subtotal = 0.0;
        if (body.get("subtotal") instanceof Number num) {
            subtotal = num.doubleValue();
        }
        return ResponseEntity.ok(couponService.validateCouponForPreview(code, subtotal));
    }
}
