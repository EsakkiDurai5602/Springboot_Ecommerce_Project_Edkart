package com.edcode.edkart.services;

import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.entity.AdminAuditLog;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.entity.WishlistItem;
import com.edcode.edkart.repository.AccountReportRepository;
import com.edcode.edkart.repository.AdminAuditLogRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.repository.WishlistItemRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminModerationService {

    private static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "SUSPENDED", "BLOCKED", "REMOVED");
    private static final Set<String> VALID_VERIFICATION = Set.of("VERIFIED", "PENDING", "REJECTED", "SUSPENDED");
    private static final Set<String> USER_SORT_FIELDS = Set.of("id", "fullName", "email", "accountStatus", "createdAt");
    private static final Set<String> SELLER_SORT_FIELDS = Set.of("id", "businessName", "verificationStatus", "moderationStatus", "createdAt");

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private AccountReportRepository reportRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private WishlistItemRepository wishlistItemRepository;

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

    @Autowired(required = false)
    private CatalogCacheService catalogCacheService;

    private LocalDateTime parseStartDate(String fromDate) {
        if (fromDate == null || fromDate.isBlank()) return null;
        try {
            return LocalDate.parse(fromDate.trim()).atStartOfDay();
        } catch (Exception e) {
            return null;
        }
    }

    private LocalDateTime parseEndDate(String toDate) {
        if (toDate == null || toDate.isBlank()) return null;
        try {
            return LocalDate.parse(toDate.trim()).plusDays(1).atStartOfDay().minusNanos(1);
        } catch (Exception e) {
            return null;
        }
    }

    private Sort buildSort(String sortBy, String sortDir, Set<String> allowed, String fallback) {
        String field = (sortBy != null && allowed.contains(sortBy)) ? sortBy : fallback;
        Sort.Direction dir = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return Sort.by(dir, field);
    }

    private Map<String, Object> toCustomerSummary(User u) {
        List<Order> orders = orderServices.getUserOrders(u.getId());
        double totalSpent = orders.stream()
                .filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus()))
                .mapToDouble(o -> o.getTotalAmount() == null ? 0.0 : o.getTotalAmount())
                .sum();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("fullName", u.getFullName());
        m.put("email", u.getEmail());
        m.put("phone", u.getPhone());
        m.put("role", u.getRole());
        m.put("emailVerified", Boolean.TRUE.equals(u.getEmailVerified()));
        m.put("phoneVerified", Boolean.TRUE.equals(u.getPhoneVerified()));
        m.put("accountStatus", u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus());
        m.put("moderationReason", u.getModerationReason());
        m.put("warningCount", u.getWarningCount());
        m.put("createdAt", u.getCreatedAt());
        m.put("updatedAt", u.getUpdatedAt());
        m.put("ordersCount", orders.size());
        m.put("totalSpent", Math.round(totalSpent * 100.0) / 100.0);
        m.put("afterSalesCount", afterSalesService.getCustomerCases(u.getId()).size());
        m.put("reportsAgainstCount", reportRepository.countByReportedUserId(u.getId()));
        return m;
    }

    private Specification<User> customerSpec(String query, String status, String fromDate, String toDate) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String st = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        LocalDateTime start = parseStartDate(fromDate);
        LocalDateTime end = parseEndDate(toDate);

        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            // Strictly exclude ADMIN and SELLER accounts from customer listings
            predicates.add(cb.equal(cb.upper(root.get("role")), "USER"));

            if (!st.isEmpty() && !"ALL".equals(st)) {
                predicates.add(cb.equal(cb.upper(root.get("accountStatus")), st));
            }
            if (!q.isEmpty()) {
                String pattern = "%" + q + "%";
                List<Predicate> ors = new ArrayList<>();
                ors.add(cb.like(cb.lower(root.get("fullName")), pattern));
                ors.add(cb.like(cb.lower(root.get("email")), pattern));
                ors.add(cb.like(cb.lower(cb.coalesce(root.get("phone"), "")), pattern));
                try {
                    long parsedId = Long.parseLong(q.replace("#", ""));
                    ors.add(cb.equal(root.get("id"), parsedId));
                } catch (NumberFormatException ignored) {
                }
                predicates.add(cb.or(ors.toArray(new Predicate[0])));
            }
            if (start != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
            }
            if (end != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAllUsers(String query, String status) {
        // Never expose ADMIN accounts in customer/user directory listings
        Specification<User> spec = customerSpec(query, status, null, null);
        return userRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                .map(this::toCustomerSummary)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listCustomersPaged(
            String query, String status, String fromDate, String toDate,
            String sortBy, String sortDir, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(100, size));
        Pageable pageable = PageRequest.of(safePage, safeSize, buildSort(sortBy, sortDir, USER_SORT_FIELDS, "createdAt"));
        Page<User> result = userRepository.findAll(customerSpec(query, status, fromDate, toDate), pageable);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("content", result.getContent().stream().map(this::toCustomerSummary).collect(Collectors.toList()));
        resp.put("page", result.getNumber());
        resp.put("size", result.getSize());
        resp.put("totalElements", result.getTotalElements());
        resp.put("totalPages", result.getTotalPages());
        return resp;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUserDetails(Long userId) {
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Customer not found with ID: " + userId));
        if ("ADMIN".equalsIgnoreCase(u.getRole())) {
            throw new IllegalArgumentException("Administrator accounts are not available in customer profiles.");
        }
        List<Order> orders = orderServices.getUserOrders(userId);
        List<AfterSalesCaseDto> cases = afterSalesService.getCustomerCases(userId);
        List<WishlistItem> wishlist = wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(userId);

        double totalSpent = orders.stream()
                .filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus()))
                .mapToDouble(o -> o.getTotalAmount() == null ? 0.0 : o.getTotalAmount())
                .sum();
        long cancelledCount = orders.stream()
                .filter(o -> "CANCELLED".equalsIgnoreCase(o.getStatus()))
                .count();
        long returnsCount = cases.stream()
                .filter(c -> "RETURN".equalsIgnoreCase(c.getCaseType()))
                .count();
        double refundsTotal = cases.stream()
                .filter(c -> c.getRefund() != null && c.getRefund().getAmount() != null)
                .mapToDouble(c -> c.getRefund().getAmount())
                .sum();
        long paidOrdersCount = Math.max(1, orders.stream().filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus())).count());

        Map<String, Object> spending = new LinkedHashMap<>();
        spending.put("totalOrders", orders.size());
        spending.put("totalSpent", Math.round(totalSpent * 100.0) / 100.0);
        spending.put("avgOrderValue", orders.isEmpty() ? 0.0 : Math.round((totalSpent / paidOrdersCount) * 100.0) / 100.0);
        spending.put("cancelledCount", cancelledCount);
        spending.put("returnsCount", returnsCount);
        spending.put("refundsTotal", Math.round(refundsTotal * 100.0) / 100.0);

        List<Map<String, Object>> wishlistDtos = wishlist.stream().map(w -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", w.getId());
            item.put("productId", w.getProduct() != null ? w.getProduct().getId() : null);
            item.put("name", w.getProduct() != null ? w.getProduct().getName() : null);
            item.put("category", w.getProduct() != null ? w.getProduct().getCategory() : null);
            item.put("price", w.getProduct() != null ? w.getProduct().getPrice() : null);
            item.put("stock", w.getProduct() != null ? w.getProduct().getStock() : null);
            item.put("createdAt", w.getCreatedAt());
            return item;
        }).collect(Collectors.toList());

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("id", u.getId());
        detail.put("fullName", u.getFullName());
        detail.put("email", u.getEmail());
        detail.put("phone", u.getPhone());
        detail.put("role", u.getRole());
        detail.put("emailVerified", Boolean.TRUE.equals(u.getEmailVerified()));
        detail.put("phoneVerified", Boolean.TRUE.equals(u.getPhoneVerified()));
        detail.put("street", u.getStreet());
        detail.put("city", u.getCity());
        detail.put("state", u.getState());
        detail.put("pincode", u.getPincode());
        detail.put("accountStatus", u.getAccountStatus() == null ? "ACTIVE" : u.getAccountStatus());
        detail.put("moderationReason", u.getModerationReason());
        detail.put("suspendedUntil", u.getSuspendedUntil());
        detail.put("warningCount", u.getWarningCount());
        detail.put("createdAt", u.getCreatedAt());
        detail.put("updatedAt", u.getUpdatedAt());
        detail.put("spendingSummary", spending);
        detail.put("orders", orders);
        detail.put("afterSalesCases", cases);
        detail.put("wishlistItems", wishlistDtos);
        detail.put("reportsAgainst", reportRepository.findByReportedUserIdOrderByCreatedAtDesc(userId)
                .stream().map(accountReportService::toDto).collect(Collectors.toList()));
        detail.put("reportsSubmitted", reportRepository.findByReporterIdOrderByCreatedAtDesc(userId)
                .stream().map(accountReportService::toDto).collect(Collectors.toList()));
        return detail;
    }

    @Transactional
    public Map<String, Object> updateCustomerProfile(User admin, Long userId, Map<String, Object> body) {
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Customer not found with ID: " + userId));
        if ("ADMIN".equalsIgnoreCase(u.getRole())) {
            throw new IllegalArgumentException("Cannot edit another ADMIN account from customer management.");
        }
        if (body.get("fullName") instanceof String s && !s.isBlank()) u.setFullName(s.trim());
        if (body.containsKey("phone")) u.setPhone(body.get("phone") != null ? String.valueOf(body.get("phone")).trim() : null);
        if (body.containsKey("street")) u.setStreet(body.get("street") != null ? String.valueOf(body.get("street")).trim() : null);
        if (body.containsKey("city")) u.setCity(body.get("city") != null ? String.valueOf(body.get("city")).trim() : null);
        if (body.containsKey("state")) u.setState(body.get("state") != null ? String.valueOf(body.get("state")).trim() : null);
        if (body.containsKey("pincode")) u.setPincode(body.get("pincode") != null ? String.valueOf(body.get("pincode")).trim() : null);
        if (body.get("emailVerified") instanceof Boolean b) u.setEmailVerified(b);
        if (body.get("phoneVerified") instanceof Boolean b) u.setPhoneVerified(b);
        userRepository.save(u);
        auditLogRepository.save(new AdminAuditLog(admin, "USER", userId, "PROFILE_UPDATED", null, u.getAccountStatus(), "Admin updated customer profile"));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "USER_UPDATED");
        }
        return getUserDetails(userId);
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
        if ("ACTIVE".equals(next)) {
            u.setSuspendedUntil(null);
        }
        userRepository.save(u);
        auditLogRepository.save(new AdminAuditLog(admin, "USER", userId, "STATUS_" + next, prev, next, reason));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "USER_STATUS_" + next);
        }
        return Map.of("id", u.getId(), "email", u.getEmail(), "accountStatus", next, "previousStatus", prev);
    }

    private Map<String, Object> toSellerSummary(SellerProfile sp) {
        var analytics = sellerService.getSellerAnalytics(sp.getId(), "ALL_TIME");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", sp.getId());
        m.put("userId", sp.getUser() != null ? sp.getUser().getId() : null);
        m.put("ownerName", sp.getUser() != null ? sp.getUser().getFullName() : null);
        m.put("businessName", sp.getBusinessName());
        m.put("businessEmail", sp.getBusinessEmail());
        m.put("businessPhone", sp.getBusinessPhone());
        m.put("verificationStatus", sp.getVerificationStatus());
        m.put("moderationStatus", sp.getModerationStatus() == null ? "ACTIVE" : sp.getModerationStatus());
        m.put("moderationReason", sp.getModerationReason());
        m.put("warningCount", sp.getWarningCount());
        m.put("productsCount", analytics.getTotalProducts());
        m.put("totalRevenue", analytics.getTotalRevenue());
        m.put("grossProfit", analytics.getGrossProfit());
        m.put("totalOrders", analytics.getTotalOrders());
        m.put("discountsCount", discountService.getSellerDiscounts(sp.getId(), null).size());
        m.put("afterSalesCount", afterSalesService.getSellerCases(sp.getId()).size());
        m.put("reportsAgainstCount", reportRepository.countByReportedSellerId(sp.getId()));
        m.put("createdAt", sp.getCreatedAt());
        m.put("updatedAt", sp.getUpdatedAt());
        return m;
    }

    private Specification<SellerProfile> sellerSpec(String query, String status, String verificationStatus, String fromDate, String toDate) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String st = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        String verif = verificationStatus == null ? "" : verificationStatus.trim().toUpperCase(Locale.ROOT);
        LocalDateTime start = parseStartDate(fromDate);
        LocalDateTime end = parseEndDate(toDate);

        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (!st.isEmpty() && !"ALL".equals(st)) {
                predicates.add(cb.equal(cb.upper(root.get("moderationStatus")), st));
            }
            if (!verif.isEmpty() && !"ALL".equals(verif)) {
                predicates.add(cb.equal(cb.upper(root.get("verificationStatus")), verif));
            }
            if (!q.isEmpty()) {
                String pattern = "%" + q + "%";
                List<Predicate> ors = new ArrayList<>();
                ors.add(cb.like(cb.lower(root.get("businessName")), pattern));
                ors.add(cb.like(cb.lower(cb.coalesce(root.get("businessEmail"), "")), pattern));
                ors.add(cb.like(cb.lower(cb.coalesce(root.get("businessPhone"), "")), pattern));
                try {
                    long parsedId = Long.parseLong(q.replace("#", ""));
                    ors.add(cb.equal(root.get("id"), parsedId));
                } catch (NumberFormatException ignored) {
                }
                predicates.add(cb.or(ors.toArray(new Predicate[0])));
            }
            if (start != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
            }
            if (end != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAllSellers(String query, String status) {
        return sellerProfileRepository
                .findAll(sellerSpec(query, status, null, null, null), Sort.by(Sort.Direction.DESC, "createdAt"))
                .stream()
                .map(this::toSellerSummary)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listSellersPaged(
            String query, String status, String verificationStatus, String fromDate, String toDate,
            String sortBy, String sortDir, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(100, size));
        Pageable pageable = PageRequest.of(safePage, safeSize, buildSort(sortBy, sortDir, SELLER_SORT_FIELDS, "createdAt"));
        Page<SellerProfile> result = sellerProfileRepository.findAll(
                sellerSpec(query, status, verificationStatus, fromDate, toDate), pageable);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("content", result.getContent().stream().map(this::toSellerSummary).collect(Collectors.toList()));
        resp.put("page", result.getNumber());
        resp.put("size", result.getSize());
        resp.put("totalElements", result.getTotalElements());
        resp.put("totalPages", result.getTotalPages());
        return resp;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSellerDetails(Long sellerId) {
        SellerProfile sp = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));
        Map<String, Object> owner = new LinkedHashMap<>();
        if (sp.getUser() != null) {
            owner.put("id", sp.getUser().getId());
            owner.put("fullName", sp.getUser().getFullName());
            owner.put("email", sp.getUser().getEmail());
            owner.put("phone", sp.getUser().getPhone());
            owner.put("emailVerified", Boolean.TRUE.equals(sp.getUser().getEmailVerified()));
            owner.put("accountStatus", sp.getUser().getAccountStatus());
        }
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("profile", sp);
        detail.put("owner", owner);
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
    public Map<String, Object> updateSellerProfile(User admin, Long sellerId, Map<String, Object> body) {
        SellerProfile sp = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));
        if (body.get("businessName") instanceof String s && !s.isBlank()) sp.setBusinessName(s.trim());
        if (body.containsKey("businessDescription")) sp.setBusinessDescription(body.get("businessDescription") != null ? String.valueOf(body.get("businessDescription")).trim() : null);
        if (body.containsKey("businessEmail")) sp.setBusinessEmail(body.get("businessEmail") != null ? String.valueOf(body.get("businessEmail")).trim() : null);
        if (body.containsKey("businessPhone")) sp.setBusinessPhone(body.get("businessPhone") != null ? String.valueOf(body.get("businessPhone")).trim() : null);
        if (body.containsKey("businessAddress")) sp.setBusinessAddress(body.get("businessAddress") != null ? String.valueOf(body.get("businessAddress")).trim() : null);
        sellerProfileRepository.save(sp);
        if (catalogCacheService != null) {
            catalogCacheService.evictSellerAndCatalog(sellerId);
        }
        auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sellerId, "PROFILE_UPDATED", null, sp.getModerationStatus(), "Admin updated seller profile"));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_UPDATED");
            realtimeSyncService.publishBroadcast("PRODUCTS", "SELLER_UPDATED");
        }
        return getSellerDetails(sellerId);
    }

    @Transactional
    public Map<String, Object> updateSellerVerification(User admin, Long sellerId, String verificationStatus, String kycNotes) {
        String next = verificationStatus == null ? "" : verificationStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_VERIFICATION.contains(next)) {
            throw new IllegalArgumentException("Invalid verification status. Allowed: VERIFIED, PENDING, REJECTED, SUSPENDED");
        }
        SellerProfile sp = sellerProfileRepository.findById(sellerId)
                .orElseThrow(() -> new RuntimeException("Seller not found with ID: " + sellerId));
        String prev = sp.getVerificationStatus();
        sp.setVerificationStatus(next);
        if (kycNotes != null) sp.setKycNotes(kycNotes.trim());
        sellerProfileRepository.save(sp);
        if (catalogCacheService != null) {
            catalogCacheService.evictSellerProfile(sellerId);
        }
        auditLogRepository.save(new AdminAuditLog(admin, "SELLER", sellerId, "KYC_" + next, prev, next, kycNotes));
        if (realtimeSyncService != null) {
            realtimeSyncService.publishBroadcast("DASHBOARD", "SELLER_KYC_" + next);
        }
        return Map.of("id", sp.getId(), "verificationStatus", next, "previousVerification", prev == null ? "" : prev);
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
        if ("ACTIVE".equals(next)) {
            sp.setSuspendedUntil(null);
        }
        sellerProfileRepository.save(sp);
        if (catalogCacheService != null) {
            catalogCacheService.evictSellerAndCatalog(sellerId);
        }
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
