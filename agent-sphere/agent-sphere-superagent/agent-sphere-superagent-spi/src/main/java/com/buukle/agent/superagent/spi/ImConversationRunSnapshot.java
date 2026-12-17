package com.buukle.agent.superagent.spi;

/**
 * Minimal active-execution snapshot for an IM conversation thread.
 *
 * <p>Either a runtime run ({@code sessionId}/{@code runId}) or a local device task
 * ({@code taskId}) may be present, or none when the conversation is idle.
 */
public record ImConversationRunSnapshot(
        Long sessionId,
        Long runId,
        Long agentId,
        Long taskId
) {

    public static ImConversationRunSnapshot inactive() {
        return new ImConversationRunSnapshot(null, null, null, null);
    }

    public boolean active() {
        return runId != null || taskId != null;
    }
}
