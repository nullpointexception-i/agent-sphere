package com.buukle.agent.instance.dtvo.event;

/** Published after a background job is detached from foreground observation so executors can adopt background semantics. */
public record BackgroundJobDetachedEvent(String jobId,
                                         Long sessionId,
                                         Long runId,
                                         String callId,
                                         String toolName,
                                         Long connectionId,
                                         String channel) {
}
