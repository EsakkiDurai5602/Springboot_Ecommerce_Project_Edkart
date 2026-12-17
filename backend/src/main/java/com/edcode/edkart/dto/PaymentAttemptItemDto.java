package com.edcode.edkart.dto;

public record PaymentAttemptItemDto(
        Long productId,
        String name,
        Integer quantity,
        Double unitPrice
) {
}
