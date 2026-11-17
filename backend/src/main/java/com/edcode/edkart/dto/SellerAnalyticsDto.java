package com.edcode.edkart.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class SellerAnalyticsDto {
    private Long sellerId;
    private String businessName;
    private Double totalRevenue;
    private Integer totalOrders;
    private Integer totalUnitsSold;
    private Integer lowStockItemsCount;
    private String period;
    private List<Map<String, Object>> topProducts = new ArrayList<>();

    public SellerAnalyticsDto() {
    }

    public SellerAnalyticsDto(Long sellerId, String businessName, Double totalRevenue, Integer totalOrders, Integer totalUnitsSold, Integer lowStockItemsCount, String period, List<Map<String, Object>> topProducts) {
        this.sellerId = sellerId;
        this.businessName = businessName;
        this.totalRevenue = totalRevenue;
        this.totalOrders = totalOrders;
        this.totalUnitsSold = totalUnitsSold;
        this.lowStockItemsCount = lowStockItemsCount;
        this.period = period;
        this.topProducts = topProducts;
    }

    public Long getSellerId() {
        return sellerId;
    }

    public void setSellerId(Long sellerId) {
        this.sellerId = sellerId;
    }

    public String getBusinessName() {
        return businessName;
    }

    public void setBusinessName(String businessName) {
        this.businessName = businessName;
    }

    public Double getTotalRevenue() {
        return totalRevenue;
    }

    public void setTotalRevenue(Double totalRevenue) {
        this.totalRevenue = totalRevenue;
    }

    public Integer getTotalOrders() {
        return totalOrders;
    }

    public void setTotalOrders(Integer totalOrders) {
        this.totalOrders = totalOrders;
    }

    public Integer getTotalUnitsSold() {
        return totalUnitsSold;
    }

    public void setTotalUnitsSold(Integer totalUnitsSold) {
        this.totalUnitsSold = totalUnitsSold;
    }

    public Integer getLowStockItemsCount() {
        return lowStockItemsCount;
    }

    public void setLowStockItemsCount(Integer lowStockItemsCount) {
        this.lowStockItemsCount = lowStockItemsCount;
    }

    public String getPeriod() {
        return period;
    }

    public void setPeriod(String period) {
        this.period = period;
    }

    public List<Map<String, Object>> getTopProducts() {
        return topProducts;
    }

    public void setTopProducts(List<Map<String, Object>> topProducts) {
        this.topProducts = topProducts;
    }
}
