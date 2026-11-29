package com.buukle.agent.tasks.dtvo;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;

/**
 * Lenient JSON deserializer: accepts both an inline JSON object and a JSON string containing an
 * object (Bole encodes the whole parameter as a string). Returns {@link JsonNode} instead of a
 * {@code Map}, keeping dynamic task payloads typed as a JSON tree.
 */
public class LenientJsonNodeDeserializer extends JsonDeserializer<JsonNode> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public JsonNode deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        if (p.currentToken() == null) {
            p.nextToken();
        }
        if (p.currentToken().isStructStart()) {
            return p.getCodec().readTree(p);
        }
        String raw = p.getValueAsString();
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IOException("Invalid JSON string for task payload: " + e.getMessage(), e);
        }
    }
}
