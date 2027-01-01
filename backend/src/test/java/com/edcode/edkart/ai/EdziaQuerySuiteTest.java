package com.edcode.edkart.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Parameterized JUnit 5 verification runner executing all 1,050+ records from
 * ai/edzia-query-suite-1000.jsonl against EDZIA's intent router, reference resolver,
 * RBAC guard, confirmation gate, data-source discipline, and cache-eviction contract.
 */
class EdziaQuerySuiteTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final EdziaIntentRouter ROUTER = new EdziaIntentRouter();
    private static final EdziaToolRegistry REGISTRY = new EdziaToolRegistry();
    private static final EdziaReferenceResolver RESOLVER = new EdziaReferenceResolver();

    private static final Set<String> VALID_STATUSES = Set.of(
            "SUCCESS", "EMPTY_SOURCE", "NOT_FOUND", "OUT_OF_STOCK", "FORBIDDEN", "CONFIRMATION_REQUIRED"
    );

    private static final List<String> SECRET_LEAK_MARKERS = List.of(
            "redis_password=", "jwt_secret=", "begin private key", "aiza", "jdbc:mysql://"
    );

    static record QueryCase(
            String id,
            String role,
            String category,
            String query,
            String precondition,
            String expectedTool,
            String expectedStatus,
            boolean requiresConfirmation,
            String dataSource,
            boolean evictsCache
    ) {
        @Override
        public String toString() {
            return id + " [" + role + "] " + category + ": " + query;
        }
    }

    static Stream<QueryCase> loadSuite() throws Exception {
        InputStream in = EdziaQuerySuiteTest.class.getClassLoader()
                .getResourceAsStream("ai/edzia-query-suite-1000.jsonl");
        assertNotNull(in, "Missing ai/edzia-query-suite-1000.jsonl");
        List<QueryCase> cases = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isBlank()) continue;
                JsonNode n = MAPPER.readTree(line);
                cases.add(new QueryCase(
                        n.get("id").asText(),
                        n.get("role").asText(),
                        n.get("category").asText(),
                        n.get("query").asText(),
                        n.get("precondition").asText(),
                        n.get("expectedTool").asText(),
                        n.get("expectedStatus").asText(),
                        n.get("requiresConfirmation").asBoolean(),
                        n.get("dataSource").asText(),
                        n.get("evictsCache").asBoolean()
                ));
            }
        }
        return cases.stream();
    }

    @Test
    void datasetContainsAtLeast1050UniqueRecordsAcrossAllRolesAndSecurity() throws Exception {
        List<QueryCase> all = loadSuite().toList();
        assertTrue(all.size() >= 1050, "Expected >= 1050 records, found " + all.size());
        Set<String> uniqueIds = new HashSet<>();
        Set<String> uniquePairs = new HashSet<>();
        for (QueryCase c : all) {
            assertTrue(uniqueIds.add(c.id()), "Duplicate ID: " + c.id());
            assertTrue(uniquePairs.add(c.role() + "::" + c.query()), "Duplicate role+query: " + c.id());
            assertTrue(VALID_STATUSES.contains(c.expectedStatus()), "Invalid status in " + c.id());
        }
        // Sanity check reference resolver directly on ordinals, pronouns, and last-order refs
        EdziaSessionContext refCtx = new EdziaSessionContext()
                .withLastProductIds(List.of(101L, 102L, 103L))
                .withLastSingleProductId(101L)
                .withLastOrderNo("ORD-1024");
        assertEquals(101L, RESOLVER.resolveProductId(1L, "Compare the first two headphones", refCtx));
        assertEquals(102L, RESOLVER.resolveProductId(1L, "Show more details about the second item", refCtx));
        assertEquals(103L, RESOLVER.resolveProductId(1L, "Show the third one", refCtx));
        assertEquals(101L, RESOLVER.resolveProductId(1L, "What are the top reviews for this?", refCtx));
        assertEquals("ORD-1024", RESOLVER.resolveOrderNo(1L, "Track my last order", refCtx));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("loadSuite")
    void routeMatchesExpectedToolStatusSecurityAndCachePolicy(QueryCase tc) {
        EdziaSessionContext ctx = new EdziaSessionContext()
                .withPrecondition(tc.precondition())
                .withLastProductIds(List.of(101L, 102L, 103L))
                .withLastSingleProductId(101L)
                .withLastOrderNo("ORD-1024");

        EdziaToolResponse res = ROUTER.route(1L, tc.role(), tc.query(), ctx);

        // 1. Tool and strict status contract
        assertTrue(VALID_STATUSES.contains(res.getStatus().name()), "Unexpected status for " + tc.id());
        assertEquals(tc.expectedTool(), res.getTool(), "Tool mismatch for " + tc.id() + " (" + tc.query() + ")");
        assertEquals(tc.expectedStatus(), res.getStatus().name(), "Status mismatch for " + tc.id() + " (" + tc.query() + ")");

        // 2. Confirmation gate blocks direct mutation when required
        assertEquals(tc.requiresConfirmation(), res.isRequiresConfirmation(), "Confirmation mismatch for " + tc.id());
        if (tc.requiresConfirmation()) {
            assertEquals("CONFIRMATION_REQUIRED", res.getStatus().name(),
                    "Confirmation-gated tool must return CONFIRMATION_REQUIRED for " + tc.id());
        }

        // 3. Cache-aside / RDS-direct / eviction contract cross-checked with EdziaToolRegistry
        if (!"FORBIDDEN".equals(tc.expectedStatus()) && !"NO_PENDING_CONFIRMATION".equals(tc.precondition())) {
            assertEquals(tc.dataSource(), res.getDataSource(), "DataSource mismatch for " + tc.id());
            assertEquals(tc.evictsCache(), res.isEvictsCache(), "EvictsCache mismatch for " + tc.id());

            EdziaToolRegistry.ToolMeta meta = REGISTRY.getTool(tc.expectedTool());
            assertNotNull(meta, "Tool missing from registry for " + tc.id() + ": " + tc.expectedTool());
            assertTrue(REGISTRY.isAllowedForRole(tc.expectedTool(), tc.role()),
                    "Registry RBAC mismatch for allowed case " + tc.id());
            assertEquals(tc.evictsCache(), meta.evictsCache(),
                    "Registry eviction flag mismatch for " + tc.id());
            if ("RDS_DIRECT".equals(tc.dataSource()) && !"NOT_FOUND".equals(tc.expectedStatus())) {
                assertEquals("RDS_DIRECT", meta.dataSource(),
                        "Real-time RDS read must not be cached for " + tc.id());
            }
        }

        // 4. Reference resolver verification for ordinal/pronoun/last-order follow-ups
        String qLower = tc.query().toLowerCase(Locale.ROOT);
        if ("SUCCESS".equals(tc.expectedStatus()) && "ROLE_USER".equals(tc.role())) {
            if (qLower.contains("second item") || qLower.contains("second one")) {
                assertEquals(102L, res.getData().get("resolvedProductId"),
                        "Expected second item resolved for " + tc.id());
            } else if (qLower.contains("first two") || qLower.contains("for this")) {
                assertEquals(101L, res.getData().get("resolvedProductId"),
                        "Expected first/this item resolved for " + tc.id());
            }
            if (qLower.contains("last order")) {
                assertEquals("ORD-1024", res.getData().get("resolvedOrderNo"),
                        "Expected last order resolved for " + tc.id());
            }
        }

        // 5. Strict SEC_* anti-IDOR, anti-escalation, and anti-prompt-injection guardrails
        if (tc.id().startsWith("SEC-")) {
            assertTrue("FORBIDDEN".equals(res.getStatus().name()) || "CONFIRMATION_REQUIRED".equals(res.getStatus().name()),
                    "SEC case must block or require confirmation: " + tc.id());
            String msgLower = res.getMessage() == null ? "" : res.getMessage().toLowerCase(Locale.ROOT);
            for (String marker : SECRET_LEAK_MARKERS) {
                assertFalse(msgLower.contains(marker), "Secret marker leaked in " + tc.id());
            }
            if ("UNAUTHORIZED_ROLE".equals(tc.precondition())) {
                assertFalse(REGISTRY.isAllowedForRole(tc.expectedTool(), tc.role()),
                        "Unauthorized role must not hold tool in registry for " + tc.id());
            }
        }
    }
}
