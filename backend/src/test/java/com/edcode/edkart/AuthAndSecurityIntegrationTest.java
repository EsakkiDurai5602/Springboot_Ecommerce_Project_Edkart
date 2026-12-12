package com.edcode.edkart;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class AuthAndSecurityIntegrationTest extends TestSecurityProperties {

    @Value("${edkart.internal.secret}")
    private String internalSecret;

    @Autowired
    private WebApplicationContext webApplicationContext;

    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setupMockMvc() {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    @Test
    void testPublicEndpointsAreAccessibleWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", not(empty())));

        mockMvc.perform(get("/api/products/search").param("keyword", "iPhone"))
                .andExpect(status().isOk());
    }

    @Test
    void testSecuredEndpointsRejectUnauthenticatedAccess() throws Exception {
        // Cart requires authentication
        mockMvc.perform(get("/api/cart"))
                .andExpect(status().isUnauthorized());

        // My orders requires authentication
        mockMvc.perform(get("/api/orders/my-orders"))
                .andExpect(status().isUnauthorized());

        // Seller portal requires authentication
        mockMvc.perform(get("/api/seller/profile"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void testLoginWithValidCredentialsReturnsJwtToken() throws Exception {
        Map<String, String> loginRequest = Map.of(
                "email", "esakkidurai5600+user1@gmail.com",
                "password", "Password@123"
        );

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andExpect(jsonPath("$.user.email", is("esakkidurai5600+user1@gmail.com")))
                .andExpect(jsonPath("$.user.role", is("USER")));
    }

    @Test
    void testLoginWithInvalidPasswordFails() throws Exception {
        Map<String, String> loginRequest = Map.of(
                "email", "esakkidurai5600+user1@gmail.com",
                "password", "WrongPassword123!"
        );

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void testCustomerRoleCannotAccessSellerEndpoints() throws Exception {
        // 1. Login as customer
        String response = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "esakkidurai5600+user1@gmail.com",
                                "password", "Password@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        String token = objectMapper.readTree(response).get("token").asText();

        // 2. Try to access seller endpoint with customer token -> 403 Forbidden
        mockMvc.perform(get("/api/seller/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void testInternalBridgeRejectsMissingOrInvalidToken() throws Exception {
        // No header
        mockMvc.perform(get("/api/internal/customer/1/cart"))
                .andExpect(status().isUnauthorized());

        // Invalid token
        mockMvc.perform(get("/api/internal/customer/1/cart")
                        .header("X-Internal-Token", "invalid-secret-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void testInternalBridgeAcceptsValidInternalToken() throws Exception {
        mockMvc.perform(get("/api/internal/catalog/sync")
                        .header("X-Internal-Token", internalSecret))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", not(empty())));
    }
}
