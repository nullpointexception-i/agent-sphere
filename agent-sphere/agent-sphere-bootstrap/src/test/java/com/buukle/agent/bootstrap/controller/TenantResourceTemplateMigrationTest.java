package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The tenant.resource-template seeded by the consolidated V1 baseline must be a valid JSON array. */
class TenantResourceTemplateMigrationTest {

    @Test
    void v1TenantTemplateShouldBeValidJson() throws Exception {
        String sql = new ClassPathResource("db/migration/V1__init.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        String stored = extractTemplate(sql);
        assertFalse(stored.contains("\\\\"), "stored template must not contain double backslashes");

        JsonNode arr = JsonUtils.getMapper().readTree(stored);
        assertTrue(arr.isArray());
        assertEquals(12, arr.size());

        JsonNode provider = findBy(arr, "type", "model_provider");
        assertFalse(provider.has("apiKeyId"), "tenant provider must start without an API key");

        JsonNode route = findBy(arr, "type", "model_route");
        assertEquals("deepseek", route.path("company").asText());
        assertTrue(route.path("isDefault").asBoolean());

        JsonNode groupRouter = findBy(arr, "instanceRole", "GROUP_ROUTER");
        assertEquals(route.path("modelName").asText(), groupRouter.path("route").asText());
        assertFalse(groupRouter.path("allowConsoleSession").asBoolean());

        JsonNode projectAssistant = findBy(arr, "instanceRole", "PROJECT_ROUTER");
        assertEquals(route.path("modelName").asText(), projectAssistant.path("route").asText());
        assertTrue(projectAssistant.path("allowConsoleSession").asBoolean());

        long completions = 0;
        for (JsonNode item : arr) {
            if ("completions".equals(item.path("type").asText())) {
                completions++;
                assertFalse(item.path("businessType").asText().isBlank());
                assertFalse(item.path("promptSystem").asText().isBlank());
                assertFalse(item.path("promptUser").asText().isBlank());
            }
        }
        assertEquals(8, completions);
    }

    private static JsonNode findBy(JsonNode arr, String field, String value) {
        for (JsonNode item : arr) {
            if (value.equals(item.path(field).asText())) {
                return item;
            }
        }
        throw new AssertionError("not found: " + field + "=" + value);
    }

    private static String extractTemplate(String sql) {
        String marker = "'tenant.resource-template',";
        int markerIndex = sql.indexOf(marker);
        if (markerIndex < 0) {
            throw new AssertionError("tenant.resource-template INSERT not found");
        }
        int start = sql.indexOf('\'', markerIndex + marker.length());
        start = sql.indexOf('[', start);
        int end = sql.indexOf("]'", start);
        if (start < 0 || end < 0) {
            throw new AssertionError("tenant.resource-template JSON array not found");
        }
        return sql.substring(start, end + 1).replace("''", "'");
    }
}
