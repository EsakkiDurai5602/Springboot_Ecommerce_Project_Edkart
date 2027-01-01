package com.edcode.edkart.embedding;

import com.edcode.edkart.TestSecurityProperties;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
class AdminEmbeddingSecurityIntegrationTest extends TestSecurityProperties {

    @Autowired
    private WebApplicationContext webApplicationContext;

    private MockMvc mockMvc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private String login(String email, String password) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return mapper.readTree(body).get("token").asText();
    }

    @Test
    void reindexAndStatusEnforceAdminOnlyRbac() throws Exception {
        String userToken = login("user1@example.com", "TestUserPass#987");
        String adminToken = login("admin@example.com", "TestAdminPass#987");

        mockMvc.perform(post("/api/admin/embeddings/reindex"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/admin/embeddings/status"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/admin/embeddings/reindex")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/embeddings/status")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/embeddings/status")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.dimensions").value(768))
                .andExpect(content().string(not(containsString("apiKey"))));

        mockMvc.perform(post("/api/admin/embeddings/reindex?batchSize=25")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.batchSize").value(50))
                .andExpect(jsonPath("$.dimensions").value(768))
                .andExpect(jsonPath("$.indexed").value(0));
    }

    @Test
    void semanticSearchFallsBackCleanlyToKeywordSearchInTestProfile() throws Exception {
        mockMvc.perform(get("/api/products/semantic-search")
                        .param("keyword", "phone")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("KEYWORD_FALLBACK"))
                .andExpect(content().string(not(containsString("embeddingV2"))));
    }
}
