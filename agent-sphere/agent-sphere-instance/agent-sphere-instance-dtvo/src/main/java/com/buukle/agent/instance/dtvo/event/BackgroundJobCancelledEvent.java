package com.buukle.agent.instance.dtvo.event;

/** Published after a background-job cancellation commit so side channels can best-effort cancel remote work. */
public record BackgroundJobCancelledEvent(String jobId,
                                          Long sessionId,
                                          Long runId,
                                          String callId,
                                          String toolName,
                                          Long connectionId,
                                          String channel,
                                          boolean quiet) {
}
