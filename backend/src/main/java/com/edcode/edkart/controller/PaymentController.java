package com.edcode.edkart.controller;

import com.edcode.edkart.dto.OrderCreated;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.dto.PaymentAttemptDto;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.PaymentAttemptService;
import com.edcode.edkart.services.RazorpayService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    @Autowired
    private RazorpayService razorpayService;

    @Autowired
    private PaymentAttemptService paymentAttemptService;

    public static class RazorpayFailureRequest {
        private String razorpayOrderId;
        private String razorpayPaymentId;
        private String errorCode;
        private String errorDescription;

        public String getRazorpayOrderId() { return razorpayOrderId; }
        public void setRazorpayOrderId(String razorpayOrderId) { this.razorpayOrderId = razorpayOrderId; }
        public String getRazorpayPaymentId() { return razorpayPaymentId; }
        public void setRazorpayPaymentId(String razorpayPaymentId) { this.razorpayPaymentId = razorpayPaymentId; }
        public String getErrorCode() { return errorCode; }
        public void setErrorCode(String errorCode) { this.errorCode = errorCode; }
        public String getErrorDescription() { return errorDescription; }
        public void setErrorDescription(String errorDescription) { this.errorDescription = errorDescription; }
    }

    public static class RazorpayVerifyRequest {
        private String razorpayOrderId;
        private String razorpayPaymentId;
        private String razorpaySignature;
        private OrderRequestDto orderRequest;

        public String getRazorpayOrderId() {
            return razorpayOrderId;
        }

        public void setRazorpayOrderId(String razorpayOrderId) {
            this.razorpayOrderId = razorpayOrderId;
        }

        public String getRazorpayPaymentId() {
            return razorpayPaymentId;
        }

        public void setRazorpayPaymentId(String razorpayPaymentId) {
            this.razorpayPaymentId = razorpayPaymentId;
        }

        public String getRazorpaySignature() {
            return razorpaySignature;
        }

        public void setRazorpaySignature(String razorpaySignature) {
            this.razorpaySignature = razorpaySignature;
        }

        public OrderRequestDto getOrderRequest() {
            return orderRequest;
        }

        public void setOrderRequest(OrderRequestDto orderRequest) {
            this.orderRequest = orderRequest;
        }
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getPaymentConfig() {
        return ResponseEntity.ok(razorpayService.getPublicConfig());
    }

    @PostMapping("/razorpay/create-order")
    public ResponseEntity<Map<String, Object>> createRazorpayOrder(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody OrderRequestDto request) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(razorpayService.createRazorpayOrder(principal.getUser(), request));
    }

    @PostMapping("/razorpay/failure")
    public ResponseEntity<Void> recordPaymentFailure(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody RazorpayFailureRequest failureRequest) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        razorpayService.recordFailedPayment(
                principal.getUser(),
                failureRequest.getRazorpayOrderId(),
                failureRequest.getRazorpayPaymentId(),
                failureRequest.getErrorCode(),
                failureRequest.getErrorDescription());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/razorpay/verify")
    public ResponseEntity<OrderCreated> verifyPayment(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @RequestBody RazorpayVerifyRequest verifyRequest) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        User user = principal.getUser();
        OrderCreated created = razorpayService.verifyPaymentAndCreateOrder(
                user,
                verifyRequest.getRazorpayOrderId(),
                verifyRequest.getRazorpayPaymentId(),
                verifyRequest.getRazorpaySignature(),
                verifyRequest.getOrderRequest()
        );
        return ResponseEntity.ok(created);
    }

    @GetMapping("/my-attempts")
    public ResponseEntity<List<PaymentAttemptDto>> getMyPaymentAttempts(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(paymentAttemptService.getAttemptsForUser(principal.getId()));
    }
}
