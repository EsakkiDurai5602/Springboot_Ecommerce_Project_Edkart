package com.edcode.edkart.services;

import com.edcode.edkart.dto.OrderCreated;
import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.PaymentAttempt;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class RazorpayService {

    @Value("${razorpay.key-id:}")
    private String keyId;

    @Value("${razorpay.key-secret:}")
    private String keySecret;

    @Value("${razorpay.webhook-secret:}")
    private String webhookSecret;

    @Value("${razorpay.enabled:true}")
    private boolean razorpayEnabled;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private OrderServices orderServices;

    @Autowired
    private PaymentAttemptService paymentAttemptService;

    public boolean isConfigured() {
        return razorpayEnabled
                && keyId != null && !keyId.isBlank()
                && keySecret != null && !keySecret.isBlank();
    }

    public boolean isTestMode() {
        return keyId == null || keyId.isBlank() || keyId.startsWith("rzp_test_");
    }

    public Map<String, Object> getPublicConfig() {
        Map<String, Object> config = new HashMap<>();
        config.put("enabled", isConfigured());
        config.put("testMode", isTestMode());
        // ONLY expose public keyId; NEVER expose keySecret
        config.put("keyId", isConfigured() ? keyId.trim() : null);
        return config;
    }

    /**
     * Recomputes exact order amount in INR strictly from MySQL product prices & stock.
     */
    public double calculateVerifiedTotalInr(OrderRequestDto request) {
        List<OrderItemDto> items = request.getResolvedItems();
        if (items == null || items.isEmpty()) {
            throw new RuntimeException("Cannot create payment order with empty cart");
        }

        double subtotal = 0.0;
        for (OrderItemDto itemDto : items) {
            Long productId = itemDto.getResolvedProductId();
            if (productId == null) {
                throw new RuntimeException("Product ID is required for payment calculation");
            }
            Product product = productRepository.findById(productId)
                    .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));
            int qty = itemDto.getQuantity() != null && itemDto.getQuantity() > 0 ? itemDto.getQuantity() : 1;
            if (product.getStock() < qty) {
                throw new RuntimeException(String.format("Insufficient stock for '%s'. Available: %d",
                        product.getName(), product.getStock()));
            }
            subtotal += product.getPrice() * qty;
        }

        double tax = Math.round(subtotal * 0.05 * 100.0) / 100.0;
        double shipping = subtotal > 1000.0 || subtotal == 0.0 ? 0.0 : 99.0;
        double discount = request.getDiscount() != null && request.getDiscount() > 0 ? request.getDiscount() : 0.0;
        return Math.max(1.0, Math.round((subtotal + tax + shipping - discount) * 100.0) / 100.0);
    }

    public Map<String, Object> createRazorpayOrder(User user, OrderRequestDto request) {
        if (user == null || user.getId() == null) {
            throw new RuntimeException("An authenticated account is required to start checkout.");
        }
        if (!isConfigured()) {
            throw new RuntimeException("Razorpay credentials are not configured in .env (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).");
        }

        double verifiedTotalInr = calculateVerifiedTotalInr(request);
        long amountPaise = Math.round(verifiedTotalInr * 100);

        String authRaw = keyId.trim() + ":" + keySecret.trim();
        String basicAuth = "Basic " + Base64.getEncoder().encodeToString(authRaw.getBytes(StandardCharsets.UTF_8));

        Map<String, Object> body = Map.of(
                "amount", amountPaise,
                "currency", "INR",
                "receipt", "edk_rcpt_" + UUID.randomUUID().toString().substring(0, 10),
                "payment_capture", 1
        );

        try {
            RestClient client = RestClient.create();
            Map<String, Object> rzpOrder = client.post()
                    .uri("https://api.razorpay.com/v1/orders")
                    .header(HttpHeaders.AUTHORIZATION, basicAuth)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (rzpOrder == null || rzpOrder.get("id") == null) {
                throw new RuntimeException("Razorpay did not return an order ID.");
            }
            String razorpayOrderId = rzpOrder.get("id").toString();
            paymentAttemptService.createPendingAttempt(user, razorpayOrderId, amountPaise, request);

            Map<String, Object> response = new HashMap<>();
            response.put("razorpayOrderId", razorpayOrderId);
            response.put("amountPaise", amountPaise);
            response.put("amountInr", verifiedTotalInr);
            response.put("currency", "INR");
            response.put("keyId", keyId.trim());
            response.put("testMode", isTestMode());
            return response;
        } catch (Exception ex) {
            throw new RuntimeException("Razorpay order creation failed: " + ex.getMessage());
        }
    }

    @Transactional
    public OrderCreated verifyPaymentAndCreateOrder(
            User user,
            String razorpayOrderId,
            String razorpayPaymentId,
            String razorpaySignature,
            OrderRequestDto orderRequest) {

        if (!isConfigured()) {
            throw new RuntimeException("Razorpay credentials are not configured on the server.");
        }
        if (razorpayOrderId == null || razorpayPaymentId == null || razorpaySignature == null) {
            throw new RuntimeException("Razorpay payment verification fields are required.");
        }

        boolean valid = verifyHmacSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret.trim());
        if (!valid) {
            throw new RuntimeException("Signature verification failed: Razorpay payment is not authentic.");
        }

        PaymentAttempt attempt = paymentAttemptService.findOwnedAttempt(razorpayOrderId, user.getId());
        if ("PAID".equals(attempt.getStatus()) && attempt.getOrderNo() != null) {
            return new OrderCreated(attempt.getOrderNo());
        }
        if (orderRequest == null) {
            throw new RuntimeException("Checkout details are required to complete the order.");
        }
        long verifiedAmountPaise = Math.round(calculateVerifiedTotalInr(orderRequest) * 100);
        paymentAttemptService.validateCheckoutMatches(attempt, orderRequest, verifiedAmountPaise);

        orderRequest.setRazorpayOrderId(razorpayOrderId);
        orderRequest.setRazorpayPaymentId(razorpayPaymentId);
        orderRequest.setPaymentMethod(isTestMode() ? "Razorpay (Test Mode)" : "Razorpay Online");

        OrderCreated created = orderServices.processVerifiedPayment(user, orderRequest);
        paymentAttemptService.markPaid(attempt, razorpayPaymentId, created.getOrderNo());
        return created;
    }

    public void recordFailedPayment(
            User user,
            String razorpayOrderId,
            String razorpayPaymentId,
            String failureCode,
            String failureDescription) {
        paymentAttemptService.markFailed(
                user, razorpayOrderId, razorpayPaymentId, failureCode, failureDescription);
    }

    public boolean verifyHmacSignature(String orderId, String paymentId, String providedSignature, String secret) {
        try {
            String payload = orderId + "|" + paymentId;
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKey = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKey);
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));

            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return MessageDigest.isEqual(
                    hex.toString().getBytes(StandardCharsets.UTF_8),
                    providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception e) {
            return false;
        }
    }

    public Map<String, Object> createRefund(String paymentId, double amountInr, String caseReference) {
        if (!isConfigured()) {
        throw new IllegalStateException("Razorpay is not configured; refund remains pending.");
        }
        if (paymentId == null || paymentId.isBlank()) {
        throw new IllegalArgumentException("The original Razorpay payment ID is missing.");
        }

        String authRaw = keyId.trim() + ":" + keySecret.trim();
        String basicAuth = "Basic " + Base64.getEncoder().encodeToString(authRaw.getBytes(StandardCharsets.UTF_8));
        Map<String, Object> body = Map.of(
            "amount", Math.round(amountInr * 100.0),
            "speed", "normal",
            "receipt", caseReference,
            "notes", Map.of("after_sales_case", caseReference)
        );

        return RestClient.create().post()
            .uri("https://api.razorpay.com/v1/payments/{paymentId}/refund", paymentId)
            .header(HttpHeaders.AUTHORIZATION, basicAuth)
            .header("X-Refund-Idempotency", "edkart-refund-" + caseReference)
            .contentType(MediaType.APPLICATION_JSON)
            .body(body)
            .retrieve()
            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
    }

    public boolean verifyRefundWebhookSignature(String rawBody, String providedSignature) {
        if (webhookSecret == null || webhookSecret.isBlank()
            || rawBody == null || providedSignature == null || providedSignature.isBlank()) {
        return false;
        }
        try {
        Mac mac = Mac.getInstance("HmacSHA256");
        SecretKeySpec secretKey = new SecretKeySpec(webhookSecret.trim().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        mac.init(secretKey);
        byte[] digest = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            hex.append(String.format("%02x", b));
        }
        return MessageDigest.isEqual(
                hex.toString().getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
        return false;
        }
    }
}
