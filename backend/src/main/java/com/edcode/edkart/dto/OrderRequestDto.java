package com.edcode.edkart.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class OrderRequestDto {
    private List<OrderItemDto> items;
    private List<OrderItemDto> orderItemDto; // For backward compatibility with legacy calls
    private Map<String, Object> shippingAddress;
    private String email;
    private String paymentMethod;
    private Double totalAmount;
    private Double subtotal;
    private Double tax;
    private Double shippingFee;
    private Double discount;
    private String couponCode;
    private String razorpayOrderId;
    private String razorpayPaymentId;
    private Boolean selectedOnly;

    public OrderRequestDto() {
    }

    public List<OrderItemDto> getResolvedItems() {
        if (items != null && !items.isEmpty()) return items;
        if (orderItemDto != null && !orderItemDto.isEmpty()) return orderItemDto;
        return new ArrayList<>();
    }

    public List<OrderItemDto> getItems() {
        return items;
    }

    public void setItems(List<OrderItemDto> items) {
        this.items = items;
    }

    public List<OrderItemDto> getOrderItemDto() {
        return orderItemDto;
    }

    public void setOrderItemDto(List<OrderItemDto> orderItemDto) {
        this.orderItemDto = orderItemDto;
    }

    public Map<String, Object> getShippingAddress() {
        return shippingAddress;
    }

    public void setShippingAddress(Map<String, Object> shippingAddress) {
        this.shippingAddress = shippingAddress;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public Double getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(Double totalAmount) {
        this.totalAmount = totalAmount;
    }

    public Double getSubtotal() {
        return subtotal;
    }

    public void setSubtotal(Double subtotal) {
        this.subtotal = subtotal;
    }

    public Double getTax() {
        return tax;
    }

    public void setTax(Double tax) {
        this.tax = tax;
    }

    public Double getShippingFee() {
        return shippingFee;
    }

    public void setShippingFee(Double shippingFee) {
        this.shippingFee = shippingFee;
    }

    public Double getDiscount() {
        return discount;
    }

    public void setDiscount(Double discount) {
        this.discount = discount;
    }

    public String getCouponCode() {
        return couponCode;
    }

    public void setCouponCode(String couponCode) {
        this.couponCode = couponCode;
    }

    public String getRazorpayOrderId() {
        return razorpayOrderId;
    }

    public void setRazorpayOrderId(String razorpayOrderId) {
        this.razorpayOrderId = razorpayOrderId;
    }

    public String getRazorpayPaymentId() {
        return razorpayPaymentId;
    }

    public void setRazorpayPaymentId(String razorpayPaymentId) {
        this.razorpayPaymentId = razorpayPaymentId;
    }

    public Boolean getSelectedOnly() {
        return selectedOnly;
    }

    public void setSelectedOnly(Boolean selectedOnly) {
        this.selectedOnly = selectedOnly;
    }
}
