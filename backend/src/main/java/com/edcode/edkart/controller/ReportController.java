package com.edcode.edkart.controller;

import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.AccountReportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
@PreAuthorize("isAuthenticated()")
public class ReportController {

    @Autowired
    private AccountReportService accountReportService;

    @PostMapping("/product")
    public ResponseEntity<Map<String, Object>> reportProduct(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        Long productId = body.get("productId") instanceof Number n ? n.longValue() : null;
        if (productId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "productId is required."));
        }
        Map<String, Object> created = accountReportService.reportProduct(
                principal.getUser(),
                productId,
                str(body.get("reasonCode")),
                str(body.get("severity")),
                str(body.get("description")),
                str(body.get("evidenceUrl"))
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/seller")
    public ResponseEntity<Map<String, Object>> reportSeller(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        Long sellerId = body.get("sellerId") instanceof Number n ? n.longValue() : null;
        if (sellerId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "sellerId is required."));
        }
        Map<String, Object> created = accountReportService.reportSeller(
                principal.getUser(),
                sellerId,
                str(body.get("reasonCode")),
                str(body.get("severity")),
                str(body.get("description")),
                str(body.get("evidenceUrl"))
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/user")
    @PreAuthorize("hasAnyRole('SELLER', 'ADMIN')")
    public ResponseEntity<Map<String, Object>> reportUser(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        Long targetUserId = body.get("userId") instanceof Number n ? n.longValue() : null;
        if (targetUserId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "userId is required."));
        }
        Map<String, Object> created = accountReportService.reportUser(
                principal.getUser(),
                targetUserId,
                str(body.get("reasonCode")),
                str(body.get("severity")),
                str(body.get("description")),
                str(body.get("evidenceUrl"))
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/my")
    public ResponseEntity<List<Map<String, Object>>> getMyReports(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(accountReportService.getReportsByReporter(principal.getId()));
    }

    @GetMapping("/my-status")
    public ResponseEntity<Map<String, Object>> getMyModerationStatus(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(accountReportService.getConfidentialModerationStatus(principal.getUser()));
    }

    private String str(Object v) {
        return v == null ? null : String.valueOf(v);
    }
}
