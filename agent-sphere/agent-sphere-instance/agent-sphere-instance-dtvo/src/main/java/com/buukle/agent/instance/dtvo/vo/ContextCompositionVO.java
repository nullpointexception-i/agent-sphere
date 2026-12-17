package com.buukle.agent.instance.dtvo.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

/** Current context window composition of a session, calibrated against the latest real prompt_tokens. */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ContextCompositionVO implements Serializable {

    private Long sessionId;
    /** True when the latest main Agent request body was parsed and calibrated; false renders the empty state. */
    private Boolean available;
    private Long interactionId;
    private Long runId;
    private Integer turnNo;
    private String modelName;
    private String recordedAt;
    /** Current context tokens (equals the latest main Agent prompt_tokens when available). */
    private Long totalTokens;
    /** Category token breakdown; non-empty only when available. */
    private List<CategoryVO> categories = new ArrayList<>();
    /** Recent main Agent prompt token history in chronological order (oldest first). */
    private List<HistoryPointVO> history = new ArrayList<>();

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CategoryVO implements Serializable {
        private String key;
        private Long tokens;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HistoryPointVO implements Serializable {
        private Long interactionId;
        private Long runId;
        private Integer turnNo;
        private Long promptTokens;
        private String createdAt;
    }
}
