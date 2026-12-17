package com.edcode.edkart.services;

import com.edcode.edkart.dto.OrderCreated;
import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.PaymentAttempt;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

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

    @Value("${razorpay.max-amount-inr:500000}")
    private double maxAmountInr;

    private static final double UPI_MAX_AMOUNT_INR = 100000.0;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private OrderServices orderServices;

    @Autowired
    private PaymentAttemptService paymentAttemptService;

    @Autowired
    private OrderPricingService orderPricingService;

    @Autowired
    private DiscountService discountService;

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
        config.put("maxOrderAmountInr", maxAmountInr);
        config.put("upiMaxAmountInr", UPI_MAX_AMOUNT_INR);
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
            double unitPrice = discountService.getEffectivePricing(product).effectivePrice();
            subtotal += unitPrice * qty;
        }

        OrderPricingService.PricingBreakdown pricing =
                orderPricingService.calculate(subtotal, request.getCouponCode());
        return Math.max(1.0, pricing.totalAmount());
    }

    public Map<String, Object> createRazorpayOrder(User user, OrderRequestDto request) {
        if (user == null || user.getId() == null) {
            throw new RuntimeException("An authenticated account is required to start checkout.");
        }
        if (!isConfigured()) {
            throw new RuntimeException("Razorpay credentials are not configured in .env (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).");
        }

        double verifiedTotalInr = calculateVerifiedTotalInr(request);
        if (maxAmountInr > 0 && verifiedTotalInr > maxAmountInr) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    String.format(
                            "Order total ₹%,.2f exceeds the single-transaction Razorpay limit of ₹%,.2f. " +
                            "Please split your purchase into smaller orders, reduce quantity, or select Cash on Delivery.",
                            verifiedTotalInr, maxAmountInr
                    )
            );
        }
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
            Map<String, Object> rzpOrder = postRazorpayOrder(basicAuth, body);

            if (rzpOrder == null || rzpOrder.get("id") == null) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Razorpay did not return an order ID. Please retry.");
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
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (RestClientResponseException ex) {
            throw translateRazorpayHttpError(ex, verifiedTotalInr);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Unable to reach Razorpay payment gateway right now. Please try again in a moment or choose Cash on Delivery.",
                    ex
            );
        } catch (Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Razorpay order creation failed. Please try again or choose Cash on Delivery.",
                    ex
            );
        }
    }

    protected Map<String, Object> postRazorpayOrder(String basicAuth, Map<String, Object> body) {
        return RestClient.create().post()
                .uri("https://api.razorpay.com/v1/orders")
                .header(HttpHeaders.AUTHORIZATION, basicAuth)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
    }

    public ResponseStatusException translateRazorpayHttpError(RestClientResponseException ex, double verifiedTotalInr) {
        String description = null;
        String code = null;
        try {
            String raw = ex.getResponseBodyAsString();
            if (raw != null && !raw.isBlank()) {
                JsonNode errNode = objectMapper.readTree(raw).path("error");
                if (!errNode.isMissingNode()) {
                    code = errNode.path("code").asText(null);
                    description = errNode.path("description").asText(null);
                }
            }
        } catch (Exception ignored) {
            // Fall back to HTTP status guidance below
        }

        if (ex.getStatusCode().value() == 401) {
            return new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Razorpay merchant credentials were rejected by the gateway. Please verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."
            );
        }

        if (description != null && !description.isBlank()) {
            String lower = description.toLowerCase();
            if (lower.contains("maximum") || lower.contains("exceeds") || lower.contains("amount")) {
                return new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        String.format(
                                "Razorpay declined ₹%,.2f: %s Split the order into smaller purchases, reduce quantity, or use Cash on Delivery.",
                                verifiedTotalInr, description
                        )
                );
            }
            return new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Razorpay payment error" + (code != null ? " (" + code + ")" : "") + ": " + description
            );
        }

        HttpStatus status = ex.getStatusCode().is5xxServerError() ? HttpStatus.BAD_GATEWAY : HttpStatus.BAD_REQUEST;
        return new ResponseStatusException(
                status,
                "Razorpay could not initiate this payment (HTTP " + ex.getStatusCode().value() + "). Please try again or use Cash on Delivery."
        );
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
