package com.buukle.agent.common.event;

/** Local Spring event emitted after a SessionRunner loop exits and releases the session state lock. */
public class SessionRunLoopExitedEvent {
    private final Long sessionId;

    public SessionRunLoopExitedEvent(Long sessionId) {
        this.sessionId = sessionId;
    }

    public Long getSessionId() {
        return sessionId;
    }
}
