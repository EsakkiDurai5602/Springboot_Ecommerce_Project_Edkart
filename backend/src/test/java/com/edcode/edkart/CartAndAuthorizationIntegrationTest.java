package com.edcode.edkart;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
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

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class CartAndAuthorizationIntegrationTest extends TestSecurityProperties {

    @Value("${edkart.security.jwt.secret}")
    private String jwtSecret;

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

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
    void testCartAuthorizationAndFullLifecycleAcrossRoles() throws Exception {
        // 1. Unauthenticated -> 401
        mockMvc.perform(get("/api/cart"))
                .andExpect(status().isUnauthorized());

        // 2. Invalid JWT -> 401
        mockMvc.perform(get("/api/cart")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // 3. Expired JWT -> 401
        User user1 = userRepository.findByEmail("user1@example.com").orElseThrow();
        String expiredToken = Jwts.builder()
                .subject(user1.getEmail())
                .claim("userId", user1.getId())
                .claim("role", user1.getRole())
                .issuedAt(new Date(System.currentTimeMillis() - 120_000))
                .expiration(new Date(System.currentTimeMillis() - 60_000))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256)
                .compact();

        mockMvc.perform(get("/api/cart")
                        .header("Authorization", "Bearer " + expiredToken))
                .andExpect(status().isUnauthorized());

        // 4. Authenticated CUSTOMER: empty cart -> add -> update -> remove -> clear
        String customerToken = login("user3@example.com", "TestUserPass#987");
        mockMvc.perform(delete("/api/cart").header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/cart").header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()))
                .andExpect(jsonPath("$.subtotal", is(0.0)));

        Product product = productRepository.findAll().stream()
                .filter(p -> p.getStock() >= 5)
                .findFirst()
                .orElseThrow();

        String addRes = mockMvc.perform(post("/api/cart/items")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "productId", product.getId(),
                                "quantity", 2
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.totalItems", is(2)))
                .andReturn().getResponse().getContentAsString();

        Long cartItemId = objectMapper.readTree(addRes).get("items").get(0).get("id").asLong();

        mockMvc.perform(put("/api/cart/items/" + cartItemId)
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("quantity", 3))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems", is(3)));

        mockMvc.perform(delete("/api/cart/items/" + cartItemId)
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()));

        // 5. Authenticated SELLER can also access /api/cart (previously 403)
        String sellerToken = login("seller.apple@example.com", "TestUserPass#987");
        mockMvc.perform(get("/api/cart").header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk());

        // 6. Authenticated ADMIN can access /api/cart
        String adminToken = login("admin@example.com", "TestAdminPass#987");
        mockMvc.perform(get("/api/cart").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    void testCrossSellerProductMutationBlockedAndReviewOwnershipEnforced() throws Exception {
        String appleToken = login("seller.apple@example.com", "TestUserPass#987");
        String samsungToken = login("seller.samsung@example.com", "TestUserPass#987");

        Product appleProduct = productRepository.findAll().stream()
                .filter(p -> p.getSeller() != null && p.getSeller().contains("Apple"))
                .findFirst()
                .orElseThrow();

        // Samsung seller cannot overwrite or delete Apple's product via /api/products/{id}
        mockMvc.perform(put("/api/products/" + appleProduct.getId())
                        .header("Authorization", "Bearer " + samsungToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("price", 1.0))))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/products/" + appleProduct.getId())
                        .header("Authorization", "Bearer " + samsungToken))
                .andExpect(status().isForbidden());

        // Review add updates rating + numOfReviews, and only author or admin can delete
        String user1Token = login("user1@example.com", "TestUserPass#987");
        String user2Token = login("user2@example.com", "TestUserPass#987");

        String reviewRes = mockMvc.perform(post("/api/product/reviews")
                        .header("Authorization", "Bearer " + user1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", appleProduct.getId(),
                                "rating", 5.0,
                                "comment", "Excellent build quality!"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        Long reviewId = objectMapper.readTree(reviewRes).get("review").get("id").asLong();

        mockMvc.perform(delete("/api/product/reviews/" + reviewId)
                        .header("Authorization", "Bearer " + user2Token))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/product/reviews/" + reviewId)
                        .header("Authorization", "Bearer " + user1Token))
                .andExpect(status().isOk());
    }

    @Test
    void testServerSideCouponValidationIgnoresTamperedClientDiscount() throws Exception {
        String userToken = login("user4@example.com", "TestUserPass#987");
        Product product = productRepository.findAll().stream()
                .filter(p -> p.getStock() >= 5 && p.getPrice() >= 1000.0)
                .findFirst()
                .orElseThrow();

        // Invalid coupon rejected
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "items", List.of(Map.of("productId", product.getId(), "quantity", 1)),
                                "paymentMethod", "Cash on Delivery (COD)",
                                "couponCode", "FAKE99"
                        ))))
                .andExpect(status().isBadRequest());

        // Valid coupon EDKART10 applies server-calculated 10% and ignores tampered client discount
        String orderRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "items", List.of(Map.of("productId", product.getId(), "quantity", 1)),
                                "paymentMethod", "Cash on Delivery (COD)",
                                "couponCode", "edkart10",
                                "discount", product.getPrice()
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        String orderNo = objectMapper.readTree(orderRes).get("orderNo").asText();
        String orderDetail = mockMvc.perform(get("/api/orders/" + orderNo)
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode orderNode = objectMapper.readTree(orderDetail);
        double expectedDiscount = Math.round(product.getPrice() * 0.10 * 100.0) / 100.0;
        assertEquals(expectedDiscount, orderNode.get("discount").asDouble(), 0.01);
        assertEquals("EDKART10", orderNode.get("couponCode").asText());
        assertTrue(orderNode.get("totalAmount").asDouble() > 0.0);
    }

    private String login(String email, String password) throws Exception {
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
