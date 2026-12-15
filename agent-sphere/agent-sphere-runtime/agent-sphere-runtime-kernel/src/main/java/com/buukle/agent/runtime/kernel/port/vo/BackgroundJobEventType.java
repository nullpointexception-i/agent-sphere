package com.buukle.agent.runtime.kernel.port.vo;

import com.buukle.agent.common.event.EventType;

/** Runtime SSE timeline event types for background job cards. */
public enum BackgroundJobEventType implements EventType {
    BACKGROUND_JOB_UPDATED("background_job_updated");

    private final String value;

    BackgroundJobEventType(String value) {
        this.value = value;
    }

    @Override
    public String value() {
        return value;
    }
}
