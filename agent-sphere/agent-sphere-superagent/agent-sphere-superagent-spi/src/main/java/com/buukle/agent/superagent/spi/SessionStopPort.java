package com.buukle.agent.superagent.spi;

/**
 * Stops the active run of one runtime session under the runtime's internal system context.
 *
 * <p>Used by system/IM callers that are not the session owner; the implementation elevates only
 * for the stop call so normal console ownership checks are not weakened.
 */
public interface SessionStopPort {

    void stopSession(Long sessionId);
}
