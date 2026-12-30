package com.edcode.edkart.controller;

import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.AccountReportService;
import com.edcode.edkart.services.AdminModerationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminModerationController {

    @Autowired
    private AdminModerationService adminModerationService;

    @Autowired
    private AccountReportService accountReportService;

    @GetMapping("/users")
    public ResponseEntity<List<Map<String, Object>>> listUsers(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(adminModerationService.listAllUsers(q, status));
    }

    @GetMapping("/customers")
    public ResponseEntity<Map<String, Object>> listCustomers(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminModerationService.listCustomersPaged(
                q, status, fromDate, toDate, sortBy, sortDir, page, size));
    }

    @GetMapping({"/users/{userId}", "/customers/{userId}"})
    public ResponseEntity<Map<String, Object>> getUserDetails(@PathVariable Long userId) {
        return ResponseEntity.ok(adminModerationService.getUserDetails(userId));
    }

    @PutMapping("/customers/{userId}")
    public ResponseEntity<Map<String, Object>> updateCustomerProfile(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminModerationService.updateCustomerProfile(
                principal.getUser(), userId, body));
    }

    @PutMapping({"/users/{userId}/status", "/customers/{userId}/status"})
    public ResponseEntity<Map<String, Object>> updateUserStatus(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long userId,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(adminModerationService.updateUserStatus(
                principal.getUser(), userId, body.get("status"), body.get("reason")
        ));
    }

    @GetMapping("/sellers")
    public ResponseEntity<List<Map<String, Object>>> listSellers(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(adminModerationService.listAllSellers(q, status));
    }

    @GetMapping("/sellers/directory")
    public ResponseEntity<Map<String, Object>> listSellersDirectory(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String verificationStatus,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminModerationService.listSellersPaged(
                q, status, verificationStatus, fromDate, toDate, sortBy, sortDir, page, size));
    }

    @GetMapping("/sellers/{sellerId}")
    public ResponseEntity<Map<String, Object>> getSellerDetails(@PathVariable Long sellerId) {
        return ResponseEntity.ok(adminModerationService.getSellerDetails(sellerId));
    }

    @PutMapping("/sellers/{sellerId}")
    public ResponseEntity<Map<String, Object>> updateSellerProfile(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long sellerId,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminModerationService.updateSellerProfile(
                principal.getUser(), sellerId, body));
    }

    @PutMapping("/sellers/{sellerId}/verification")
    public ResponseEntity<Map<String, Object>> updateSellerVerification(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long sellerId,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(adminModerationService.updateSellerVerification(
                principal.getUser(), sellerId, body.get("verificationStatus"), body.get("kycNotes")));
    }

    @PutMapping("/sellers/{sellerId}/status")
    public ResponseEntity<Map<String, Object>> updateSellerStatus(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long sellerId,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(adminModerationService.updateSellerStatus(
                principal.getUser(), sellerId, body.get("status"), body.get("reason")
        ));
    }

    @GetMapping("/reports")
    public ResponseEntity<List<Map<String, Object>>> listReports(
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(accountReportService.getAllReports(status));
    }

    @PutMapping("/reports/{reportId}/resolve")
    public ResponseEntity<Map<String, Object>> resolveReport(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long reportId,
            @RequestBody Map<String, Object> body) {
        Integer durationDays = body.get("durationDays") instanceof Number n ? n.intValue() : null;
        return ResponseEntity.ok(accountReportService.resolveReport(
                principal.getUser(),
                reportId,
                body.get("status") != null ? String.valueOf(body.get("status")) : "RESOLVED",
                body.get("accountAction") != null ? String.valueOf(body.get("accountAction")) : "NONE",
                body.get("adminNote") != null ? String.valueOf(body.get("adminNote")) : null,
                durationDays
        ));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<Map<String, Object>>> getAuditLogs() {
        return ResponseEntity.ok(adminModerationService.getRecentAuditLogs());
    }
}
