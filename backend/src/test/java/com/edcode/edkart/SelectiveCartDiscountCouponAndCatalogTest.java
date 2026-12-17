package com.edcode.edkart;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.repository.ProductRepository;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class SelectiveCartDiscountCouponAndCatalogTest extends TestSecurityProperties {

    @Value("${edkart.internal.secret}")
    private String internalSecret;

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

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
    void testSelectiveCartAndSelectiveCheckoutPreserveUnselectedItems() throws Exception {
        String token = login("user5@example.com", "TestUserPass#987");
        mockMvc.perform(delete("/api/cart").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        List<Product> products = productRepository.findAll().stream()
                .filter(p -> p.getStock() >= 5)
                .limit(2)
                .toList();
        assertEquals(2, products.size());
        Product first = products.get(0);
        Product second = products.get(1);

        // Add 2 items
        mockMvc.perform(post("/api/cart/items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("productId", first.getId(), "quantity", 1))))
                .andExpect(status().isOk());

        String cartJson = mockMvc.perform(post("/api/cart/items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("productId", second.getId(), "quantity", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andReturn().getResponse().getContentAsString();

        JsonNode cartNode = objectMapper.readTree(cartJson);
        Long secondItemId = null;
        for (JsonNode item : cartNode.get("items")) {
            if (item.get("productId").asLong() == second.getId()) {
                secondItemId = item.get("id").asLong();
            }
        }
        assertNotNull(secondItemId);

        // Deselect second item -> only first item is selected
        mockMvc.perform(patch("/api/cart/items/" + secondItemId + "/select")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("selected", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selectedItemCount", is(1)));

        mockMvc.perform(get("/api/cart/selected").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].productId", is(first.getId().intValue())));

        // Checkout with selectedOnly=true -> orders first item and leaves second item in cart!
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "selectedOnly", true,
                                "paymentMethod", "Cash on Delivery (COD)"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderNo", startsWith("EDK-")));

        // Verify unselected item remains in cart
        mockMvc.perform(get("/api/cart").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].productId", is(second.getId().intValue())))
                .andExpect(jsonPath("$.items[0].selected", is(false)));

        // Select All / Deselect All
        mockMvc.perform(patch("/api/cart/select-all")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("selected", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selectedItemCount", is(1)));
    }

    @Test
    void testThirteenSeededCategoriesAndPaginatedFacetedCatalogSearch() throws Exception {
        Set<String> categories = productRepository.findAll().stream()
                .map(Product::getCategory)
                .collect(Collectors.toSet());
        assertTrue(categories.size() >= 13, "Expected at least 13 seeded categories, found: " + categories);

        mockMvc.perform(get("/api/products/catalog")
                        .param("brand", "Sony")
                        .param("inStock", "true")
                        .param("sortBy", "price_asc")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.products", not(empty())))
                .andExpect(jsonPath("$.products[*].brand", everyItem(equalToIgnoringCase("Sony"))))
                .andExpect(jsonPath("$.facets.categories", not(empty())))
                .andExpect(jsonPath("$.facets.brands", not(empty())));

        mockMvc.perform(get("/api/products/discounted"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", not(empty())))
                .andExpect(jsonPath("$[0].discountPercent", greaterThan(0.0)));
    }

    @Test
    void testSellerDiscountOwnershipValidationAndPricing() throws Exception {
        String appleToken = login("seller.apple@example.com", "TestUserPass#987");
        String samsungToken = login("seller.samsung@example.com", "TestUserPass#987");

        Product appleProduct = productRepository.findAll().stream()
                .filter(p -> p.getSeller() != null && p.getSeller().contains("Apple"))
                .findFirst()
                .orElseThrow();

        LocalDateTime now = LocalDateTime.now();

        // Samsung seller cannot create discount on Apple's product -> 403
        mockMvc.perform(post("/api/seller/discounts")
                        .header("Authorization", "Bearer " + samsungToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "productId", appleProduct.getId(),
                                "name", "Illegal Hijack",
                                "discountType", "PERCENTAGE",
                                "discountValue", 50,
                                "startDate", now.minusHours(1).toString(),
                                "endDate", now.plusDays(5).toString()
                        ))))
                .andExpect(status().isForbidden());

        // Percentage above 90% rejected -> 400
        mockMvc.perform(post("/api/seller/discounts")
                        .header("Authorization", "Bearer " + appleToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "productId", appleProduct.getId(),
                                "name", "Too High",
                                "discountType", "PERCENTAGE",
                                "discountValue", 95,
                                "startDate", now.minusHours(1).toString(),
                                "endDate", now.plusDays(5).toString()
                        ))))
                .andExpect(status().isBadRequest());

        // Valid Apple discount created -> 201 and reflected on public product DTO, then deactivated
        String createdJson = mockMvc.perform(post("/api/seller/discounts")
                        .header("Authorization", "Bearer " + appleToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "productId", appleProduct.getId(),
                                "name", "Weekend Apple Promo",
                                "discountType", "PERCENTAGE",
                                "discountValue", 10,
                                "startDate", now.minusHours(1).toString(),
                                "endDate", now.plusDays(5).toString()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0].status", is("ACTIVE")))
                .andReturn().getResponse().getContentAsString();

        Long discountId = objectMapper.readTree(createdJson).get(0).get("id").asLong();

        mockMvc.perform(get("/api/products/" + appleProduct.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.discountPercent", is(10.0)))
                .andExpect(jsonPath("$.originalPrice", is(appleProduct.getPrice())))
                .andExpect(jsonPath("$.price", is(Math.round(appleProduct.getPrice() * 0.90 * 100.0) / 100.0)));

        // Deactivate so other tests see clean state
        mockMvc.perform(delete("/api/seller/discounts/" + discountId)
                        .header("Authorization", "Bearer " + appleToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("DISABLED")));
    }

    @Test
    void testAdminCouponCrudAndInternalBridgeSecurity() throws Exception {
        String adminToken = login("admin@example.com", "TestAdminPass#987");
        String userToken = login("user1@example.com", "TestUserPass#987");

        // Customer cannot create admin coupon -> 403
        mockMvc.perform(post("/api/admin/coupons")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "HACK50",
                                "discountType", "PERCENTAGE",
                                "discountValue", 50
                        ))))
                .andExpect(status().isForbidden());

        // Admin creates coupon -> 201
        String createdJson = mockMvc.perform(post("/api/admin/coupons")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "TECH500",
                                "description", "Flat 500 off orders >= 5000",
                                "discountType", "FIXED",
                                "discountValue", 500,
                                "minOrderAmount", 5000
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code", is("TECH500")))
                .andReturn().getResponse().getContentAsString();

        Long couponId = objectMapper.readTree(createdJson).get("id").asLong();

        mockMvc.perform(post("/api/coupons/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", "tech500", "subtotal", 10000))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid", is(true)))
                .andExpect(jsonPath("$.discountAmount", is(500.0)));

        mockMvc.perform(delete("/api/admin/coupons/" + couponId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        // Internal bridge rejects missing token
        mockMvc.perform(get("/api/internal/admins/analytics"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/internal/admins/analytics")
                        .header("X-Internal-Token", internalSecret))
                .andExpect(status().isOk());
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
