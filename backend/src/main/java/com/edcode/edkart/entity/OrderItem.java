package com.edcode.edkart.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
public class OrderItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private Integer quantity;
    private String image;
    private Double price;
    private Double costPrice;
    private Double lineTotal;
    private String fulfillmentStatus = "PROCESSING";
    private LocalDateTime deliveredAt;
    private Boolean paymentCollected = false;
    private Integer cancelledQuantity = 0;
    private Integer returnedQuantity = 0;

    @ManyToOne
    @JoinColumn(name = "product_id")
    @JsonIgnore
    private Product product;

    public OrderItem() {

    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Double getPrice() {
        return price;
    }

    public void setPrice(Double price) {
        this.price = price;
    }

    @JsonIgnore
    public Double getCostPrice() {
        return costPrice;
    }

    public void setCostPrice(Double costPrice) {
        this.costPrice = costPrice;
    }

    public Double getLineTotal() {
        return lineTotal;
    }

    public void setLineTotal(Double lineTotal) {
        this.lineTotal = lineTotal;
    }

    public String getFulfillmentStatus() {
        return fulfillmentStatus;
    }

    public void setFulfillmentStatus(String fulfillmentStatus) {
        this.fulfillmentStatus = fulfillmentStatus;
    }

    public LocalDateTime getDeliveredAt() {
        return deliveredAt;
    }

    public void setDeliveredAt(LocalDateTime deliveredAt) {
        this.deliveredAt = deliveredAt;
    }

    public Boolean getPaymentCollected() {
        return paymentCollected;
    }

    public void setPaymentCollected(Boolean paymentCollected) {
        this.paymentCollected = paymentCollected;
    }

    public Integer getCancelledQuantity() {
        return cancelledQuantity == null ? 0 : cancelledQuantity;
    }

    public void setCancelledQuantity(Integer cancelledQuantity) {
        this.cancelledQuantity = cancelledQuantity;
    }

    public Integer getReturnedQuantity() {
        return returnedQuantity == null ? 0 : returnedQuantity;
    }

    public void setReturnedQuantity(Integer returnedQuantity) {
        this.returnedQuantity = returnedQuantity;
    }

    @JsonProperty("fulfillableQuantity")
    public Integer getFulfillableQuantity() {
        return Math.max(0, quantity - getCancelledQuantity());
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }

    public String getImage() {
        return image;
    }

    public void setImage(String image) {
        this.image = image;
    }

    public Product getProduct() {
        return product;
    }

    public void setProduct(Product product) {
        this.product = product;
    }

    @JsonProperty("productId")
    public Long getProductId() {
        return product != null ? product.getId() : null;
    }

    @JsonProperty("sellerId")
    public Long getSellerId() {
        return (product != null && product.getSellerProfile() != null) ? product.getSellerProfile().getId() : null;
    }

    public OrderItem(Double price, String name, Integer quantity, String image, Product product) {
        this.price = price;
        this.name = name;
        this.quantity = quantity;
        this.image = image;
        this.product = product;
        this.costPrice = product != null ? product.getCostPrice() : null;
    }


}
