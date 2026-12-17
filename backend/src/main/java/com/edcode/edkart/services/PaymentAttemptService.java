package com.edcode.edkart.services;

import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.dto.PaymentAttemptDto;
import com.edcode.edkart.dto.PaymentAttemptItemDto;
import com.edcode.edkart.entity.PaymentAttempt;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.PaymentAttemptRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class PaymentAttemptService {

    @Autowired
    private PaymentAttemptRepository paymentAttemptRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DiscountService discountService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Transactional
    public PaymentAttempt createPendingAttempt(
            User user,
            String razorpayOrderId,
            long amountPaise,
            OrderRequestDto request) {
        List<PaymentAttemptItemDto> items = createItemSnapshot(request);
        PaymentAttempt attempt = new PaymentAttempt();
        attempt.setUser(userRepository.getReferenceById(user.getId()));
        attempt.setRazorpayOrderId(razorpayOrderId);
        attempt.setStatus("PENDING");
        attempt.setAmountPaise(amountPaise);
        attempt.setItemsJson(serializeItems(items));
        attempt.setCreatedAt(LocalDateTime.now());
        attempt.setUpdatedAt(LocalDateTime.now());
        return paymentAttemptRepository.save(attempt);
    }

    @Transactional
    public void markFailed(
            User user,
            String razorpayOrderId,
            String razorpayPaymentId,
            String failureCode,
            String failureDescription) {
        PaymentAttempt attempt = findOwnedAttempt(razorpayOrderId, user.getId());
        if ("PAID".equals(attempt.getStatus())) {
            return;
        }
        attempt.setStatus("FAILED");
        attempt.setRazorpayPaymentId(razorpayPaymentId);
        attempt.setFailureCode(limit(failureCode, 128));
        attempt.setFailureDescription(limit(failureDescription, 500));
        attempt.setUpdatedAt(LocalDateTime.now());
        paymentAttemptRepository.save(attempt);
    }

    @Transactional(readOnly = true)
    public List<PaymentAttemptDto> getAttemptsForUser(Long userId) {
        return paymentAttemptRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public PaymentAttempt findOwnedAttempt(String razorpayOrderId, Long userId) {
        if (razorpayOrderId == null || razorpayOrderId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Razorpay order ID is required.");
        }
        return paymentAttemptRepository.findByRazorpayOrderIdAndUserId(razorpayOrderId, userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Payment attempt was not found for this account."));
    }

    public void validateCheckoutMatches(
            PaymentAttempt attempt,
            OrderRequestDto request,
            long verifiedAmountPaise) {
        if (request == null || verifiedAmountPaise != attempt.getAmountPaise()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Checkout details do not match the recorded payment amount.");
        }
        List<PaymentAttemptItemDto> verifiedItems = createItemSnapshot(request);
        if (!deserializeItems(attempt.getItemsJson()).equals(verifiedItems)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Checkout products or quantities changed after payment was started.");
        }
    }

    public void markPaid(PaymentAttempt attempt, String paymentId, String orderNo) {
        attempt.setStatus("PAID");
        attempt.setRazorpayPaymentId(paymentId);
        attempt.setOrderNo(orderNo);
        attempt.setFailureCode(null);
        attempt.setFailureDescription(null);
        attempt.setUpdatedAt(LocalDateTime.now());
        paymentAttemptRepository.save(attempt);
    }

    private List<PaymentAttemptItemDto> createItemSnapshot(OrderRequestDto request) {
        if (request == null || request.getResolvedItems().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot record an empty checkout.");
        }
        return request.getResolvedItems().stream().map(item -> {
            Long productId = item.getResolvedProductId();
            if (productId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product ID is required for checkout.");
            }
            Product product = productRepository.findById(productId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Product not found with ID: " + productId));
            int quantity = item.getQuantity() != null && item.getQuantity() > 0
                    ? item.getQuantity()
                    : 1;
            double effectivePrice = discountService.getEffectivePricing(product).effectivePrice();
            return new PaymentAttemptItemDto(product.getId(), product.getName(), quantity, effectivePrice);
        }).toList();
    }

    private String serializeItems(List<PaymentAttemptItemDto> items) {
        try {
            return objectMapper.writeValueAsString(items);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not save payment item details.", e);
        }
    }

    private List<PaymentAttemptItemDto> deserializeItems(String itemsJson) {
        try {
            return objectMapper.readValue(itemsJson, new TypeReference<>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read saved payment item details.", e);
        }
    }

    private PaymentAttemptDto toDto(PaymentAttempt attempt) {
        return new PaymentAttemptDto(
                attempt.getRazorpayOrderId(),
                attempt.getStatus(),
                attempt.getAmountPaise() / 100.0,
                attempt.getOrderNo(),
                attempt.getFailureCode(),
                attempt.getFailureDescription(),
                attempt.getCreatedAt(),
                deserializeItems(attempt.getItemsJson()));
    }

    private String limit(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }
}
