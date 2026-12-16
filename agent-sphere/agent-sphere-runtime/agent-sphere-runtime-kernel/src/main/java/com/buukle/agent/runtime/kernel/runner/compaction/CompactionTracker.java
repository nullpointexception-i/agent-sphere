package com.buukle.agent.runtime.kernel.runner.compaction;

import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.contract.CompactionOutcome;
import lombok.extern.slf4j.Slf4j;

/**
 * Per-run compaction bookkeeping: retry budget, consecutive-failure disable switch and
 * run-local counters. Compaction is session-wide; this tracker only decides whether the current
 * loop should bypass a soft threshold right after a compaction or resume from a compacted baseline.
 */
@Slf4j
public final class CompactionTracker {

    private int retries;
    private int consecutiveFailures;
    private int runAttempts;
    private int runCount;
    private int lastRunLoop = -1000;
    private int skipLoop = Integer.MIN_VALUE;
    private boolean disabled;
    private boolean runCompacted;

    public CompactionTracker(int runCount) {
        this(runCount, 0);
    }

    public CompactionTracker(int runCount, int currentLoop) {
        this.runCount = runCount;
        if (runCount > 0) {
            this.runCompacted = true;
            this.lastRunLoop = currentLoop;
            this.skipLoop = currentLoop;
        }
    }

    /** @return true when history should be reassembled; false when the turn must be sent as-is. */
    public boolean onCompacted(CompactionOutcome outcome, Long runId, int loopCount) {
        if (outcome != CompactionOutcome.COMPLETED) {
            retries++;
            consecutiveFailures++;
            if (consecutiveFailures >= RunnerConstants.MAX_CONSECUTIVE_COMPACTION_FAILURES) {
                disabled = true;
            }
            log.warn("Compaction did not make progress (outcome={}, attempts={}, consecutiveFailures={}, disabled={}) for run {}; sending oversized context",
                    outcome, retries, consecutiveFailures, disabled, runId);
            skipLoop = loopCount;
            return false;
        }
        consecutiveFailures = 0;
        return true;
    }

    public boolean onCompacted(CompactionOutcome outcome, Long runId) {
        return onCompacted(outcome, runId, lastRunLoop == -1000 ? 0 : lastRunLoop);
    }

    public void onRunCompactedWithoutMessages(Long runId, int loopCount) {
        consecutiveFailures++;
        if (consecutiveFailures >= RunnerConstants.MAX_CONSECUTIVE_COMPACTION_FAILURES) {
            disabled = true;
        }
        log.warn("Run compaction returned no rebuilt messages for run {} (consecutiveFailures={}, disabled={}); sending as-is",
                runId, consecutiveFailures, disabled);
        skipLoop = loopCount;
    }

    public void onRunCompactedWithoutMessages(Long runId) {
        onRunCompactedWithoutMessages(runId, lastRunLoop == -1000 ? 0 : lastRunLoop);
    }

    public void onRunCompacted(int loopCount, Long runId, int messageCount) {
        consecutiveFailures = 0;
        runAttempts++;
        runCount++;
        lastRunLoop = loopCount;
        runCompacted = true;
        skipLoop = loopCount;
        log.info("Session compaction applied for run {} (attempt {}, runCount {}): messages={}; "
                        + "subsequent turns use the compacted baseline until context grows again",
                runId, runAttempts, runCount, messageCount);
    }

    public void resetForToolLoop() {
        retries = 0;
    }

    /** Whether the route gate should bypass its soft threshold for this loop only. */
    public boolean shouldSkip(int loopCount) {
        return disabled || skipLoop == loopCount;
    }

    public int retries() {
        return retries;
    }

    public int consecutiveFailures() {
        return consecutiveFailures;
    }

    public int runAttempts() {
        return runAttempts;
    }

    public int runCount() {
        return runCount;
    }

    public int lastRunLoop() {
        return lastRunLoop;
    }

    public boolean disabled() {
        return disabled;
    }

    public boolean runCompacted() {
        return runCompacted;
    }

    public boolean skip() {
        return disabled;
    }
}
