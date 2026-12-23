package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verify that the consolidated V1 baseline's tenant.resource-template is valid JSON under PostgreSQL
 * standard_conforming_strings=on semantics (V62 once corrupted JSON through Java double-backslash escaping; prevent a recurrence).
 */
class DefaultResourceTemplateMigrationTest {

    @Test
    void v1ResourceTemplateShouldBeValidJsonAfterPostgresLiteralSemantics() throws Exception {
        String sql = new ClassPathResource("db/migration/V1__init.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        String stored = extractTemplate(sql);
        assertFalse(stored.contains("\\\\"), "stored template must not contain double backslashes");

        JsonNode arr = JsonUtils.getMapper().readTree(stored);
        assertTrue(arr.isArray());
        assertEquals(12, arr.size());
        for (JsonNode item : arr) {
            assertTrue(item.has("type"));
        }

        JsonNode resumeParse = findBy(arr, "businessType", "resume_parse");
        JsonNode config = JsonUtils.getMapper().readTree(resumeParse.get("config").asText());
        assertEquals(0.1, config.get("temperature").asDouble());
        assertFalse(config.get("thinking").asBoolean());

        JsonNode profileGenerate = findBy(arr, "businessType", "profile_generate");
        JsonNode outputSchema = JsonUtils.getMapper().readTree(profileGenerate.get("outputSchema").asText());
        JsonNode properties = outputSchema.path("properties");
        for (String field : new String[] {"hard", "target", "experience", "ability", "character",
                "keywords", "search", "preference", "aiSummary"}) {
            assertTrue(properties.has(field), "profile_generate output schema must contain " + field);
        }
        assertFalse(profileGenerate.path("promptSystem").asText().isBlank());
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
