package com.edcode.edkart;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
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
public class WishlistIntegrationTest extends TestSecurityProperties {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Value("${edkart.internal.secret}")
    private String internalSecret;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private String customerToken;
    private Long customerId;
    private Long productId;

    @BeforeEach
    void setup() throws Exception {
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        String loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "user1@example.com",
                                "password", "TestUserPass#987"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode json = objectMapper.readTree(loginRes);
        customerToken = json.get("token").asText();

        User user = userRepository.findByEmail("user1@example.com").orElseThrow();
        customerId = user.getId();
        Product product = productRepository.findAll().stream()
                .filter(p -> p.getStock() != null && p.getStock() > 0 && !"INACTIVE".equalsIgnoreCase(p.getStatus()))
                .findFirst().orElseThrow();
        productId = product.getId();
    }

    @Test
    void testWishlistCrudCopyMoveAndInternalBridge() throws Exception {
        // Clear any leftover state
        mockMvc.perform(delete("/api/wishlist")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        // Add via user API
        mockMvc.perform(post("/api/wishlist/items")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("productId", productId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(productId));

        // Read via internal MCP bridge
        mockMvc.perform(get("/api/internal/users/{userId}/wishlist", customerId)
                        .header("X-Internal-Token", internalSecret))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(productId));

        // Copy to cart keeps item in wishlist
        mockMvc.perform(post("/api/wishlist/items/{productId}/copy-to-cart", productId)
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("quantity", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("COPIED_TO_CART"))
                .andExpect(jsonPath("$.wishlist.totalItems").value(1))
                .andExpect(jsonPath("$.cart.items", hasSize(greaterThanOrEqualTo(1))));

        // Move to cart removes item from wishlist
        mockMvc.perform(post("/api/internal/users/{userId}/wishlist/items/{productId}/move-to-cart", customerId, productId)
                        .header("X-Internal-Token", internalSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("quantity", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("MOVED_TO_CART"))
                .andExpect(jsonPath("$.wishlist.totalItems").value(0));
    }
}
