package com.edcode.edkart.services;

import com.edcode.edkart.entity.AdminAuditLog;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.AccountReportRepository;
import com.edcode.edkart.repository.AdminAuditLogRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminModerationService {

    private static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "SUSPENDED", "BLOCKED", "REMOVED");

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private AccountReportRepository reportRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private OrderServices orderServices;

    @Autowired
    private AfterSalesService afterSalesService;

    @Autowired
    private SellerService sellerService;

    @Autowired
    private DiscountService discountService;

    @Autowired
    private AccountReportService accountReportService;

    @Autowired(required = false)
    private RealtimeSyncService realtimeSyncService;

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAllUsers(String query, String status) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String st = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);

        return userRepository.findAll().stream()
                .filter(u -> q.isEmpty()
                        || String.valueOf(u.getId()).equals(q)
                        || (u.getFullName() != null && u.getFullName().toLowerCase(Locale.ROOT).contains(q))
                        || (u.getEmail() != null && u.getEmail().toLowerCase(Locale.ROOT).contains(q))
                        || (u.getPhone() != null && u.getPhone().toLowerCase(Locale.ROOT).contains(q)))
                .filter(u -> st.isEmpty() || "ALL".equals(st)
                        || st.equalsIgnoreCase(u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus()))
                .map(u -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", u.getId());
                    m.put("fullName", u.getFullName());
                    m.put("email", u.getEmail());
                    m.put("phone", u.getPhone());
                    m.put("role", u.getRole());
                    m.put("accountStatus", u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus());
                    m.put("moderationReason", u.getModerationReason());
                    m.put("createdAt", u.getCreatedAt());
                    m.put("ordersCount", orderServices.getUserOrders(u.getId()).size());
                    m.put("afterSalesCount", afterSalesService.getCustomerCases(u.getId()).size());
                    m.put("reportsAgainstCount", reportRepository.countByReportedUserId(u.getId()));
                    return m;
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUserDetails(Long userId) {
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("id", u.getId());
        detail.put("fullName", u.getFullName());
        detail.put("email", u.getEmail());
        detail.put("phone", u.getPhone());
        detail.put("role", u.getRole());
        detail.put("city", u.getCity());
        detail.put("state", u.getState());
        detail.put("accountStatus", u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus());
        detail.put("moderationReason", u.getModerationReason());
        detail.put("createdAt", u.getCreatedAt());
        detail.put("orders", orderServices.getUserOrders(userId));
        detail.put("afterSalesCases", afterSalesService.getCustomerCases(userId));
        detail.put("reportsAgainst", reportRepository.findByReportedUserIdOrderByCreatedAtDesc(userId)
                .stream().map(accountReportService::toDto).collect(Collectors.toList()));
        detail.put("reportsSubmitted", reportRepository.findByReporterIdOrderByCreatedAtDesc(userId)
                .stream().map(accountReportService::toDto).collect(Collectors.toList()));
        return detail;
    }

    @Transactional
    public Map<String, Object> updateUserStatus(User admin, Long userId, String status, String reason) {
        String next = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(next)) {
            throw new IllegalArgumentException("Invalid status. Allowed: ACTIVE, SUSPENDED, BLOCKED, REMOVED");
        }
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found with ID: " + userId));
        if ("ADMIN".equalsIgnoreCase(u.getRole()) && !admin.getId().equals(u.getId()) && !"ACTIVE".equals(next)) {
            throw new IllegalArgumentException("Cannot suspend/block/remove another ADMIN account from this endpoint.");
        }
        String prev = u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus();
        u.setAccountStatus(next);
        u.setModerationReason(reason);
        userRepository.save(u);
        auditLogRepository.save(new AdminAuditLog(admin, "USER", userId, "STATUS_" + next, prev, next, reason));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "USER_STATUS_" + next);
        }
        return Map.of("id", u.getId(), "email", u.getEmail(), "accountStatus", next, "previousStatus", prev);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAllSellers(String query, String status) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String st = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);

        return sellerProfileRepository.findAll().stream()
                .filter(sp -> q.isEmpty()
                        || String.valueOf(sp.getId()).equals(q)
                        || (sp.getBusinessName() != null && sp.getBusinessName().toLowerCase(Locale.ROOT).contains(q))
                        || (sp.getBusinessEmail() != null && sp.getBusinessEmail().toLowerCase(Locale.ROOT).contains(q)))
                .filter(sp -> st.isEmpty() || "ALL".equals(st)
                        || st.equalsIgnoreCase(sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus()))
                .map(sp -> {
                    var analytics = sellerService.getSellerAnalytics(sp.getId(), "ALL_TIME");
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", sp.getId());
                    m.put("userId", sp.getUser() != null ? sp.getUser().getId() : null);
                    m.put("businessName", sp.getBusinessName());
                    m.put("businessEmail", sp.getBusinessEmail());
                    m.put("businessPhone", sp.getBusinessPhone());
                    m.put("verificationStatus", sp.getVerificationStatus());
                    m.put("moderationStatus", sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus());
                    m.put("moderationReason", sp.getModerationReason());
                    m.put("productsCount", analytics.getTotalProducts());
                    m.put("totalRevenue", analytics.getTotalRevenue());
                    m.put("grossProfit", analytics.getGrossProfit());
                    m.put("totalOrders", analytics.getTotalOrders());
                    m.put("discountsCount", discountService.getSellerDiscounts(sp.getId(), null).size());
                    m.put("afterSalesCount", afterSalesService.getSellerCases(sp.getId()).size());
                    m.put("reportsAgainstCount", reportRepository.countByReportedSellerId(sp.getId()));
                    m.put("createdAt", sp.getCreatedAt());
                    return m;
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSellerDetails(Long sellerId) {
        SellerProfile sp = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("profile", sp);
        detail.put("analytics", sellerService.getSellerAnalytics(sellerId, "ALL_TIME"));
        detail.put("products", sellerService.getSellerProducts(sellerId));
        detail.put("orders", sellerService.getSellerOrders(sellerId));
        detail.put("discounts", discountService.getSellerDiscounts(sellerId, null));
        detail.put("afterSalesCases", afterSalesService.getSellerCases(sellerId));
        detail.put("reportsAgainst", reportRepository.findByReportedSellerIdOrderByCreatedAtDesc(sellerId)
                .stream().map(accountReportService::toDto).collect(Collectors.toList()));
        return detail;
    }

    @Transactional
    public Map<String, Object> updateSellerStatus(User admin, Long sellerId, String status, String reason) {
        String next = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(next)) {
            throw new IllegalArgumentException("Invalid status. Allowed: ACTIVE, SUSPENDED, BLOCKED, REMOVED");
        }
        SellerProfile sp = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));
        String prev = sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus();
        sp.setModerationStatus(next);
        sp.setModerationReason(reason);
        sp.setVerificationStatus("ACTIVE".equals(next) ? "VERIFIED" : "SUSPENDED");
        sellerProfileRepository.save(sp);
        auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sellerId, "STATUS_" + next, prev, next, reason));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_STATUS_" + next);
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_STATUS_" + next);
        }
        return Map.of("id", sp.getId(), "businessName", sp.getBusinessName(), "moderationStatus", next, "previousStatus", prev);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getRecentAuditLogs() {
        return auditLogRepository.findTop100ByOrderByCreatedAtDesc().stream().map(l -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", l.getId());
            m.put("actorName", l.getActor() != null ? l.getActor().getFullName() : null);
            m.put("targetType", l.getTargetType());
            m.put("targetId", l.getTargetId());
            m.put("action", l.getAction());
            m.put("previousStatus", l.getPreviousStatus());
            m.put("newStatus", l.getNewStatus());
            m.put("reason", l.getReason());
            m.put("createdAt", l.getCreatedAt());
            return m;
        }).collect(Collectors.toList());
    }
}
