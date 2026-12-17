package com.buukle.agent.runtime.kernel.port.vo;

import com.buukle.agent.common.event.EventType;

/** Realtime refresh signal for session-level LLM usage aggregation. */
public enum UsageEventType implements EventType {
    USAGE_UPDATED("usage_updated");

    private final String value;

    UsageEventType(String value) {
        this.value = value;
    }

    @Override
    public String value() {
        return value;
    }
}
