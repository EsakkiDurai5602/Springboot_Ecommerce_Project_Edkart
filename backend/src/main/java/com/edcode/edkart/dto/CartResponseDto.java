package com.edcode.edkart.dto;

import java.util.ArrayList;
import java.util.List;

public class CartResponseDto {
    private Long id;
    private Long userId;
    private List<CartItemResponseDto> items = new ArrayList<>();
    private Integer totalItems = 0;
    private Double subtotal = 0.0;

    public CartResponseDto() {
    }

    public CartResponseDto(Long id, Long userId, List<CartItemResponseDto> items, Integer totalItems, Double subtotal) {
        this.id = id;
        this.userId = userId;
        this.items = items;
        this.totalItems = totalItems;
        this.subtotal = subtotal;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public List<CartItemResponseDto> getItems() {
        return items;
    }

    public void setItems(List<CartItemResponseDto> items) {
        this.items = items;
    }

    public Integer getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(Integer totalItems) {
        this.totalItems = totalItems;
    }

    public Double getSubtotal() {
        return subtotal;
    }

    public void setSubtotal(Double subtotal) {
        this.subtotal = subtotal;
    }
}
