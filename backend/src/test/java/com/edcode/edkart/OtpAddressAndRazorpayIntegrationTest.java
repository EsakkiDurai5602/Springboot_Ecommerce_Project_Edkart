package com.edcode.edkart;

import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.services.EmailService;
import com.edcode.edkart.services.PaymentAttemptService;
import com.edcode.edkart.services.RazorpayService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class OtpAddressAndRazorpayIntegrationTest {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PaymentAttemptService paymentAttemptService;

    @Autowired
    private RazorpayService razorpayService;

    @MockitoBean
    private EmailService emailService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    @Test
    void testSignupWithOtpVerificationAndForgotPasswordReset() throws Exception {
        String newEmail = "esakkidurai5600+newsignup@gmail.com";

        // 1. Send Signup OTP
        mockMvc.perform(post("/api/auth/signup/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", newEmail))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendOtpEmail(eq(newEmail), otpCaptor.capture(), eq("SIGNUP"));
        String capturedSignupOtp = otpCaptor.getValue();
        assertEquals(6, capturedSignupOtp.length());

        // 2. Reject invalid OTP
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Test OTP User",
                                "email", newEmail,
                                "password", "SecurePass@123",
                                "otp", "000000"
                        ))))
                .andExpect(status().isBadRequest());

        // 3. Register with valid OTP
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Test OTP User",
                                "email", newEmail,
                                "password", "SecurePass@123",
                                "phone", "+91 90000 11111",
                                "otp", capturedSignupOtp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andExpect(jsonPath("$.user.email", is(newEmail)))
                .andExpect(jsonPath("$.user.emailVerified", is(true)));

        // 4. Forgot Password OTP Flow
        mockMvc.perform(post("/api/auth/forgot-password/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", newEmail))))
                .andExpect(status().isOk());

        ArgumentCaptor<String> resetOtpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendOtpEmail(eq(newEmail), resetOtpCaptor.capture(), eq("FORGOT_PASSWORD"));
        String capturedResetOtp = resetOtpCaptor.getValue();

        // Verify OTP check endpoint
        mockMvc.perform(post("/api/auth/forgot-password/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", newEmail,
                                "otp", capturedResetOtp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));

        // Reset password
        mockMvc.perform(post("/api/auth/forgot-password/reset")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", newEmail,
                                "otp", capturedResetOtp,
                                "newPassword", "UpdatedPass@999"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));

        // Old password fails, new password succeeds
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", newEmail,
                                "password", "SecurePass@123"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", newEmail,
                                "password", "UpdatedPass@999"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())));
    }

    @Test
    void testMultiAddressCrudAndCrossUserIsolation() throws Exception {
        // Login User 1 and User 2
        String token1 = loginAndGetToken("esakkidurai5600+user1@gmail.com", "Password@123");
        String token2 = loginAndGetToken("esakkidurai5600+user2@gmail.com", "Password@123");

        // User 1 adds a new Work address
        String createdJson = mockMvc.perform(post("/api/addresses")
                        .header("Authorization", "Bearer " + token1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "Work",
                                "fullName", "User 1 Office",
                                "phone", "+91 98765 43210",
                                "street", "Tower B, Tech Corridor",
                                "landmark", "Near Metro Station",
                                "city", "Bangalore",
                                "state", "Karnataka",
                                "pincode", "560103",
                                "default", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label", is("Work")))
                .andExpect(jsonPath("$.default", is(true)))
                .andReturn().getResponse().getContentAsString();

        Long addressId = objectMapper.readTree(createdJson).get("id").asLong();

        // User 1 edits address
        mockMvc.perform(put("/api/addresses/" + addressId)
                        .header("Authorization", "Bearer " + token1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "Office HQ",
                                "fullName", "User 1 Office",
                                "phone", "+91 98765 43210",
                                "street", "Tower C, Tech Corridor",
                                "city", "Bangalore",
                                "state", "Karnataka",
                                "pincode", "560103",
                                "default", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label", is("Office HQ")));

        // User 2 tries to edit or delete User 1's address -> Denied (404 non-disclosing)
        mockMvc.perform(delete("/api/addresses/" + addressId)
                        .header("Authorization", "Bearer " + token2))
                .andExpect(status().isNotFound());
    }

    @Test
    void testRazorpayHmacSignatureVerificationAndServerTotalCalculation() throws Exception {
        String secret = "test_secret_key_xyz";
        String orderId = "order_Test12345";
        String paymentId = "pay_Test98765";

        String payload = orderId + "|" + paymentId;
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder();
        for (byte b : digest) {
            hex.append(String.format("%02x", b));
        }

        assertTrue(razorpayService.verifyHmacSignature(orderId, paymentId, hex.toString(), secret));
        assertFalse(razorpayService.verifyHmacSignature(orderId, paymentId, "forged_signature", secret));
        assertFalse(razorpayService.verifyHmacSignature("order_Tampered", paymentId, hex.toString(), secret));

        // Verify server-side amount calculation uses DB price, ignoring forged client prices
        Product p = productRepository.findAll().stream().findFirst().orElseThrow();
        OrderItemDto itemDto = new OrderItemDto();
        itemDto.setProductId(p.getId());
        itemDto.setQuantity(1);
        itemDto.setPrice(1.0); // Forged price should be ignored

        OrderRequestDto req = new OrderRequestDto();
        req.setItems(List.of(itemDto));

        double verifiedTotal = razorpayService.calculateVerifiedTotalInr(req);
        assertTrue(verifiedTotal >= p.getPrice(), "Server total must be computed from DB product price, not client price");

        // Config endpoint exposes public config safely
        mockMvc.perform(get("/api/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keySecret").doesNotExist());
    }

    @Test
    void failedPaymentAttemptIsVisibleOnlyToItsAccountAndAiBridge() throws Exception {
        String customerEmail = "esakkidurai5600+user1@gmail.com";
        String token = loginAndGetToken(customerEmail, "Password@123");
        String otherToken = loginAndGetToken("esakkidurai5600+user2@gmail.com", "Password@123");
        User customer = userRepository.findByEmail(customerEmail).orElseThrow();
        Product product = productRepository.findAll().stream().findFirst().orElseThrow();
        OrderItemDto item = new OrderItemDto();
        item.setProductId(product.getId());
        item.setQuantity(2);
        OrderRequestDto request = new OrderRequestDto();
        request.setItems(List.of(item));
        String razorpayOrderId = "order_" + UUID.randomUUID().toString().replace("-", "");

        paymentAttemptService.createPendingAttempt(customer, razorpayOrderId, 50000L, request);

        mockMvc.perform(post("/api/payments/razorpay/failure")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", razorpayOrderId,
                                "razorpayPaymentId", "pay_failed",
                                "errorCode", "PAYMENT_DECLINED",
                                "errorDescription", "Payment was declined"
                        ))))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/payments/my-attempts")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].razorpayOrderId", is(razorpayOrderId)))
                .andExpect(jsonPath("$[0].status", is("FAILED")))
                .andExpect(jsonPath("$[0].items[0].name", is(product.getName())))
                .andExpect(jsonPath("$[0].failureDescription", is("Payment was declined")));

        mockMvc.perform(post("/api/payments/razorpay/failure")
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", razorpayOrderId,
                                "errorDescription", "Other account attempt"
                        ))))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/payments/my-attempts")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));

        mockMvc.perform(get("/api/internal/users/" + customer.getId() + "/payment-attempts")
                        .header("X-Internal-Token", "edkart-internal-ai-service-token-secret-xyz-987654321"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status", is("FAILED")));
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        String res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(res).get("token").asText();
    }
}
