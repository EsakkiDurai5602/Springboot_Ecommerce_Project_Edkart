package com.edcode.edkart.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class AdminAnalyticsDto {
    private Double salesRevenue;
    private Double completedRefunds;
    private Double grossProfit;
    private Boolean costDataComplete;
    private Integer totalOrders;
    private Integer totalProducts;
    private Integer totalStock;
    private Double inventoryValue;
    private List<Map<String, Object>> sellers = new ArrayList<>();

    public Double getSalesRevenue() { return salesRevenue; }
    public void setSalesRevenue(Double salesRevenue) { this.salesRevenue = salesRevenue; }
    public Double getCompletedRefunds() { return completedRefunds; }
    public void setCompletedRefunds(Double completedRefunds) { this.completedRefunds = completedRefunds; }
    public Double getGrossProfit() { return grossProfit; }
    public void setGrossProfit(Double grossProfit) { this.grossProfit = grossProfit; }
    public Boolean getCostDataComplete() { return costDataComplete; }
    public void setCostDataComplete(Boolean costDataComplete) { this.costDataComplete = costDataComplete; }
    public Integer getTotalOrders() { return totalOrders; }
    public void setTotalOrders(Integer totalOrders) { this.totalOrders = totalOrders; }
    public Integer getTotalProducts() { return totalProducts; }
    public void setTotalProducts(Integer totalProducts) { this.totalProducts = totalProducts; }
    public Integer getTotalStock() { return totalStock; }
    public void setTotalStock(Integer totalStock) { this.totalStock = totalStock; }
    public Double getInventoryValue() { return inventoryValue; }
    public void setInventoryValue(Double inventoryValue) { this.inventoryValue = inventoryValue; }
    public List<Map<String, Object>> getSellers() { return sellers; }
    public void setSellers(List<Map<String, Object>> sellers) { this.sellers = sellers; }
}
