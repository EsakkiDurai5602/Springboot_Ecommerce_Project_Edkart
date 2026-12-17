package com.edcode.edkart.services;

import com.edcode.edkart.dto.AdminAnalyticsDto;
import com.edcode.edkart.dto.SellerAnalyticsDto;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.RefundRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class AdminAnalyticsService {
    @Autowired private SellerProfileRepository sellerProfileRepository;
    @Autowired private SellerService sellerService;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private RefundRepository refundRepository;

    @Transactional(readOnly = true)
    public AdminAnalyticsDto getPlatformAnalytics() {
        List<SellerProfile> sellers = sellerProfileRepository.findAll();
        List<Product> products = productRepository.findAll();
        AdminAnalyticsDto result = new AdminAnalyticsDto();
        double revenue = 0.0;
        double profit = 0.0;
        double inventoryValue = 0.0;
        int totalStock = 0;
        boolean profitComplete = true;
        boolean inventoryCostComplete = true;
        List<Map<String, Object>> sellerSummaries = new ArrayList<>();

        for (SellerProfile seller : sellers) {
            SellerAnalyticsDto analytics = sellerService.getSellerAnalytics(seller.getId(), "ALL_TIME");
            revenue += analytics.getTotalRevenue() == null ? 0.0 : analytics.getTotalRevenue();
            if (analytics.getGrossProfit() == null) {
                profitComplete = false;
            } else {
                profit += analytics.getGrossProfit();
            }
            Map<String, Object> summary = new HashMap<>();
            summary.put("sellerId", seller.getId());
            summary.put("businessName", seller.getBusinessName());
            summary.put("salesRevenue", analytics.getTotalRevenue());
            summary.put("grossProfit", analytics.getGrossProfit());
            summary.put("unitsSold", analytics.getTotalUnitsSold());
            summary.put("totalStock", analytics.getTotalStock());
            summary.put("inventoryValue", analytics.getInventoryValue());
            summary.put("costDataComplete", analytics.getCostDataComplete());
            sellerSummaries.add(summary);
        }

        for (Product product : products) {
            totalStock += product.getStock();
            if (product.getCostPrice() == null) {
                inventoryCostComplete = false;
            } else {
                inventoryValue += product.getCostPrice() * product.getStock();
            }
        }

        result.setSalesRevenue(round(revenue));
        result.setCompletedRefunds(round(refundRepository.sumAllCompleted()));
        result.setGrossProfit(profitComplete ? round(profit) : null);
        result.setCostDataComplete(profitComplete && inventoryCostComplete);
        result.setTotalOrders((int) orderRepository.count());
        result.setTotalProducts(products.size());
        result.setTotalStock(totalStock);
        result.setInventoryValue(inventoryCostComplete ? round(inventoryValue) : null);
        result.setSellers(sellerSummaries);
        return result;
    }

    private double round(Double value) {
        return Math.round((value == null ? 0.0 : value) * 100.0) / 100.0;
    }
}
