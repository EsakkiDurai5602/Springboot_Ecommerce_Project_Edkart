package com.edcode.edkart.services;

import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;

public final class OrderPaymentAmounts {

    private OrderPaymentAmounts() {
    }

    public static double collectedCashOnDeliveryAmount(Order order) {
        return order.getOrderItem().stream()
                .filter(item -> Boolean.TRUE.equals(item.getPaymentCollected()))
                .mapToDouble(OrderPaymentAmounts::collectedLineAmount)
                .sum();
    }

    private static double collectedLineAmount(OrderItem item) {
        int quantity = Math.max(item.getQuantity(), 1);
        int cancelledQuantity = Math.min(Math.max(item.getCancelledQuantity(), 0), quantity);
        double lineTotal = item.getLineTotal() != null
                ? item.getLineTotal()
                : item.getPrice() * quantity;
        return Math.round(lineTotal * (quantity - cancelledQuantity) / quantity * 100.0) / 100.0;
    }
}
