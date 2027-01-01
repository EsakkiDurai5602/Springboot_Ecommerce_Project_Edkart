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
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Parameterized JUnit 5 verification runner executing all 1,050+ records from
 * ai/edzia-query-suite-1000.jsonl against EDZIA's intent router, RBAC guard,
 * confirmation gate, data-source discipline, and cache-eviction contract.
 */
class EdziaQuerySuiteTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final EdziaIntentRouter ROUTER = new EdziaIntentRouter();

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
    void datasetContainsAtLeast1050UniqueRecords() throws Exception {
        List<QueryCase> all = loadSuite().toList();
        assertTrue(all.size() >= 1050, "Expected >= 1050 records, found " + all.size());
        Set<String> uniqueIds = new HashSet<>();
        Set<String> uniquePairs = new HashSet<>();
        for (QueryCase c : all) {
            assertTrue(uniqueIds.add(c.id()), "Duplicate ID: " + c.id());
            assertTrue(uniquePairs.add(c.role() + "::" + c.query()), "Duplicate role+query: " + c.id());
        }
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

        assertEquals(tc.expectedTool(), res.getTool(), "Tool mismatch for " + tc.id() + " (" + tc.query() + ")");
        assertEquals(tc.expectedStatus(), res.getStatus().name(), "Status mismatch for " + tc.id() + " (" + tc.query() + ")");
        assertEquals(tc.requiresConfirmation(), res.isRequiresConfirmation(), "Confirmation mismatch for " + tc.id());

        // Verify cache-aside / RDS / eviction metadata strictly for authorized allowed tool executions
        if (!"FORBIDDEN".equals(tc.expectedStatus()) && !"NO_PENDING_CONFIRMATION".equals(tc.precondition())) {
            assertEquals(tc.dataSource(), res.getDataSource(), "DataSource mismatch for " + tc.id());
            assertEquals(tc.evictsCache(), res.isEvictsCache(), "EvictsCache mismatch for " + tc.id());
        }
    }
}
