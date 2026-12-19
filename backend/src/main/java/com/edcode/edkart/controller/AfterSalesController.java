package com.edcode.edkart.controller;

import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.dto.AfterSalesRequestDto;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.AfterSalesService;
import com.edcode.edkart.services.RealtimeSyncService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/after-sales")
@PreAuthorize("isAuthenticated()")
public class AfterSalesController {

    @Autowired
    private AfterSalesService afterSalesService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @PostMapping("/cases")
    public ResponseEntity<List<AfterSalesCaseDto>> requestCase(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody AfterSalesRequestDto request) {
        var cases = afterSalesService.requestCase(principal.getId(), request);
        if (realtimeSyncService != null) {
            realtimeSyncService.publishToUser(principal.getId(), "ORDERS", "AFTER_SALES_REQUESTED");
        }
        return ResponseEntity.ok(cases);
    }

    @GetMapping("/cases/my")
    public ResponseEntity<List<AfterSalesCaseDto>> getMyCases(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(afterSalesService.getCustomerCases(principal.getId()));
    }

    @PostMapping("/cases/{caseId}/acknowledge-refund")
    public ResponseEntity<AfterSalesCaseDto> acknowledgeRefund(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long caseId) {
        return ResponseEntity.ok(afterSalesService.acknowledgeRefund(principal.getId(), caseId));
    }
}
