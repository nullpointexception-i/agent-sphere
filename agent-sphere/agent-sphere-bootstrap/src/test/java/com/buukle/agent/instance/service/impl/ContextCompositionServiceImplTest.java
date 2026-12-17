package com.buukle.agent.instance.service.impl;

import com.buukle.agent.instance.domain.AgentLlmInteractionRecord;
import com.buukle.agent.instance.domain.vo.ContextPromptPointVO;
import com.buukle.agent.instance.dtvo.vo.ContextCompositionVO;
import com.buukle.agent.instance.repository.AgentLlmInteractionRecordMapper;
import com.buukle.agent.util.json.JsonUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ContextCompositionServiceImplTest {

    @Mock
    AgentLlmInteractionRecordMapper mapper;

    @InjectMocks
    ContextCompositionServiceImpl service;

    private static Map<String, Object> map(Object... pairs) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            result.put((String) pairs[i], pairs[i + 1]);
        }
        return result;
    }

    private static String fullRequest() {
        Map<String, Object> function = map(
                "name", "search",
                "description", "Search docs",
                "parameters", map("type", "object",
                        "properties", map("q", map("type", "string"))));
        Map<String, Object> tool = map("type", "function", "function", function);

        Map<String, Object> toolCall = map(
                "id", "call-1",
                "type", "function",
                "function", map("name", "search",
                        "arguments", "{\"q\":\"context composition\"}"));

        List<Object> messages = List.of(
                map("role", "system", "content", "You are a helpful agent with a long system prompt."),
                map("role", "user", "content", "Please inspect the repository."),
                map("role", "assistant",
                        "content", "Checking files now.",
                        "reasoning_content", "Think step by step.",
                        "tool_calls", List.of(toolCall)),
                map("role", "tool", "tool_call_id", "call-1",
                        "content", "{\"matches\": [1, 2, 3]}"),
                map("role", "system",
                        "content", "[Conversation summary]\nEarlier we discussed the architecture."),
                map("role", "system", "content", "Project context: active branch and constraints."),
                map("role", "user", "content", List.of(
                        map("type", "text", "text", "Look at this screenshot."),
                        map("type", "image_url", "image_url", map("url", "data:image/png;base64,AAAA")))));

        Map<String, Object> root = new LinkedHashMap<>();
        root.put("model", "test-model");
        root.put("tools", List.of(tool));
        root.put("messages", messages);
        return JsonUtils.toJson(root);
    }

    private AgentLlmInteractionRecord record(String body, Integer promptTokens) {
        AgentLlmInteractionRecord rec = new AgentLlmInteractionRecord();
        rec.setId(42L);
        rec.setRunId(7L);
        rec.setSessionId(1L);
        rec.setTurnNo(3);
        rec.setModelName("test-model");
        rec.setRequestBody(body);
        rec.setPromptTokens(promptTokens);
        rec.setCreatedAt(LocalDateTime.of(2026, 1, 2, 3, 4, 5));
        return rec;
    }

    @Test
    void composesAllCategoriesAndCalibratesToActualPromptTokens() {
        when(mapper.selectLatestContextRecord(1L, "CHAT_REPLY"))
                .thenReturn(record(fullRequest(), 50_000));

        ContextCompositionVO vo = service.compose(1L);

        assertTrue(vo.getAvailable());
        assertEquals(50_000L, vo.getTotalTokens());
        assertEquals(42L, vo.getInteractionId());
        assertEquals(7L, vo.getRunId());
        assertEquals("2026-01-02 03:04:05", vo.getRecordedAt());
        long sum = vo.getCategories().stream().mapToLong(c -> c.getTokens()).sum();
        assertEquals(50_000L, sum, "calibrated categories must add up to prompt_tokens");
        Set<String> keys = vo.getCategories().stream().map(ContextCompositionVO.CategoryVO::getKey)
                .collect(Collectors.toSet());
        assertEquals(Set.of("system", "tools", "contextRules", "messages",
                "toolResults", "summary", "thinking", "images"), keys);
        for (ContextCompositionVO.CategoryVO category : vo.getCategories()) {
            assertTrue(category.getTokens() > 0, category.getKey() + " should be positive");
        }
    }

    @Test
    void returnsUnavailableWhenRequestBodyCannotBeParsed() {
        when(mapper.selectLatestContextRecord(1L, "CHAT_REPLY"))
                .thenReturn(record("not-json", 1_000));

        ContextCompositionVO vo = service.compose(1L);

        assertFalse(vo.getAvailable());
        assertNull(vo.getTotalTokens());
        assertTrue(vo.getCategories().isEmpty());
        assertEquals(42L, vo.getInteractionId());
    }

    @Test
    void classifiesSummaryAndRulesWhenSystemMessagesAppearInOrder() {
        String body = JsonUtils.toJson(map("messages", List.of(
                map("role", "system", "content", "main prompt"),
                map("role", "system", "content", "[Current run summary]\ntail summary"),
                map("role", "system", "content", "extra rules"))));
        when(mapper.selectLatestContextRecord(1L, "CHAT_REPLY")).thenReturn(record(body, 1_000));

        ContextCompositionVO vo = service.compose(1L);

        Map<String, Long> byKey = vo.getCategories().stream()
                .collect(Collectors.toMap(ContextCompositionVO.CategoryVO::getKey,
                        ContextCompositionVO.CategoryVO::getTokens));
        assertTrue(byKey.containsKey("system"));
        assertTrue(byKey.containsKey("summary"));
        assertTrue(byKey.containsKey("contextRules"));
        assertFalse(byKey.containsKey("messages"));
        assertEquals(1_000L, byKey.values().stream().mapToLong(Long::longValue).sum());
    }

    @Test
    void returnsUnavailableWithoutLatestRecordButKeepsChronologicalHistory() {
        ContextPromptPointVO newer = new ContextPromptPointVO();
        newer.setId(9L);
        newer.setRunId(2L);
        newer.setTurnNo(1);
        newer.setPromptTokens(30_000);
        newer.setCreatedAt("2026-01-02 10:00:00");
        ContextPromptPointVO older = new ContextPromptPointVO();
        older.setId(8L);
        older.setRunId(1L);
        older.setTurnNo(2);
        older.setPromptTokens(20_000);
        older.setCreatedAt("2026-01-01 10:00:00");
        when(mapper.selectRecentContextPromptPoints(1L, "CHAT_REPLY", 50))
                .thenReturn(List.of(newer, older));

        ContextCompositionVO vo = service.compose(1L);

        assertFalse(vo.getAvailable());
        assertTrue(vo.getCategories().isEmpty());
        assertEquals(2, vo.getHistory().size());
        assertEquals(8L, vo.getHistory().get(0).getInteractionId());
        assertEquals(20_000L, vo.getHistory().get(0).getPromptTokens());
        assertEquals(9L, vo.getHistory().get(1).getInteractionId());
    }

    @Test
    void returnsUnavailableWhenPromptTokensMissing() {
        when(mapper.selectLatestContextRecord(1L, "CHAT_REPLY"))
                .thenReturn(record(fullRequest(), null));

        ContextCompositionVO vo = service.compose(1L);

        assertFalse(vo.getAvailable());
        assertTrue(vo.getCategories().isEmpty());
    }
}
