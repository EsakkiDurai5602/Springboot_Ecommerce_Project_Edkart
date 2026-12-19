package com.edcode.edkart.controller;

import com.edcode.edkart.dto.DeliveryAddressDto;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.AddressService;
import com.edcode.edkart.services.RealtimeSyncService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/addresses")
public class AddressController {

    @Autowired
    private AddressService addressService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @GetMapping
    public ResponseEntity<List<DeliveryAddressDto>> getMyAddresses(@AuthenticationPrincipal CustomUserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(addressService.getUserAddresses(principal.getId()));
    }

    @PostMapping
    public ResponseEntity<DeliveryAddressDto> addAddress(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody DeliveryAddressDto dto) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        var saved = addressService.addAddress(principal.getId(), dto);
        if (realtimeSyncService != null) realtimeSyncService.publishToUser(principal.getId(), "ADDRESSES", "ADDED");
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/{id}")
    public ResponseEntity<DeliveryAddressDto> updateAddress(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody DeliveryAddressDto dto) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        var updated = addressService.updateAddress(principal.getId(), id, dto);
        if (realtimeSyncService != null) realtimeSyncService.publishToUser(principal.getId(), "ADDRESSES", "UPDATED");
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteAddress(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        addressService.deleteAddress(principal.getId(), id);
        if (realtimeSyncService != null) realtimeSyncService.publishToUser(principal.getId(), "ADDRESSES", "DELETED");
        return ResponseEntity.ok(Map.of("success", true, "message", "Delivery address removed"));
    }

    @PatchMapping("/{id}/default")
    public ResponseEntity<DeliveryAddressDto> setDefault(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        var updated = addressService.setDefaultAddress(principal.getId(), id);
        if (realtimeSyncService != null) realtimeSyncService.publishToUser(principal.getId(), "ADDRESSES", "DEFAULT_CHANGED");
        return ResponseEntity.ok(updated);
    }
}
