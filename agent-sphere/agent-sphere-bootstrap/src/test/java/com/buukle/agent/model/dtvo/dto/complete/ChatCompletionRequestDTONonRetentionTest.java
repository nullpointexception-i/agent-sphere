package com.buukle.agent.model.dtvo.dto.complete;

import com.buukle.agent.util.json.JsonUtils;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The non-retaining marker is internal only: it must never appear in the provider wire JSON
 * (or any request-body serialization used for audit), and absent JSON must default to retaining.
 */
class ChatCompletionRequestDTONonRetentionTest {

    @Test
    void nonRetainingFlagIsNeverSerialized() {
        ChatCompletionRequestDTO request = new ChatCompletionRequestDTO();
        request.setModel("m");
        request.setNonRetaining(true);

        String json = JsonUtils.toJson(request);

        assertTrue(request.isNonRetaining());
        assertFalse(json.contains("nonRetaining"), "internal flag leaked into wire JSON: " + json);
        assertFalse(json.contains("non_retaining"), "internal flag leaked into wire JSON: " + json);
    }

    @Test
    void absentFlagDeserializesToRetainingDefault() {
        ChatCompletionRequestDTO request = JsonUtils.parse("{\"model\":\"m\"}", ChatCompletionRequestDTO.class);

        assertFalse(request.isNonRetaining());
    }
}