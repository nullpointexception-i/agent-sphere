package com.buukle.agent.instance.service.impl;

import com.buukle.agent.common.constant.LlmRoles;
import com.buukle.agent.instance.domain.AgentLlmInteractionRecord;
import com.buukle.agent.instance.domain.vo.ContextPromptPointVO;
import com.buukle.agent.instance.dtvo.vo.ContextCompositionVO;
import com.buukle.agent.instance.dtvo.vo.ContextCompositionVO.CategoryVO;
import com.buukle.agent.instance.dtvo.vo.ContextCompositionVO.HistoryPointVO;
import com.buukle.agent.instance.repository.AgentLlmInteractionRecordMapper;
import com.buukle.agent.instance.service.ContextCompositionService;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.loader.HistoryLoader;
import com.buukle.agent.runtime.kernel.service.CompactionService;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Derives the context window composition from the latest main Agent LLM request body.
 *
 * <p>Requests persist the exact messages/tools sent to the model, so the category estimates use the
 * same character/image heuristics as {@link CompactionService}, then scale proportionally to the
 * latest real {@code prompt_tokens} so all categories add up to the actual current context size.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ContextCompositionServiceImpl implements ContextCompositionService {

    private static final ObjectMapper JSON = JsonUtils.getMapper();
    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    /** Main Agent question/answer turn (matches the persisted value of kernel LlmInteractionType.CHAT_REPLY). */
    private static final String INTERACTION_TYPE_CHAT_REPLY = "CHAT_REPLY";
    private static final int TREND_LIMIT = 50;

    private static final String FIELD_MESSAGES = "messages";
    private static final String FIELD_TOOLS = "tools";
    private static final String FIELD_ROLE = "role";
    private static final String FIELD_CONTENT = "content";
    private static final String FIELD_REASONING = "reasoning_content";
    private static final String FIELD_TOOL_CALLS = "tool_calls";
    private static final String FIELD_FUNCTION = "function";
    private static final String FIELD_ARGUMENTS = "arguments";
    private static final String FIELD_TEXT = "text";
    private static final String FIELD_TYPE = "type";
    private static final String FIELD_IMAGE_URL = "image_url";
    private static final String PART_TYPE_IMAGE_URL = "image_url";

    public static final String KEY_SYSTEM = "system";
    public static final String KEY_TOOLS = "tools";
    public static final String KEY_CONTEXT_RULES = "contextRules";
    public static final String KEY_MESSAGES = "messages";
    public static final String KEY_TOOL_RESULTS = "toolResults";
    public static final String KEY_SUMMARY = "summary";
    public static final String KEY_THINKING = "thinking";
    public static final String KEY_IMAGES = "images";

    private static final List<String> CATEGORY_ORDER = List.of(
            KEY_SYSTEM, KEY_TOOLS, KEY_CONTEXT_RULES, KEY_MESSAGES,
            KEY_TOOL_RESULTS, KEY_SUMMARY, KEY_THINKING, KEY_IMAGES);

    private final AgentLlmInteractionRecordMapper mapper;

    @Override
    public ContextCompositionVO compose(Long sessionId) {
        ContextCompositionVO vo = new ContextCompositionVO();
        vo.setSessionId(sessionId);
        vo.setAvailable(false);
        vo.setHistory(loadHistory(sessionId));

        AgentLlmInteractionRecord record = mapper.selectLatestContextRecord(sessionId, INTERACTION_TYPE_CHAT_REPLY);
        if (record == null || record.getRequestBody() == null || record.getRequestBody().isBlank()) {
            return vo;
        }
        vo.setInteractionId(record.getId());
        vo.setRunId(record.getRunId());
        vo.setTurnNo(record.getTurnNo());
        vo.setModelName(record.getModelName());
        if (record.getCreatedAt() != null) {
            vo.setRecordedAt(record.getCreatedAt().format(DTF));
        }

        List<CategoryVO> rawCategories = parseRawCategories(record.getRequestBody());
        if (rawCategories == null || rawCategories.isEmpty()) {
            return vo;
        }
        long totalRaw = rawCategories.stream().mapToLong(CategoryVO::getTokens).sum();
        Long actualPrompt = record.getPromptTokens() != null ? record.getPromptTokens().longValue() : null;
        if (totalRaw <= 0 || actualPrompt == null || actualPrompt <= 0) {
            return vo;
        }

        List<CategoryVO> categories = scaleToActual(rawCategories, totalRaw, actualPrompt);
        if (categories.isEmpty()) {
            return vo;
        }
        vo.setTotalTokens(actualPrompt);
        vo.setCategories(categories);
        vo.setAvailable(true);
        return vo;
    }

    private List<HistoryPointVO> loadHistory(Long sessionId) {
        List<ContextPromptPointVO> points = mapper.selectRecentContextPromptPoints(
                sessionId, INTERACTION_TYPE_CHAT_REPLY, TREND_LIMIT);
        if (points == null || points.isEmpty()) {
            return new ArrayList<>();
        }
        List<ContextPromptPointVO> chronological = new ArrayList<>(points);
        Collections.reverse(chronological);
        List<HistoryPointVO> history = new ArrayList<>(chronological.size());
        for (ContextPromptPointVO point : chronological) {
            if (point == null || point.getPromptTokens() == null) {
                continue;
            }
            history.add(new HistoryPointVO(
                    point.getId(),
                    point.getRunId(),
                    point.getTurnNo(),
                    point.getPromptTokens().longValue(),
                    point.getCreatedAt()));
        }
        return history;
    }

    /** Parses messages/tools into raw category token estimates; null when the request body is not valid JSON. */
    private List<CategoryVO> parseRawCategories(String requestBody) {
        JsonNode root;
        try {
            root = JSON.readTree(requestBody);
        } catch (Exception e) {
            log.debug("Context composition skipped: unreadable request body ({})", e.getMessage());
            return null;
        }
        if (root == null || !root.isObject()) {
            return null;
        }
        RawCategoryAccumulator accumulator = new RawCategoryAccumulator();
        accumulateMessages(root.get(FIELD_MESSAGES), accumulator);
        return accumulator.toRawCategories(root.get(FIELD_TOOLS));
    }

    private static void accumulateMessages(JsonNode messages, RawCategoryAccumulator accumulator) {
        if (messages == null || !messages.isArray()) {
            return;
        }
        boolean mainSystemSeen = false;
        for (JsonNode msg : messages) {
            if (msg == null || !msg.isObject()) {
                continue;
            }
            String role = msg.path(FIELD_ROLE).asText("");
            String text = extractText(msg.get(FIELD_CONTENT));
            long images = countImageParts(msg.get(FIELD_CONTENT));
            if (images > 0) {
                accumulator.addImageParts(images);
            }
            if (LlmRoles.SYSTEM.equals(role)) {
                String stripped = text.stripLeading();
                boolean summary = stripped.startsWith(RunnerConstants.HISTORY_SUMMARY_PREFIX)
                        || stripped.startsWith(HistoryLoader.RUN_SUMMARY_PREFIX.trim());
                if (summary) {
                    accumulator.addChars(KEY_SUMMARY, text.length());
                } else if (!mainSystemSeen) {
                    mainSystemSeen = true;
                    accumulator.addChars(KEY_SYSTEM, text.length());
                } else {
                    accumulator.addChars(KEY_CONTEXT_RULES, text.length());
                }
            } else if (LlmRoles.TOOL.equals(role)) {
                accumulator.addChars(KEY_TOOL_RESULTS, text.length());
                addToolCallArguments(msg.get(FIELD_TOOL_CALLS), accumulator);
            } else if (LlmRoles.ASSISTANT.equals(role)) {
                accumulator.addChars(KEY_MESSAGES, text.length());
                JsonNode reasoning = msg.get(FIELD_REASONING);
                if (reasoning != null && reasoning.isTextual()) {
                    accumulator.addChars(KEY_THINKING, reasoning.asText().length());
                }
                addToolCallArguments(msg.get(FIELD_TOOL_CALLS), accumulator);
            } else {
                accumulator.addChars(KEY_MESSAGES, text.length());
            }
        }
    }

    private static void addToolCallArguments(JsonNode toolCalls, RawCategoryAccumulator accumulator) {
        if (toolCalls == null || !toolCalls.isArray()) {
            return;
        }
        for (JsonNode call : toolCalls) {
            if (call == null || !call.isObject()) {
                continue;
            }
            JsonNode arguments = call.path(FIELD_FUNCTION).path(FIELD_ARGUMENTS);
            if (arguments.isTextual()) {
                accumulator.addChars(KEY_TOOL_RESULTS, arguments.asText().length());
            } else if (arguments.isObject()) {
                accumulator.addChars(KEY_TOOL_RESULTS, arguments.toString().length());
            }
        }
    }

    /** Text of a message content (plain string or multimodal text parts). */
    private static String extractText(JsonNode content) {
        if (content == null || content.isNull()) {
            return "";
        }
        if (content.isTextual()) {
            return content.asText();
        }
        if (content.isArray()) {
            StringBuilder sb = new StringBuilder();
            for (JsonNode part : content) {
                if (part == null) {
                    continue;
                }
                if (part.isTextual()) {
                    sb.append(part.asText());
                } else if (part.isObject()) {
                    JsonNode text = part.get(FIELD_TEXT);
                    if (text != null && text.isTextual()) {
                        sb.append(text.asText());
                    }
                }
            }
            return sb.toString();
        }
        if (content.isObject()) {
            JsonNode text = content.get(FIELD_TEXT);
            return text != null && text.isTextual() ? text.asText() : "";
        }
        return "";
    }

    private static long countImageParts(JsonNode content) {
        if (content == null || !content.isArray()) {
            return 0L;
        }
        long count = 0L;
        for (JsonNode part : content) {
            if (part != null && part.isObject()
                    && (PART_TYPE_IMAGE_URL.equals(part.path(FIELD_TYPE).asText())
                    || part.has(FIELD_IMAGE_URL))) {
                count++;
            }
        }
        return count;
    }

    /** Scales raw estimates to the real prompt_tokens; largest remainder keeps the sum exact. */
    private static List<CategoryVO> scaleToActual(List<CategoryVO> rawCategories, long totalRaw, long actual) {
        int size = rawCategories.size();
        long[] scaled = new long[size];
        double[] remainders = new double[size];
        long floorSum = 0;
        for (int i = 0; i < size; i++) {
            long raw = rawCategories.get(i).getTokens();
            double exact = raw * (double) actual / (double) totalRaw;
            scaled[i] = (long) Math.floor(exact);
            remainders[i] = exact - scaled[i];
            floorSum += scaled[i];
        }
        long remaining = actual - floorSum;
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            order.add(i);
        }
        order.sort(Comparator.comparingDouble((Integer idx) -> remainders[idx]).reversed());
        int cursor = 0;
        while (remaining > 0 && !order.isEmpty()) {
            int idx = order.get(cursor % order.size());
            scaled[idx]++;
            remaining--;
            cursor++;
        }
        List<CategoryVO> result = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            if (scaled[i] > 0) {
                result.add(new CategoryVO(rawCategories.get(i).getKey(), scaled[i]));
            }
        }
        return result;
    }

    /** Holds raw category estimates by fixed CATEGORY_ORDER index (no untyped map passed around). */
    private static final class RawCategoryAccumulator {
        private final long[] textChars = new long[CATEGORY_ORDER.size()];
        private final long[] imageTokens = new long[CATEGORY_ORDER.size()];

        void addChars(String key, long chars) {
            int index = CATEGORY_ORDER.indexOf(key);
            if (index >= 0 && chars > 0) {
                textChars[index] += chars;
            }
        }

        void addImageParts(long imageCount) {
            int index = CATEGORY_ORDER.indexOf(KEY_IMAGES);
            if (index >= 0 && imageCount > 0) {
                imageTokens[index] += imageCount * CompactionService.IMAGE_PART_TOKENS;
            }
        }

        List<CategoryVO> toRawCategories(JsonNode tools) {
            List<CategoryVO> result = new ArrayList<>();
            for (int i = 0; i < CATEGORY_ORDER.size(); i++) {
                String key = CATEGORY_ORDER.get(i);
                long tokens;
                if (KEY_TOOLS.equals(key)) {
                    long jsonChars = tools != null && tools.isArray() ? tools.toString().length() : 0L;
                    tokens = jsonChars > 0
                            ? (long) Math.ceil(jsonChars / CompactionService.JSON_TOKEN_ESTIMATE_DIVISOR) : 0L;
                } else {
                    long chars = textChars[i];
                    tokens = (chars > 0 ? (long) Math.ceil(chars / RunnerConstants.TOKEN_ESTIMATE_DIVISOR) : 0L)
                            + imageTokens[i];
                }
                if (tokens > 0) {
                    result.add(new CategoryVO(key, tokens));
                }
            }
            return result;
        }
    }
}
