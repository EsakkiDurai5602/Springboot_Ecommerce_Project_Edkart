package com.edcode.edkart.dto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public class AfterSalesCaseDto {
    private Long id;
    private String orderNo;
    private String caseType;
    private String status;
    private String reasonCode;
    private String customerNote;
    private String sellerNote;
    private String sellerName;
    private LocalDateTime createdAt;
    private List<ItemDto> items = new ArrayList<>();
    private RefundDto refund;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getOrderNo() { return orderNo; }
    public void setOrderNo(String orderNo) { this.orderNo = orderNo; }
    public String getCaseType() { return caseType; }
    public void setCaseType(String caseType) { this.caseType = caseType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getReasonCode() { return reasonCode; }
    public void setReasonCode(String reasonCode) { this.reasonCode = reasonCode; }
    public String getCustomerNote() { return customerNote; }
    public void setCustomerNote(String customerNote) { this.customerNote = customerNote; }
    public String getSellerNote() { return sellerNote; }
    public void setSellerNote(String sellerNote) { this.sellerNote = sellerNote; }
    public String getSellerName() { return sellerName; }
    public void setSellerName(String sellerName) { this.sellerName = sellerName; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public List<ItemDto> getItems() { return items; }
    public void setItems(List<ItemDto> items) { this.items = items; }
    public RefundDto getRefund() { return refund; }
    public void setRefund(RefundDto refund) { this.refund = refund; }

    public static class ItemDto {
        private Long orderItemId;
        private String name;
        private Integer quantity;
        private Double amount;
        private Boolean restocked;

        public Long getOrderItemId() { return orderItemId; }
        public void setOrderItemId(Long orderItemId) { this.orderItemId = orderItemId; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }
        public Double getAmount() { return amount; }
        public void setAmount(Double amount) { this.amount = amount; }
        public Boolean getRestocked() { return restocked; }
        public void setRestocked(Boolean restocked) { this.restocked = restocked; }
    }

    public static class RefundDto {
        private Double amount;
        private String currency;
        private String paymentMethod;
        private String status;
        private String reference;
        private LocalDateTime completedAt;
        private LocalDateTime acknowledgedAt;

        public Double getAmount() { return amount; }
        public void setAmount(Double amount) { this.amount = amount; }
        public String getCurrency() { return currency; }
        public void setCurrency(String currency) { this.currency = currency; }
        public String getPaymentMethod() { return paymentMethod; }
        public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
        public String getStatus() { return status; }
        public void setStatus(String status) { this.status = status; }
        public String getReference() { return reference; }
        public void setReference(String reference) { this.reference = reference; }
        public LocalDateTime getCompletedAt() { return completedAt; }
        public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
        public LocalDateTime getAcknowledgedAt() { return acknowledgedAt; }
        public void setAcknowledgedAt(LocalDateTime acknowledgedAt) { this.acknowledgedAt = acknowledgedAt; }
    }
}
