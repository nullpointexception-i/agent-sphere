package com.buukle.agent.common.event;

/** Emitted when a suspension condition becomes READY from a user action (clarification/approval). */
public class SuspensionReadyEvent {
    private final Long suspensionId;

    public SuspensionReadyEvent(Long suspensionId) {
        this.suspensionId = suspensionId;
    }

    public Long getSuspensionId() {
        return suspensionId;
    }
}
