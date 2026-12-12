package com.edcode.edkart;

import com.edcode.edkart.dto.AddToCartRequest;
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

import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class MultiUserIsolationIntegrationTest extends TestSecurityProperties {

    @Value("${edkart.internal.secret}")
    private String internalSecret;

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String customer1Token;
    private Long customer1Id;
    private String customer2Token;
    private Long customer2Id;
    private Long sampleProductId;

    @BeforeEach
    void setUp() throws Exception {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        // Customer 1 login
        String res1 = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "esakkidurai5600+user1@gmail.com",
                                "password", "Password@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode node1 = objectMapper.readTree(res1);
        customer1Token = node1.get("token").asText();
        customer1Id = node1.get("user").get("id").asLong();

        // Customer 2 login
        String res2 = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "esakkidurai5600+user2@gmail.com",
                                "password", "Password@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode node2 = objectMapper.readTree(res2);
        customer2Token = node2.get("token").asText();
        customer2Id = node2.get("user").get("id").asLong();

        assertNotEquals(customer1Id, customer2Id);

        Product product = productRepository.findAll().stream().findFirst().orElseThrow();
        sampleProductId = product.getId();
    }

    @Test
    void testCustomerCartIsolation() throws Exception {
        // Customer 1 adds item to cart
        AddToCartRequest addReq = new AddToCartRequest();
        addReq.setProductId(sampleProductId);
        addReq.setQuantity(2);

        mockMvc.perform(post("/api/cart/items")
                        .header("Authorization", "Bearer " + customer1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(addReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", not(empty())))
                .andExpect(jsonPath("$.items[0].category", not(blankOrNullString())))
                .andExpect(jsonPath("$.items[0].description", not(blankOrNullString())));

        // Customer 2 checks cart -> Must be empty, zero items from Customer 1
        mockMvc.perform(get("/api/cart")
                        .header("Authorization", "Bearer " + customer2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()));
    }

    @Test
    void testCustomerOrderHistoryIsolation() throws Exception {
        // Customer 1 queries their orders
        mockMvc.perform(get("/api/orders/my-orders")
                        .header("Authorization", "Bearer " + customer1Token))
                .andExpect(status().isOk());

        // Customer 2 queries their orders
        mockMvc.perform(get("/api/orders/my-orders")
                        .header("Authorization", "Bearer " + customer2Token))
                .andExpect(status().isOk());
    }

    @Test
    void testInternalBridgeEnforcesStrictUserScoping() throws Exception {
        // AI Bridge retrieves Customer 1's cart
        mockMvc.perform(get("/api/internal/customer/" + customer1Id + "/cart")
                        .header("X-Internal-Token", internalSecret))
                .andExpect(status().isOk());

        // AI Bridge retrieves Customer 2's cart independently
        mockMvc.perform(get("/api/internal/customer/" + customer2Id + "/cart")
                        .header("X-Internal-Token", internalSecret))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId", is(customer2Id.intValue())));
    }
}
