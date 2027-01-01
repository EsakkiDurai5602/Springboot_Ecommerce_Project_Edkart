package com.edcode.edkart.services;

import com.edcode.edkart.entity.AccountReport;
import com.edcode.edkart.entity.AdminAuditLog;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.AccountReportRepository;
import com.edcode.edkart.repository.AdminAuditLogRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AccountReportService {

    public static final Set<String> VALID_REPORT_STATUSES = Set.of(
            "SUBMITTED", "UNDER_REVIEW", "NEED_MORE_INFORMATION",
            "LEGITIMATE", "NOT_LEGITIMATE", "RESOLVED", "REJECTED", "ESCALATED"
    );

    public static final Set<String> VALID_ACCOUNT_ACTIONS = Set.of(
            "NONE", "WARN", "ACTIVE", "SUSPENDED", "BLOCKED", "REMOVED"
    );

    @Autowired
    private AccountReportRepository reportRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    @Transactional
    public Map<String, Object> reportProduct(User reporter, Long productId, String reasonCode, String severity, String description, String evidenceUrl) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

        AccountReport report = new AccountReport();
        report.setReporter(reporter);
        report.setReportedProduct(product);
        if (product.getSellerProfile() != null) {
            report.setReportedSeller(product.getSellerProfile());
            report.setReportedUser(product.getSellerProfile().getUser());
        }
        report.setReporterRole(reporter.getRole() != null ? reporter.getRole().toUpperCase() : "USER");
        report.setTargetType("PRODUCT");
        report.setReasonCode(normalizeReason(reasonCode));
        report.setSeverity(normalizeSeverity(severity));
        report.setDescription(trimMax(description, 1000));
        report.setEvidenceUrl(trimMax(evidenceUrl, 500));
        report.setStatus("SUBMITTED");
        report.setCreatedAt(LocalDateTime.now());
        report.setUpdatedAt(LocalDateTime.now());

        AccountReport saved = reportRepository.save(report);
        publishReportSync("REPORT_SUBMITTED");
        return toDto(saved);
    }

    @Transactional
    public Map<String, Object> reportSeller(User reporter, Long sellerId, String reasonCode, String severity, String description, String evidenceUrl) {
        SellerProfile seller = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));

        AccountReport report = new AccountReport();
        report.setReporter(reporter);
        report.setReportedSeller(seller);
        report.setReportedUser(seller.getUser());
        report.setReporterRole(reporter.getRole() != null ? reporter.getRole().toUpperCase() : "USER");
        report.setTargetType("SELLER");
        report.setReasonCode(normalizeReason(reasonCode));
        report.setSeverity(normalizeSeverity(severity));
        report.setDescription(trimMax(description, 1000));
        report.setEvidenceUrl(trimMax(evidenceUrl, 500));
        report.setStatus("SUBMITTED");
        report.setCreatedAt(LocalDateTime.now());
        report.setUpdatedAt(LocalDateTime.now());

        AccountReport saved = reportRepository.save(report);
        publishReportSync("REPORT_SUBMITTED");
        return toDto(saved);
    }

    @Transactional
    public Map<String, Object> reportUser(User reporter, Long targetUserId, String reasonCode, String severity, String description, String evidenceUrl) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new RuntimeException("User not found with ID: " + targetUserId));

        AccountReport report = new AccountReport();
        report.setReporter(reporter);
        report.setReportedUser(target);
        report.setReporterRole(reporter.getRole() != null ? reporter.getRole().toUpperCase() : "SELLER");
        report.setTargetType("USER");
        report.setReasonCode(normalizeReason(reasonCode));
        report.setSeverity(normalizeSeverity(severity));
        report.setDescription(trimMax(description, 1000));
        report.setEvidenceUrl(trimMax(evidenceUrl, 500));
        report.setStatus("SUBMITTED");
        report.setCreatedAt(LocalDateTime.now());
        report.setUpdatedAt(LocalDateTime.now());

        AccountReport saved = reportRepository.save(report);
        publishReportSync("REPORT_SUBMITTED");
        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getReportsByReporter(Long reporterUserId) {
        return reportRepository.findByReporterIdOrderByCreatedAtDesc(reporterUserId)
                .stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllReports(String status) {
        List<AccountReport> list = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                ? reportRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(Locale.ROOT))
                : reportRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional
    public Map<String, Object> resolveReport(User admin, Long reportId, String newStatus, String accountAction, String adminNote) {
        return resolveReport(admin, reportId, newStatus, accountAction, adminNote, null);
    }

    @Transactional
    public Map<String, Object> resolveReport(User admin, Long reportId, String newStatus, String accountAction, String adminNote, Integer durationDays) {
        AccountReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new RuntimeException("Report not found with ID: " + reportId));

        String status = newStatus == null ? "" : newStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_REPORT_STATUSES.contains(status)) {
            throw new IllegalArgumentException("Invalid report status: " + newStatus);
        }
        String action = (accountAction == null || accountAction.isBlank())
                ? "NONE"
                : accountAction.trim().toUpperCase(Locale.ROOT);
        if (!VALID_ACCOUNT_ACTIONS.contains(action)) {
            throw new IllegalArgumentException("Invalid account action: " + accountAction);
        }

        String prevStatus = report.getStatus();
        report.setStatus(status);
        report.setAdminNote(trimMax(adminNote, 500));
        report.setResolvedBy(admin);
        report.setResolvedAt(LocalDateTime.now());
        report.setUpdatedAt(LocalDateTime.now());
        reportRepository.save(report);

        auditLogRepository.save(new AdminAuditLog(
                admin, "REPORT", report.getId(), "RESOLVE_REPORT",
                prevStatus, status, trimMax(adminNote, 500)
        ));

        if (!"NONE".equals(action)) {
            LocalDateTime until = ("SUSPENDED".equals(action) && durationDays != null && durationDays > 0)
                    ? LocalDateTime.now().plusDays(Math.min(365, durationDays))
                    : null;

            if ("PRODUCT".equalsIgnoreCase(report.getTargetType()) && report.getReportedProduct() != null) {
                Product prod = report.getReportedProduct();
                String prevProdStatus = prod.getStatus();
                if ("BLOCKED".equals(action) || "REMOVED".equals(action)) {
                    prod.setStatus("INACTIVE");
                    prod.setUpdatedAt(LocalDateTime.now());
                    productRepository.save(prod);
                    if (catalogCacheService != null) {
                        catalogCacheService.evictProductAndCatalog(prod.getId());
                    }
                    auditLogRepository.save(new AdminAuditLog(admin, "PRODUCT", prod.getId(), "REPORT_ACTION_" + action, prevProdStatus, "INACTIVE", trimMax(adminNote, 500)));
                    if (realtimeSyncService != null) {
                        realtimeSyncService.publishBroadcast("PRODUCTS", "PRODUCT_STATUS_INACTIVE");
                    }
                } else if ("SUSPENDED".equals(action) && report.getReportedSeller() != null) {
                    SellerProfile sp = report.getReportedSeller();
                    String prev = sp.getModerationStatus();
                    sp.setModerationStatus("SUSPENDED");
                    sp.setModerationReason(trimMax(adminNote, 400));
                    sp.setSuspendedUntil(until);
                    sp.setVerificationStatus("SUSPENDED");
                    sellerProfileRepository.save(sp);
                    if (catalogCacheService != null) {
                        catalogCacheService.evictSellerAndCatalog(sp.getId());
                    }
                    auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sp.getId(), "REPORT_ACTION_SUSPENDED", prev, "SUSPENDED", trimMax(adminNote, 500)));
                } else if ("WARN".equals(action) && report.getReportedSeller() != null) {
                    SellerProfile sp = report.getReportedSeller();
                    String prev = sp.getModerationStatus();
                    sp.setWarningCount(sp.getWarningCount() + 1);
                    sp.setModerationReason(trimMax(adminNote, 400));
                    sellerProfileRepository.save(sp);
                    auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sp.getId(), "REPORT_ACTION_WARN", prev, prev, trimMax(adminNote, 500)));
                }
            } else if ("SELLER".equalsIgnoreCase(report.getTargetType()) && report.getReportedSeller() != null) {
                SellerProfile sp = report.getReportedSeller();
                String prev = sp.getModerationStatus();
                if ("WARN".equals(action)) {
                    sp.setWarningCount(sp.getWarningCount() + 1);
                    sp.setModerationReason(trimMax(adminNote, 400));
                    auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sp.getId(), "REPORT_ACTION_WARN", prev, prev, trimMax(adminNote, 500)));
                } else {
                    sp.setModerationStatus(action);
                    sp.setModerationReason(trimMax(adminNote, 400));
                    sp.setSuspendedUntil("SUSPENDED".equals(action) ? until : null);
                    if ("SUSPENDED".equals(action) || "BLOCKED".equals(action) || "REMOVED".equals(action)) {
                        sp.setVerificationStatus("SUSPENDED");
                    } else if ("ACTIVE".equals(action)) {
                        sp.setVerificationStatus("VERIFIED");
                    }
                    auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sp.getId(), "REPORT_ACTION_" + action, prev, action, trimMax(adminNote, 500)));
                }
                sellerProfileRepository.save(sp);
                if (catalogCacheService != null) {
                    catalogCacheService.evictSellerAndCatalog(sp.getId());
                }
            } else if (report.getReportedUser() != null) {
                User u = report.getReportedUser();
                String prev = u.getAccountStatus();
                if ("WARN".equals(action)) {
                    u.setWarningCount(u.getWarningCount() + 1);
                    u.setModerationReason(trimMax(adminNote, 400));
                    auditLogRepository.save(new AdminAuditLog(admin, "USER", u.getId(), "REPORT_ACTION_WARN", prev, prev, trimMax(adminNote, 500)));
                } else {
                    u.setAccountStatus(action);
                    u.setModerationReason(trimMax(adminNote, 400));
                    u.setSuspendedUntil("SUSPENDED".equals(action) ? until : null);
                    auditLogRepository.save(new AdminAuditLog(admin, "USER", u.getId(), "REPORT_ACTION_" + action, prev, action, trimMax(adminNote, 500)));
                }
                userRepository.save(u);
            }
        }

        publishReportSync("REPORT_RESOLVED");
        return toDto(report);
    }

    /**
     * Confidential moderation status for the authenticated account.
     * NEVER exposes reporter identity, reporter emails, or total reporter counts.
     */
    @Transactional
    public Map<String, Object> getConfidentialModerationStatus(User user) {
        if ("SUSPENDED".equalsIgnoreCase(user.getAccountStatus())
                && user.getSuspendedUntil() != null
                && LocalDateTime.now().isAfter(user.getSuspendedUntil())) {
            user.setAccountStatus("ACTIVE");
            user.setSuspendedUntil(null);
            user.setModerationReason(null);
            userRepository.save(user);
        }

        boolean hasOpenReport = reportRepository.findByReportedUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .anyMatch(r -> Set.of("SUBMITTED", "UNDER_REVIEW", "NEED_MORE_INFORMATION", "ESCALATED").contains(r.getStatus()));

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("accountStatus", user.getAccountStatus() == null ? "ACTIVE" : user.getAccountStatus());
        status.put("warningCount", user.getWarningCount());
        status.put("suspendedUntil", user.getSuspendedUntil());
        status.put("moderationReason", user.getModerationReason());
        status.put("hasReportUnderReview", hasOpenReport);
        status.put("notice", hasOpenReport
                ? "Your account has received a report and is under review."
                : user.getWarningCount() > 0 && "ACTIVE".equalsIgnoreCase(user.getAccountStatus())
                        ? "Your account has received an official policy warning."
                        : null);
        return status;
    }

    public Map<String, Object> toDto(AccountReport r) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", r.getId());
        map.put("reporterUserId", r.getReporter() != null ? r.getReporter().getId() : null);
        map.put("reporterName", r.getReporter() != null ? r.getReporter().getFullName() : null);
        map.put("reporterEmail", r.getReporter() != null ? r.getReporter().getEmail() : null);
        map.put("reporterRole", r.getReporterRole());
        map.put("targetType", r.getTargetType());
        map.put("reportedUserId", r.getReportedUser() != null ? r.getReportedUser().getId() : null);
        map.put("reportedUserName", r.getReportedUser() != null ? r.getReportedUser().getFullName() : null);
        map.put("reportedUserEmail", r.getReportedUser() != null ? r.getReportedUser().getEmail() : null);
        map.put("reportedSellerId", r.getReportedSeller() != null ? r.getReportedSeller().getId() : null);
        map.put("reportedSellerName", r.getReportedSeller() != null ? r.getReportedSeller().getBusinessName() : null);
        map.put("reportedProductId", r.getReportedProduct() != null ? r.getReportedProduct().getId() : null);
        map.put("reportedProductName", r.getReportedProduct() != null ? r.getReportedProduct().getName() : null);
        map.put("reasonCode", r.getReasonCode());
        map.put("severity", r.getSeverity());
        map.put("description", r.getDescription());
        map.put("evidenceUrl", r.getEvidenceUrl());
        map.put("status", r.getStatus());
        map.put("adminNote", r.getAdminNote());
        map.put("resolvedByName", r.getResolvedBy() != null ? r.getResolvedBy().getFullName() : null);
        map.put("resolvedAt", r.getResolvedAt());
        map.put("createdAt", r.getCreatedAt());
        map.put("updatedAt", r.getUpdatedAt());
        return map;
    }

    private void publishReportSync(String action) {
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("REPORTS", action);
            realtimeSyncService.publishBroadcast("DASHBOARD", action);
        }
    }

    private String normalizeReason(String reason) {
        if (reason == null || reason.isBlank()) return "OTHER";
        return reason.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_]", "_");
    }

    private String normalizeSeverity(String severity) {
        if (severity == null || severity.isBlank()) return "MEDIUM";
        String s = severity.trim().toUpperCase(Locale.ROOT);
        return Set.of("LOW", "MEDIUM", "HIGH", "CRITICAL").contains(s) ? s : "MEDIUM";
    }

    private String trimMax(String val, int max) {
        if (val == null) return null;
        String t = val.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
