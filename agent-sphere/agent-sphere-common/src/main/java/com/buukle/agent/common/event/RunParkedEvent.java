package com.buukle.agent.common.event;

/** Emitted after a run has durably committed its PARKED state and suspension batch. */
public class RunParkedEvent {
    private final Long sessionId;
    private final Long runId;
    private final Long suspensionId;

    public RunParkedEvent(Long sessionId, Long runId, Long suspensionId) {
        this.sessionId = sessionId;
        this.runId = runId;
        this.suspensionId = suspensionId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public Long getRunId() {
        return runId;
    }

    public Long getSuspensionId() {
        return suspensionId;
    }
}
