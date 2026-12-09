package com.edcode.edkart.dto;

import java.time.LocalDateTime;
import java.util.List;

public record PaymentAttemptDto(
        String razorpayOrderId,
        String status,
        double amountInr,
        String orderNo,
        String failureCode,
        String failureDescription,
        LocalDateTime createdAt,
        List<PaymentAttemptItemDto> items
) {
}
