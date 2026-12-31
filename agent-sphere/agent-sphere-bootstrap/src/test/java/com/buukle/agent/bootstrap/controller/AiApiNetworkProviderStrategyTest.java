package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.dto.complete.ThinkingDTO;
import com.buukle.agent.model.service.adapter.strategy.ProviderStrategy;
import com.buukle.agent.model.service.adapter.strategy.ProviderStrategyFactory;
import com.buukle.agent.model.service.adapter.strategy.impl.AiApiNetworkProviderStrategy;
import com.buukle.agent.model.service.stream.ToolStream;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AiApiNetworkProviderStrategyTest {

    private final ProviderStrategy strategy =
            new ProviderStrategyFactory(List.of(new AiApiNetworkProviderStrategy())).getStrategy("aiapi-network");

    @Test
    void factoryResolvesTheCompanyValue() {
        assertInstanceOf(AiApiNetworkProviderStrategy.class, strategy);
    }

    @Test
    void adaptRequest_keepsReasoningEffortAndDropsInternalThinkingFields() {
        ChatCompletionRequestDTO request = new ChatCompletionRequestDTO()
                .setModel("deepseek-v4.1-flash")
                .setReasoningEffort("low")
                .setThinking(new ThinkingDTO())
                .setToolStream(true)
                .setEnableThinking(true);

        strategy.adaptRequest(request);

        String json = JsonUtils.toJson(request);
        assertTrue(json.contains("\"reasoning_effort\":\"low\""), json);
        assertFalse(json.contains("thinking"), json);
        assertFalse(json.contains("tool_stream"), json);
    }

    @Test
    void adaptResponse_joinsStreamedToolCallArguments() {
        List<LLMEvent> events = new ArrayList<>();
        ToolStream toolStream = new ToolStream(events::add);

        strategy.adaptResponse(choice("{\"index\":0,\"id\":\"call_1\",\"function\":"
                + "{\"name\":\"get_weather\",\"arguments\":\"{\\\"city\\\":\"}}"), toolStream);
        strategy.adaptResponse(choice("{\"index\":0,\"function\":{\"arguments\":\"\\\"Paris\\\"}\"}}"), toolStream);

        assertEquals(List.of(new LLMEvent.ToolCall("call_1", "get_weather", "{\"city\":\"Paris\"}")),
                toolStream.finishAll());
    }

    private static JsonNode choice(String toolCall) {
        return JsonUtils.parse("{\"delta\":{\"tool_calls\":[" + toolCall + "]}}", JsonNode.class);
    }
}
