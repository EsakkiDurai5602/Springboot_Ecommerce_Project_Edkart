package com.edcode.edkart.services;

import com.edcode.edkart.dto.AfterSalesActionDto;
import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.dto.AfterSalesRequestDto;
import com.edcode.edkart.entity.*;
import com.edcode.edkart.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class AfterSalesService {

    private static final int RETURN_WINDOW_DAYS = 7;

    @Autowired private OrderRepository orderRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private AfterSalesCaseRepository caseRepository;
    @Autowired private AfterSalesCaseItemRepository caseItemRepository;
    @Autowired private AfterSalesEventRepository eventRepository;
    @Autowired private RefundRepository refundRepository;
    @Autowired private RefundWebhookEventRepository webhookEventRepository;
    @Autowired private RazorpayService razorpayService;
    @Autowired(required = false) private CatalogCacheService catalogCacheService;

    @Transactional
    public List<AfterSalesCaseDto> requestCase(Long customerId, AfterSalesRequestDto request) {
        Order order = orderRepository.findByOrderNoAndUserId(request.getOrderNo(), customerId)
                .orElseThrow(() -> new IllegalArgumentException("The order was not found for this account."));
        User customer = userRepository.findById(customerId)
                .orElseThrow(() -> new IllegalArgumentException("Customer account was not found."));
        String caseType = normalizeType(request.getCaseType());

        Map<Long, List<RequestedItem>> itemsBySeller = new LinkedHashMap<>();
        Set<Long> seenItems = new HashSet<>();
        LocalDateTime now = LocalDateTime.now();
        for (AfterSalesRequestDto.ItemRequest requested : request.getItems()) {
            if (!seenItems.add(requested.getOrderItemId())) {
                throw new IllegalArgumentException("An order item can only appear once in a request.");
            }
            OrderItem orderItem = order.getOrderItem().stream()
                    .filter(item -> item.getId().equals(requested.getOrderItemId()))
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("A requested item does not belong to this order."));
            if (requested.getQuantity() > orderItem.getQuantity()) {
                throw new IllegalArgumentException("Requested quantity exceeds the purchased quantity for " + orderItem.getName() + ".");
            }

            long alreadyRequested = Optional.ofNullable(caseItemRepository.sumRequestedQuantity(orderItem.getId())).orElse(0L);
            if (alreadyRequested + requested.getQuantity() > orderItem.getQuantity()) {
                throw new IllegalArgumentException("Some units of " + orderItem.getName() + " already have an active or completed after-sales request.");
            }

            String fulfillment = upper(orderItem.getFulfillmentStatus());
            if ("CANCELLATION".equals(caseType)) {
                if (!"PROCESSING".equals(fulfillment)) {
                    throw new IllegalArgumentException("Only items that have not shipped can be cancelled.");
                }
            } else {
                if (!"DELIVERED".equals(fulfillment) || orderItem.getDeliveredAt() == null) {
                    throw new IllegalArgumentException("Only delivered items can be returned.");
                }
                if (now.isAfter(orderItem.getDeliveredAt().plusDays(RETURN_WINDOW_DAYS))) {
                    throw new IllegalArgumentException("The seven-day return window has expired for " + orderItem.getName() + ".");
                }
                if (isCod(order.getPaymentMethod()) && !Boolean.TRUE.equals(orderItem.getPaymentCollected())) {
                    throw new IllegalArgumentException("The seller must confirm cash-on-delivery collection before a return can be requested.");
                }
            }

            if (orderItem.getProduct() == null || orderItem.getProduct().getSellerProfile() == null) {
                throw new IllegalStateException("The seller for " + orderItem.getName() + " could not be identified.");
            }
            Long sellerId = orderItem.getProduct().getSellerProfile().getId();
            itemsBySeller.computeIfAbsent(sellerId, ignored -> new ArrayList<>())
                    .add(new RequestedItem(orderItem, requested.getQuantity()));
        }

        List<AfterSalesCaseDto> created = new ArrayList<>();
        for (Map.Entry<Long, List<RequestedItem>> entry : itemsBySeller.entrySet()) {
            AfterSalesCase afterSalesCase = new AfterSalesCase();
            afterSalesCase.setOrder(order);
            afterSalesCase.setCustomer(customer);
            afterSalesCase.setSeller(order.getOrderItem().stream()
                    .map(OrderItem::getProduct)
                    .filter(Objects::nonNull)
                    .map(Product::getSellerProfile)
                    .filter(Objects::nonNull)
                    .filter(profile -> profile.getId().equals(entry.getKey()))
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException("Seller profile was not found.")));
            afterSalesCase.setCaseType(caseType);
            afterSalesCase.setStatus("REQUESTED");
            afterSalesCase.setReasonCode(request.getReasonCode().trim());
            afterSalesCase.setCustomerNote(trimToNull(request.getCustomerNote()));
            afterSalesCase.setCreatedAt(now);
            afterSalesCase.setUpdatedAt(now);
            for (RequestedItem requestedItem : entry.getValue()) {
                AfterSalesCaseItem caseItem = new AfterSalesCaseItem();
                caseItem.setAfterSalesCase(afterSalesCase);
                caseItem.setOrderItem(requestedItem.orderItem);
                caseItem.setQuantity(requestedItem.quantity);
                caseItem.setRestocked(false);
                afterSalesCase.getItems().add(caseItem);
                if ("CANCELLATION".equals(caseType)) {
                    requestedItem.orderItem.setFulfillmentStatus("CANCEL_REQUESTED");
                }
            }
            afterSalesCase = caseRepository.save(afterSalesCase);
            recordEvent(afterSalesCase, customer, "REQUESTED", null, afterSalesCase.getStatus(), afterSalesCase.getCustomerNote());
            created.add(toDto(afterSalesCase));
        }
        return created;
    }

    @Transactional(readOnly = true)
    public List<AfterSalesCaseDto> getCustomerCases(Long customerId) {
        return caseRepository.findByCustomer_IdOrderByCreatedAtDesc(customerId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AfterSalesCaseDto> getSellerCases(Long sellerId) {
        return caseRepository.findBySeller_IdOrderByCreatedAtDesc(sellerId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public AfterSalesCaseDto decideCase(Long sellerId, Long caseId, User actor, AfterSalesActionDto action) {
        AfterSalesCase afterSalesCase = getSellerCase(sellerId, caseId);
        if (!"REQUESTED".equals(upper(afterSalesCase.getStatus()))) {
            throw new IllegalArgumentException("This request has already been reviewed.");
        }
        if (action.getApproved() == null) {
            throw new IllegalArgumentException("Choose whether to approve or reject the request.");
        }

        String previousStatus = afterSalesCase.getStatus();
        String note = trimToNull(action.getNote());
        afterSalesCase.setSellerNote(note);
        if (!action.getApproved()) {
            afterSalesCase.setStatus("REJECTED");
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            if ("CANCELLATION".equals(upper(afterSalesCase.getCaseType()))) {
                afterSalesCase.getItems().forEach(item -> {
                    if ("CANCEL_REQUESTED".equals(upper(item.getOrderItem().getFulfillmentStatus()))
                            && caseItemRepository.countOtherRequestedCancellations(
                                    item.getOrderItem().getId(), afterSalesCase.getId()) == 0) {
                        item.getOrderItem().setFulfillmentStatus("PROCESSING");
                    }
                });
            }
            caseRepository.save(afterSalesCase);
            recordEvent(afterSalesCase, actor, "REJECTED", previousStatus, afterSalesCase.getStatus(), note);
            return toDto(afterSalesCase);
        }

        if ("CANCELLATION".equals(upper(afterSalesCase.getCaseType()))) {
            for (AfterSalesCaseItem item : afterSalesCase.getItems()) {
                OrderItem orderItem = item.getOrderItem();
                if (!"CANCEL_REQUESTED".equals(upper(orderItem.getFulfillmentStatus()))) {
                    throw new IllegalArgumentException("This item is no longer eligible for cancellation.");
                }
                long approved = Optional.ofNullable(caseItemRepository.sumApprovedQuantity(
                        orderItem.getId(), "CANCELLATION")).orElse(0L);
                if (approved + item.getQuantity() > orderItem.getQuantity()) {
                    throw new IllegalArgumentException("The approved cancellation quantity exceeds the purchased quantity.");
                }
            }
            afterSalesCase.setStatus("APPROVED");
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            caseRepository.save(afterSalesCase);
            for (AfterSalesCaseItem item : afterSalesCase.getItems()) {
                incrementStock(item, item.getQuantity());
                OrderItem orderItem = item.getOrderItem();
                orderItem.setCancelledQuantity(orderItem.getCancelledQuantity() + item.getQuantity());
                long cancelled = Optional.ofNullable(caseItemRepository.sumApprovedQuantity(item.getOrderItem().getId(), "CANCELLATION")).orElse(0L);
                boolean anotherRequestPending = caseItemRepository.countOtherRequestedCancellations(
                        orderItem.getId(), afterSalesCase.getId()) > 0;
                orderItem.setFulfillmentStatus(anotherRequestPending
                        ? "CANCEL_REQUESTED"
                        : cancelled >= orderItem.getQuantity() ? "CANCELLED" : "PROCESSING");
            }
            recordEvent(afterSalesCase, actor, "CANCELLATION_APPROVED", previousStatus, afterSalesCase.getStatus(), note);
            refreshOrderStatus(afterSalesCase.getOrder());
            prepareRefund(afterSalesCase, actor);
        } else if ("RETURN".equals(upper(afterSalesCase.getCaseType()))) {
            afterSalesCase.setStatus("APPROVED");
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            caseRepository.save(afterSalesCase);
            recordEvent(afterSalesCase, actor, "RETURN_APPROVED", previousStatus, afterSalesCase.getStatus(), note);
        } else {
            throw new IllegalStateException("Unsupported after-sales request type.");
        }
        return toDto(afterSalesCase);
    }

    @Transactional
    public AfterSalesCaseDto receiveReturn(Long sellerId, Long caseId, User actor, AfterSalesActionDto action) {
        AfterSalesCase afterSalesCase = getSellerCase(sellerId, caseId);
        if (!"RETURN".equals(upper(afterSalesCase.getCaseType())) || !"APPROVED".equals(upper(afterSalesCase.getStatus()))) {
            throw new IllegalArgumentException("Only approved returns can be marked as received.");
        }
        if (action.getRestock() == null) {
            throw new IllegalArgumentException("Specify whether the returned item is suitable for restocking.");
        }
        String previousStatus = afterSalesCase.getStatus();
        afterSalesCase.setStatus("RETURN_RECEIVED");
        afterSalesCase.setSellerNote(trimToNull(action.getNote()));
        afterSalesCase.setUpdatedAt(LocalDateTime.now());
        caseRepository.save(afterSalesCase);

        for (AfterSalesCaseItem item : afterSalesCase.getItems()) {
            item.setRestocked(action.getRestock());
            if (action.getRestock()) {
                incrementStock(item, item.getQuantity());
            }
            OrderItem orderItem = item.getOrderItem();
            orderItem.setReturnedQuantity(orderItem.getReturnedQuantity() + item.getQuantity());
            orderItem.setFulfillmentStatus(orderItem.getReturnedQuantity()
                    >= orderItem.getQuantity() - orderItem.getCancelledQuantity() ? "RETURNED" : "DELIVERED");
        }
        recordEvent(afterSalesCase, actor, "RETURN_RECEIVED", previousStatus, afterSalesCase.getStatus(), afterSalesCase.getSellerNote());
        refreshOrderStatus(afterSalesCase.getOrder());
        prepareRefund(afterSalesCase, actor);
        return toDto(afterSalesCase);
    }

    @Transactional
    public AfterSalesCaseDto recordCodRefund(Long sellerId, Long caseId, User actor, AfterSalesActionDto action) {
        AfterSalesCase afterSalesCase = getSellerCase(sellerId, caseId);
        Refund refund = refundRepository.findByAfterSalesCase_Id(caseId)
                .orElseThrow(() -> new IllegalArgumentException("No refund is due for this request."));
        if (!"COD".equals(refund.getPaymentMethod())) {
            throw new IllegalArgumentException("This refund is not a cash-on-delivery refund.");
        }
        if (!"PENDING".equals(upper(refund.getStatus())) && !"FAILED".equals(upper(refund.getStatus()))) {
            throw new IllegalArgumentException("This COD refund has already been recorded.");
        }
        String reference = trimToNull(action.getRefundReference());
        if (reference == null) {
            throw new IllegalArgumentException("Enter the cash refund transaction or receipt reference.");
        }
        refund.setExternalReference(reference);
        refund.setStatus("COMPLETED");
        refund.setUpdatedAt(LocalDateTime.now());
        refund.setCompletedAt(LocalDateTime.now());
        refundRepository.save(refund);
        String previousStatus = afterSalesCase.getStatus();
        afterSalesCase.setStatus("REFUNDED");
        afterSalesCase.setUpdatedAt(LocalDateTime.now());
        caseRepository.save(afterSalesCase);
        recordEvent(afterSalesCase, actor, "COD_REFUND_RECORDED", previousStatus, afterSalesCase.getStatus(), reference);
        updateOrderPaymentStatus(afterSalesCase.getOrder());
        return toDto(afterSalesCase);
    }

    @Transactional
    public AfterSalesCaseDto retryRefund(Long sellerId, Long caseId, User actor) {
        AfterSalesCase afterSalesCase = getSellerCase(sellerId, caseId);
        Refund refund = refundRepository.findByAfterSalesCase_Id(caseId)
                .orElseThrow(() -> new IllegalArgumentException("No refund is due for this request."));
        if (!"RAZORPAY".equals(refund.getPaymentMethod()) || !"FAILED".equals(upper(refund.getStatus()))) {
            throw new IllegalArgumentException("Only failed online refunds can be retried.");
        }
        executeOnlineRefund(afterSalesCase, refund, actor);
        return toDto(afterSalesCase);
    }

    @Transactional
    public AfterSalesCaseDto acknowledgeRefund(Long customerId, Long caseId) {
        AfterSalesCase afterSalesCase = caseRepository.findByIdAndCustomer_Id(caseId, customerId)
                .orElseThrow(() -> new AccessDeniedException("After-sales request not found for this account."));
        Refund refund = refundRepository.findByAfterSalesCase_Id(caseId)
                .orElseThrow(() -> new IllegalArgumentException("There is no refund to acknowledge."));
        if (!"COMPLETED".equals(upper(refund.getStatus()))) {
            throw new IllegalStateException("The seller or payment provider has not completed this refund yet.");
        }
        if (refund.getAcknowledgedAt() == null) {
            refund.setAcknowledgedAt(LocalDateTime.now());
            refund.setUpdatedAt(LocalDateTime.now());
            refundRepository.save(refund);
            String previousStatus = afterSalesCase.getStatus();
            afterSalesCase.setStatus("COMPLETED");
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            caseRepository.save(afterSalesCase);
            User actor = userRepository.findById(customerId).orElseThrow();
            recordEvent(afterSalesCase, actor, "REFUND_ACKNOWLEDGED", previousStatus, afterSalesCase.getStatus(), null);
        }
        return toDto(afterSalesCase);
    }

    @Transactional
    public void handleRefundWebhook(String providerEventId, String eventType, String providerRefundId) {
        if (providerEventId == null || providerEventId.isBlank() || providerRefundId == null || providerRefundId.isBlank()) {
            throw new IllegalArgumentException("Razorpay refund webhook is missing its event or refund identifier.");
        }
        if (webhookEventRepository.existsByProviderEventId(providerEventId)) {
            return;
        }
        RefundWebhookEvent event = new RefundWebhookEvent();
        event.setProviderEventId(providerEventId);
        event.setEventType(eventType);
        event.setProcessedAt(LocalDateTime.now());
        webhookEventRepository.save(event);

        Refund refund = refundRepository.findByProviderRefundId(providerRefundId)
                .orElseThrow(() -> new IllegalArgumentException("The refund referenced by the webhook was not found."));
        String type = eventType == null ? "" : eventType.toLowerCase(Locale.ROOT);
        if ("refund.processed".equals(type)) {
            finishOnlineRefund(refund, true, null);
        } else if ("refund.failed".equals(type)) {
            finishOnlineRefund(refund, false, "Razorpay reported that the refund failed.");
        }
    }

    @Transactional(readOnly = true)
    public List<AfterSalesCaseDto> getAllCases() {
        return caseRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toDto)
                .toList();
    }

    private AfterSalesCase getSellerCase(Long sellerId, Long caseId) {
        return caseRepository.findByIdAndSeller_Id(caseId, sellerId)
                .orElseThrow(() -> new AccessDeniedException("After-sales request not found for this store."));
    }

    private void prepareRefund(AfterSalesCase afterSalesCase, User actor) {
        double amount = calculateRefundAmount(afterSalesCase);
        boolean collected = isCod(afterSalesCase.getOrder().getPaymentMethod())
                ? afterSalesCase.getItems().stream().allMatch(item -> Boolean.TRUE.equals(item.getOrderItem().getPaymentCollected()))
                : isOrderPaid(afterSalesCase.getOrder());
        Refund refund = new Refund();
        refund.setAfterSalesCase(afterSalesCase);
        refund.setAmount(amount);
        refund.setCurrency("INR");
        refund.setCreatedAt(LocalDateTime.now());
        refund.setUpdatedAt(LocalDateTime.now());
        if (amount <= 0.0 || !collected) {
            String previousStatus = afterSalesCase.getStatus();
            refund.setPaymentMethod("NONE");
            refund.setStatus("NOT_REQUIRED");
            refund.setCompletedAt(LocalDateTime.now());
            afterSalesCase.setStatus("COMPLETED");
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            afterSalesCase.setRefund(refund);
            refundRepository.save(refund);
            recordEvent(afterSalesCase, actor, "NO_REFUND_DUE", previousStatus, "COMPLETED", null);
            return;
        }

        if (isCod(afterSalesCase.getOrder().getPaymentMethod())) {
            refund.setPaymentMethod("COD");
            refund.setStatus("PENDING");
            afterSalesCase.setStatus("REFUND_PENDING");
            afterSalesCase.setRefund(refund);
            refundRepository.save(refund);
            afterSalesCase.setUpdatedAt(LocalDateTime.now());
            caseRepository.save(afterSalesCase);
            recordEvent(afterSalesCase, actor, "COD_REFUND_PENDING", "APPROVED", afterSalesCase.getStatus(), null);
            return;
        }

        refund.setPaymentMethod("RAZORPAY");
        refund.setStatus("PROCESSING");
        afterSalesCase.setStatus("REFUND_PENDING");
        afterSalesCase.setUpdatedAt(LocalDateTime.now());
        afterSalesCase.setRefund(refund);
        refundRepository.save(refund);
        caseRepository.save(afterSalesCase);
        executeOnlineRefund(afterSalesCase, refund, actor);
    }

    private void executeOnlineRefund(AfterSalesCase afterSalesCase, Refund refund, User actor) {
        try {
            Map<String, Object> response = razorpayService.createRefund(
                    afterSalesCase.getOrder().getRazorpayPaymentId(),
                    refund.getAmount(),
                    "EDK-AS-" + afterSalesCase.getId());
            if (response == null || response.get("id") == null) {
                throw new IllegalStateException("Razorpay did not return a refund ID.");
            }
            refund.setProviderRefundId(response.get("id").toString());
            String status = Objects.toString(response.get("status"), "pending").toLowerCase(Locale.ROOT);
            boolean completed = "processed".equals(status);
            refund.setStatus(completed ? "COMPLETED" : "PROCESSING");
            refund.setFailureReason(null);
            refund.setUpdatedAt(LocalDateTime.now());
            if (completed) {
                refund.setCompletedAt(LocalDateTime.now());
                afterSalesCase.setStatus("REFUNDED");
                afterSalesCase.setUpdatedAt(LocalDateTime.now());
                caseRepository.save(afterSalesCase);
                updateOrderPaymentStatus(afterSalesCase.getOrder());
                recordEvent(afterSalesCase, actor, "ONLINE_REFUND_COMPLETED", "REFUND_PENDING", "REFUNDED", null);
            } else {
                recordEvent(afterSalesCase, actor, "ONLINE_REFUND_PROCESSING", "REFUND_PENDING", "REFUND_PENDING", null);
            }
        } catch (RuntimeException ex) {
            refund.setStatus("FAILED");
            refund.setFailureReason(trimToLength(ex.getMessage(), 500));
            refund.setUpdatedAt(LocalDateTime.now());
            recordEvent(afterSalesCase, actor, "ONLINE_REFUND_FAILED", "REFUND_PENDING", "REFUND_PENDING", refund.getFailureReason());
        }
        refundRepository.save(refund);
    }

    private void finishOnlineRefund(Refund refund, boolean succeeded, String failureReason) {
        if ("COMPLETED".equals(upper(refund.getStatus())) && succeeded) {
            return;
        }
        AfterSalesCase afterSalesCase = refund.getAfterSalesCase();
        String previousStatus = afterSalesCase.getStatus();
        refund.setUpdatedAt(LocalDateTime.now());
        if (succeeded) {
            refund.setStatus("COMPLETED");
            refund.setFailureReason(null);
            refund.setCompletedAt(LocalDateTime.now());
            afterSalesCase.setStatus("REFUNDED");
        } else {
            refund.setStatus("FAILED");
            refund.setFailureReason(failureReason);
            afterSalesCase.setStatus("REFUND_PENDING");
        }
        afterSalesCase.setUpdatedAt(LocalDateTime.now());
        refundRepository.save(refund);
        caseRepository.save(afterSalesCase);
        recordEvent(afterSalesCase, null, succeeded ? "ONLINE_REFUND_COMPLETED" : "ONLINE_REFUND_FAILED",
                previousStatus, afterSalesCase.getStatus(), failureReason);
        if (succeeded) {
            updateOrderPaymentStatus(afterSalesCase.getOrder());
        }
    }

    private double calculateRefundAmount(AfterSalesCase afterSalesCase) {
        double total = 0.0;
        for (AfterSalesCaseItem item : afterSalesCase.getItems()) {
            OrderItem orderItem = item.getOrderItem();
            double lineTotal = orderItem.getLineTotal() != null
                    ? orderItem.getLineTotal()
                    : orderItem.getPrice() * orderItem.getQuantity();
            total += Math.round(lineTotal * item.getQuantity() / orderItem.getQuantity() * 100.0) / 100.0;
        }
        return Math.round(total * 100.0) / 100.0;
    }

    private void incrementStock(AfterSalesCaseItem item, int quantity) {
        Product product = item.getOrderItem().getProduct();
        if (product == null) {
            throw new IllegalStateException("Cannot restock an item because its product record is missing.");
        }
        product.setStock(product.getStock() + quantity);
        if (product.getStock() == 0) {
            product.setStatus("OUT_OF_STOCK");
        } else if ("OUT_OF_STOCK".equalsIgnoreCase(product.getStatus())) {
            product.setStatus("ACTIVE");
        }
        product.setUpdatedAt(LocalDateTime.now());
        productRepository.save(product);
        if (catalogCacheService != null) {
            catalogCacheService.evictProductAndCatalog(product.getId());
        }
    }

    private void refreshOrderStatus(Order order) {
        List<String> statuses = order.getOrderItem().stream()
                .map(item -> upper(item.getFulfillmentStatus()))
                .toList();
        if (statuses.stream().allMatch(status -> "CANCELLED".equals(status) || "RETURNED".equals(status))) {
            order.setStatus(statuses.stream().allMatch("CANCELLED"::equals) ? "CANCELLED" : "RETURNED");
        } else if (statuses.stream().allMatch(status -> "DELIVERED".equals(status)
                || "RETURNED".equals(status) || "CANCELLED".equals(status))) {
            order.setStatus("DELIVERED");
        } else if (statuses.stream().anyMatch("SHIPPED"::equals)) {
            order.setStatus("SHIPPED");
        } else {
            order.setStatus("PROCESSING");
        }
        orderRepository.save(order);
    }

    private void updateOrderPaymentStatus(Order order) {
        double refunded = Optional.ofNullable(refundRepository.sumCompletedForOrder(order.getId())).orElse(0.0);
        double paidAmount = isCod(order.getPaymentMethod())
                ? OrderPaymentAmounts.collectedCashOnDeliveryAmount(order)
                : order.getTotalAmount();
        if (refunded <= 0.0 || paidAmount <= 0.0) {
            return;
        }
        order.setPaymentStatus(refunded + 0.009 >= paidAmount ? "REFUNDED" : "PARTIALLY_REFUNDED");
        orderRepository.save(order);
    }

    private boolean isOrderPaid(Order order) {
        String status = upper(order.getPaymentStatus());
        return "PAID".equals(status) || "PARTIALLY_REFUNDED".equals(status);
    }

    private void recordEvent(AfterSalesCase afterSalesCase, User actor, String action, String previousStatus, String newStatus, String note) {
        AfterSalesEvent event = new AfterSalesEvent();
        event.setAfterSalesCase(afterSalesCase);
        event.setActor(actor);
        event.setAction(action);
        event.setPreviousStatus(previousStatus);
        event.setNewStatus(newStatus);
        event.setNote(trimToLength(note, 512));
        event.setCreatedAt(LocalDateTime.now());
        eventRepository.save(event);
    }

    private AfterSalesCaseDto toDto(AfterSalesCase afterSalesCase) {
        AfterSalesCaseDto dto = new AfterSalesCaseDto();
        dto.setId(afterSalesCase.getId());
        dto.setOrderNo(afterSalesCase.getOrder().getOrderNo());
        dto.setCaseType(afterSalesCase.getCaseType());
        dto.setStatus(afterSalesCase.getStatus());
        dto.setReasonCode(afterSalesCase.getReasonCode());
        dto.setCustomerNote(afterSalesCase.getCustomerNote());
        dto.setSellerNote(afterSalesCase.getSellerNote());
        dto.setSellerName(afterSalesCase.getSeller().getBusinessName());
        dto.setCreatedAt(afterSalesCase.getCreatedAt());
        List<AfterSalesCaseDto.ItemDto> items = new ArrayList<>();
        for (AfterSalesCaseItem caseItem : afterSalesCase.getItems()) {
            AfterSalesCaseDto.ItemDto item = new AfterSalesCaseDto.ItemDto();
            OrderItem orderItem = caseItem.getOrderItem();
            item.setOrderItemId(orderItem.getId());
            item.setName(orderItem.getName());
            item.setQuantity(caseItem.getQuantity());
            double lineTotal = orderItem.getLineTotal() != null
                    ? orderItem.getLineTotal()
                    : orderItem.getPrice() * orderItem.getQuantity();
            item.setAmount(Math.round(lineTotal * caseItem.getQuantity() / orderItem.getQuantity() * 100.0) / 100.0);
            item.setRestocked(caseItem.getRestocked());
            items.add(item);
        }
        dto.setItems(items);
        Refund refund = afterSalesCase.getRefund();
        if (refund != null) {
            AfterSalesCaseDto.RefundDto refundDto = new AfterSalesCaseDto.RefundDto();
            refundDto.setAmount(refund.getAmount());
            refundDto.setCurrency(refund.getCurrency());
            refundDto.setPaymentMethod(refund.getPaymentMethod());
            refundDto.setStatus(refund.getStatus());
            refundDto.setReference(refund.getExternalReference() != null
                    ? refund.getExternalReference() : refund.getProviderRefundId());
            refundDto.setCompletedAt(refund.getCompletedAt());
            refundDto.setAcknowledgedAt(refund.getAcknowledgedAt());
            dto.setRefund(refundDto);
        }
        return dto;
    }

    private String normalizeType(String type) {
        String normalized = upper(type);
        if (!"CANCELLATION".equals(normalized) && !"RETURN".equals(normalized)) {
            throw new IllegalArgumentException("Request type must be CANCELLATION or RETURN.");
        }
        return normalized;
    }

    private static boolean isCod(String paymentMethod) {
        return paymentMethod != null && (paymentMethod.toUpperCase(Locale.ROOT).contains("COD")
                || paymentMethod.toLowerCase(Locale.ROOT).contains("cash on delivery"));
    }

    private static String upper(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private static String trimToLength(String value, int maxLength) {
        String trimmed = trimToNull(value);
        return trimmed == null || trimmed.length() <= maxLength ? trimmed : trimmed.substring(0, maxLength);
    }

    private static class RequestedItem {
        private final OrderItem orderItem;
        private final int quantity;

        private RequestedItem(OrderItem orderItem, int quantity) {
            this.orderItem = orderItem;
            this.quantity = quantity;
        }
    }
}
