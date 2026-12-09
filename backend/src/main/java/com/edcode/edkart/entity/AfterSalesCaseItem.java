package com.edcode.edkart.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "after_sales_case_items")
public class AfterSalesCaseItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "after_sales_case_id", nullable = false)
    private AfterSalesCase afterSalesCase;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_item_id", nullable = false)
    private OrderItem orderItem;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false)
    private Boolean restocked = false;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public AfterSalesCase getAfterSalesCase() { return afterSalesCase; }
    public void setAfterSalesCase(AfterSalesCase afterSalesCase) { this.afterSalesCase = afterSalesCase; }
    public OrderItem getOrderItem() { return orderItem; }
    public void setOrderItem(OrderItem orderItem) { this.orderItem = orderItem; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Boolean getRestocked() { return restocked; }
    public void setRestocked(Boolean restocked) { this.restocked = restocked; }
}
