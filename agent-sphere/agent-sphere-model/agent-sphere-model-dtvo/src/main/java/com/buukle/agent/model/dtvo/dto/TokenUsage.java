package com.buukle.agent.model.dtvo.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.Data;

import java.io.Serializable;
import java.util.Map;

/**
 * Normalized call usage (provider-agnostic), used for persistence and aggregate statistics.
 *
 * <p>Compatible with each provider's usage shape:
 * <ul>
 *   <li>DeepSeek: top-level prompt_tokens / prompt_cache_hit_tokens / prompt_cache_miss_tokens;
 *       newer versions nest prompt_tokens_details.cached_tokens and
 *       completion_tokens_details.reasoning_tokens;</li>
 *   <li>OpenAI: the hit count lives in prompt_tokens_details.cached_tokens.</li>
 * </ul>
 *
 * <p>Dynamic provider JSON is parsed through {@link JsonNode}; no helper returns a {@code Map}.
 */
@Data
public class TokenUsage implements Serializable {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private Integer promptTokens;
    private Integer completionTokens;
    private Integer totalTokens;
    private Integer cacheHitTokens;
    private Integer cacheMissTokens;
    private Integer reasoningTokens;

    private static int intOf(JsonNode node, String key) {
        JsonNode value = node == null ? null : node.get(key);
        if (value == null || value.isNull()) {
            return 0;
        }
        if (value.isNumber()) {
            return value.asInt();
        }
        try {
            return Integer.parseInt(value.asText());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Compatibility overload for callers that already hold a parsed JSON object. */
    public static TokenUsage from(Map<String, Object> raw) {
        if (raw == null || raw.isEmpty()) {
            return null;
        }
        JsonNode node = MAPPER.valueToTree(raw);
        return from(node);
    }

    /** Normalize from the provider's raw usage JSON; null when no usage field is present. */
    public static TokenUsage from(JsonNode raw) {
        if (raw == null || raw.isNull() || raw.size() == 0) {
            return null;
        }
        int prompt = intOf(raw, "prompt_tokens");
        int completion = intOf(raw, "completion_tokens");
        int total = intOf(raw, "total_tokens");
        if (total == 0 && (prompt > 0 || completion > 0)) {
            total = prompt + completion;
        }
        if (prompt == 0 && completion == 0 && total == 0 && !raw.has("prompt_tokens")
                && !raw.has("completion_tokens") && !raw.has("total_tokens")) {
            return null;
        }

        JsonNode promptDetails = raw.path("prompt_tokens_details");
        JsonNode completionDetails = raw.path("completion_tokens_details");
        boolean hasRawTopLevel = raw.has("prompt_cache_hit_tokens")
                || raw.has("prompt_cache_miss_tokens");

        int cacheHit = 0;
        if (raw.has("prompt_cache_hit_tokens")) {
            cacheHit = intOf(raw, "prompt_cache_hit_tokens");
        } else if (promptDetails.has("cached_tokens")) {
            cacheHit = intOf(promptDetails, "cached_tokens");
        }
        int cacheMiss = 0;
        if (raw.has("prompt_cache_miss_tokens")) {
            cacheMiss = intOf(raw, "prompt_cache_miss_tokens");
        } else if (hasRawTopLevel || promptDetails.has("cached_tokens")) {
            cacheMiss = Math.max(0, prompt - cacheHit);
        }
        int reasoning = 0;
        if (completionDetails.has("reasoning_tokens")) {
            reasoning = intOf(completionDetails, "reasoning_tokens");
        } else if (promptDetails.has("reasoning_tokens")) {
            reasoning = intOf(promptDetails, "reasoning_tokens");
        }

        TokenUsage u = new TokenUsage();
        u.setPromptTokens(prompt);
        u.setCompletionTokens(completion);
        u.setTotalTokens(total);
        if (cacheHit > 0 || cacheMiss > 0 || raw.has("prompt_cache_hit_tokens")
                || raw.has("prompt_cache_miss_tokens") || promptDetails.has("cached_tokens")) {
            u.setCacheHitTokens(cacheHit);
            u.setCacheMissTokens(cacheMiss);
        }
        if (reasoning > 0) {
            u.setReasoningTokens(reasoning);
        }
        return u;
    }
}
