package com.buukle.agent.instance.dtvo.vo;

import com.fasterxml.jackson.annotation.JsonAnyGetter;

import java.io.Serializable;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Batch reasoning lookup returned to the admin UI.
 *
 * <p>The JSON contract stays an object keyed by run id; the method surface no longer returns
 * {@code Map}. The internal map is a field and is exposed to Jackson through {@link JsonAnyGetter}.
 */
public class RunReasoningBatchVO implements Serializable {

    @JsonAnyGetter
    private final Map<Long, String> reasoning;

    public RunReasoningBatchVO(Map<Long, String> reasoning) {
        this.reasoning = reasoning == null ? new LinkedHashMap<>() : reasoning;
    }

    /** Returns the reasoning text for a run, or null when absent. */
    public String get(Long runId) {
        return runId == null ? null : reasoning.get(runId);
    }

    public boolean isEmpty() {
        return reasoning.isEmpty();
    }
}
