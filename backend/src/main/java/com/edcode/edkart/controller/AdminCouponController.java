package com.edcode.edkart.controller;

import com.edcode.edkart.dto.CouponDto;
import com.edcode.edkart.services.CouponService;
import com.edcode.edkart.services.RealtimeSyncService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/coupons")
@PreAuthorize("hasRole('ADMIN')")
public class AdminCouponController {

    @Autowired
    private CouponService couponService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @GetMapping
    public ResponseEntity<List<CouponDto>> listCoupons() {
        return ResponseEntity.ok(couponService.getAllCoupons());
    }

    @PostMapping
    public ResponseEntity<CouponDto> createCoupon(@Valid @RequestBody CouponDto dto) {
        CouponDto created = couponService.createCoupon(dto);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("COUPONS", "CREATED");
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<CouponDto> updateCoupon(@PathVariable Long id, @Valid @RequestBody CouponDto dto) {
        CouponDto updated = couponService.updateCoupon(id, dto);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("COUPONS", "UPDATED");
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCoupon(@PathVariable Long id) {
        couponService.deleteCoupon(id);
        if (realtimeSyncService != null) realtimeSyncService.publishBroadcast("COUPONS", "DELETED");
        return ResponseEntity.noContent().build();
    }
}
