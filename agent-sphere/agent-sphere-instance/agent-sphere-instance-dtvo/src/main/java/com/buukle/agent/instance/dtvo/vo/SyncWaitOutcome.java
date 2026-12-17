package com.buukle.agent.instance.dtvo.vo;

import java.io.Serializable;

/**
 * Outcome of a synchronous callback tool wait.
 *
 * <p>Detached wins even when the converted job already reached a terminal state: the final result
 * then belongs exclusively to the background notification path, while the original tool call only
 * receives a running receipt.
 */
public sealed interface SyncWaitOutcome extends Serializable {

    BackgroundJobVO job();

    record Terminal(BackgroundJobVO job) implements SyncWaitOutcome {
    }

    record Detached(BackgroundJobVO job) implements SyncWaitOutcome {
    }

    record TimedOut(BackgroundJobVO job) implements SyncWaitOutcome {
    }
}
