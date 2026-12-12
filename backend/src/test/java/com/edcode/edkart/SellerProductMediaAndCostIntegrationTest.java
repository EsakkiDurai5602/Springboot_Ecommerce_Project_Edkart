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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
public class SellerProductMediaAndCostIntegrationTest extends TestSecurityProperties {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ProductRepository productRepository;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String sellerToken;
    private String customerToken;

    @BeforeEach
    void setup() throws Exception {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        sellerToken = login("esakkidurai5600+seller.apple@gmail.com", "Password@123");
        customerToken = login("esakkidurai5600+user1@gmail.com", "Password@123");
    }

    private String login(String email, String password) throws Exception {
        String response = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("token").asText();
    }

    @Test
    void testSeededProductsHaveUnitCostsAndMultipleImagesAndPublicApiHidesCostPrice() throws Exception {
        List<Product> allProducts = productRepository.findAll();
        assertFalse(allProducts.isEmpty());
        for (Product p : allProducts) {
            assertNotNull(p.getCostPrice(), "Unit cost must be set for product " + p.getName());
            assertTrue(p.getCostPrice() > 0 && p.getCostPrice() <= p.getPrice(),
                    "Unit cost should be positive and <= price for " + p.getName());
        }

        // Public single-product endpoint must NEVER expose costPrice
        Long sampleId = allProducts.get(0).getId();
        String publicJson = mockMvc.perform(get("/api/products/" + sampleId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.images.length()", greaterThanOrEqualTo(3)))
                .andReturn().getResponse().getContentAsString();

        JsonNode publicNode = objectMapper.readTree(publicJson);
        assertTrue(publicNode.get("costPrice") == null || publicNode.get("costPrice").isNull(),
                "Public product endpoint must not expose private seller costPrice");
    }

    @Test
    void testSellerUploadImageValidationAndLongDescriptionProductLifecycle() throws Exception {
        // Customer cannot access seller upload endpoint
        MockMultipartFile validPng = new MockMultipartFile(
                "file", "iphone18-front.png", "image/png", new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 1, 2, 3, 4});
        mockMvc.perform(multipart("/api/seller/uploads/image")
                        .file(validPng)
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());

        // Seller cannot upload non-image text file
        MockMultipartFile badText = new MockMultipartFile(
                "file", "malware.txt", "text/plain", "not-an-image".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/seller/uploads/image")
                        .file(badText)
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isBadRequest());

        // Seller uploads valid image -> returns /uploads/... URL and is publicly retrievable
        String uploadRes = mockMvc.perform(multipart("/api/seller/uploads/image")
                        .file(validPng)
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url", startsWith("/uploads/seller-")))
                .andReturn().getResponse().getContentAsString();
        String uploadedUrl = objectMapper.readTree(uploadRes).get("url").asText();

        mockMvc.perform(get(uploadedUrl))
                .andExpect(status().isOk());

        String longDescription = "Apple iPhone 18 Pro with A20 Pro chip, 6.3-inch Super Retina XDR OLED display " +
                "with ProMotion up to 120Hz, 48MP Pro Fusion camera system with variable aperture and up to 8x " +
                "optical-quality zoom, 18MP Center Stage front camera, and IP68 water and dust resistance.";
        assertTrue(longDescription.length() > 255);

        // Reject < 2 images
        mockMvc.perform(post("/api/seller/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Apple iPhone 18 Pro Validation",
                                "category", "Smartphones",
                                "price", 164000,
                                "costPrice", 150000,
                                "stock", 3,
                                "description", longDescription,
                                "images", List.of(Map.of("url", uploadedUrl))
                        ))))
                .andExpect(status().isBadRequest());

        // Reject > 5 images
        mockMvc.perform(post("/api/seller/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Apple iPhone 18 Pro Max Validation",
                                "category", "Smartphones",
                                "price", 164000,
                                "costPrice", 150000,
                                "stock", 3,
                                "description", longDescription,
                                "images", List.of(
                                        Map.of("url", "https://example.com/1.jpg"),
                                        Map.of("url", "https://example.com/2.jpg"),
                                        Map.of("url", "https://example.com/3.jpg"),
                                        Map.of("url", "https://example.com/4.jpg"),
                                        Map.of("url", "https://example.com/5.jpg"),
                                        Map.of("url", "https://example.com/6.jpg")
                                )
                        ))))
                .andExpect(status().isBadRequest());

        // Create succeeds with long description + 2 images (uploaded + external link)
        String createdJson = mockMvc.perform(post("/api/seller/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Apple iPhone 18 Pro",
                                "category", "Smartphones",
                                "price", 164000,
                                "costPrice", 150000,
                                "stock", 3,
                                "description", longDescription,
                                "images", List.of(
                                        Map.of("url", uploadedUrl),
                                        Map.of("url", "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800")
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name", is("Apple iPhone 18 Pro")))
                .andExpect(jsonPath("$.description", is(longDescription)))
                .andExpect(jsonPath("$.costPrice", is(150000.0)))
                .andExpect(jsonPath("$.images.length()", is(2)))
                .andReturn().getResponse().getContentAsString();

        Long createdId = objectMapper.readTree(createdJson).get("id").asLong();

        // Update & reorder images (up to 3 images)
        mockMvc.perform(put("/api/seller/products/" + createdId)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "images", List.of(
                                        Map.of("url", "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800"),
                                        Map.of("url", uploadedUrl),
                                        Map.of("url", "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800")
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.images.length()", is(3)))
                .andExpect(jsonPath("$.images[0].url", is("https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800")));

        // Cleanup uploaded test file
        mockMvc.perform(delete("/api/seller/uploads/image")
                        .param("url", uploadedUrl)
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted", is(true)));
    }
}
