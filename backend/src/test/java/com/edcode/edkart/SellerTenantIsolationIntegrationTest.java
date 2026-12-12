package com.edcode.edkart;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.repository.ProductRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class SellerTenantIsolationIntegrationTest extends TestSecurityProperties {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String appleSellerToken;
    private Long appleSellerProfileId;
    private String samsungSellerToken;
    private Long samsungSellerProfileId;
    private Long appleProductId;
    private Long samsungProductId;

    @BeforeEach
    void setUp() throws Exception {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        // 1. Login Apple Seller
        String resApple = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "esakkidurai5600+seller.apple@gmail.com",
                                "password", "Password@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode appleNode = objectMapper.readTree(resApple);
        appleSellerToken = appleNode.get("token").asText();

        // Get Apple profile ID
        String appleProfileRes = mockMvc.perform(get("/api/seller/profile")
                        .header("Authorization", "Bearer " + appleSellerToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        appleSellerProfileId = objectMapper.readTree(appleProfileRes).get("id").asLong();

        // 2. Login Samsung Seller
        String resSamsung = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "esakkidurai5600+seller.samsung@gmail.com",
                                "password", "Password@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode samsungNode = objectMapper.readTree(resSamsung);
        samsungSellerToken = samsungNode.get("token").asText();

        // Get Samsung profile ID
        String samsungProfileRes = mockMvc.perform(get("/api/seller/profile")
                        .header("Authorization", "Bearer " + samsungSellerToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        samsungSellerProfileId = objectMapper.readTree(samsungProfileRes).get("id").asLong();

        assertNotEquals(appleSellerProfileId, samsungSellerProfileId);

        // Find an Apple product and a Samsung product
        for (Product p : productRepository.findAll()) {
            if (p.getSellerProfile() != null) {
                if (p.getSellerProfile().getId().equals(appleSellerProfileId) && appleProductId == null) {
                    appleProductId = p.getId();
                } else if (p.getSellerProfile().getId().equals(samsungSellerProfileId) && samsungProductId == null) {
                    samsungProductId = p.getId();
                }
            }
        }
    }

    @Test
    void testSellerCanOnlyRetrieveTheirOwnProducts() throws Exception {
        // Apple seller should only see Apple products
        mockMvc.perform(get("/api/seller/products")
                        .header("Authorization", "Bearer " + appleSellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", not(empty())))
                .andExpect(jsonPath("$[*].sellerId", everyItem(is(appleSellerProfileId.intValue()))));

        // Samsung seller should only see Samsung products
        mockMvc.perform(get("/api/seller/products")
                        .header("Authorization", "Bearer " + samsungSellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", not(empty())))
                .andExpect(jsonPath("$[*].sellerId", everyItem(is(samsungSellerProfileId.intValue()))));
    }

    @Test
    void testCrossTenantProductStockUpdateIsBlocked() throws Exception {
        if (samsungProductId == null) return;

        // Apple seller attempts to update Samsung's product stock -> 403 Forbidden!
        mockMvc.perform(put("/api/seller/products/" + samsungProductId + "/stock")
                        .header("Authorization", "Bearer " + appleSellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("stock", 999))))
                .andExpect(status().isForbidden());
    }

    @Test
    void testCrossTenantProductUpdateIsBlocked() throws Exception {
        if (samsungProductId == null) return;

        // Apple seller attempts to update Samsung's product metadata -> 403 Forbidden!
        mockMvc.perform(put("/api/seller/products/" + samsungProductId)
                        .header("Authorization", "Bearer " + appleSellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Malicious Overwrite",
                                "price", 1.00
                        ))))
                .andExpect(status().isForbidden());
    }

    @Test
    void testAuthorizedStockUpdateSucceeds() throws Exception {
        if (appleProductId == null) return;

        // Apple seller updates their own product stock -> 200 OK
        mockMvc.perform(put("/api/seller/products/" + appleProductId + "/stock")
                        .header("Authorization", "Bearer " + appleSellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("stock", 88))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stock", is(88)));
    }
}
