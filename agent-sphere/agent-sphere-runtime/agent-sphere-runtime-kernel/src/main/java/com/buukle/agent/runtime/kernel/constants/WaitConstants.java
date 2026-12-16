package com.buukle.agent.runtime.kernel.constants;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;

/**
 * Constants for the global wait tool.
 *
 * <p>wait does not follow the usual "sleep N seconds then return" tool semantics; it is **suspend-resume**: the tool writes only one
 * {@code agent_pending_wait} row and returns immediately, then SessionRunner decides and breaks out of the loop,
 * and {@code PendingWaitWakeScheduler} wakes the run when due. This way the wait occupies no virtual thread,
 * no maxParallel slot, and is not bound by tool.execution-timeout / step.execution-timeout —
 * those two are exactly why "waiting more than 60s" gets cut off under normal tool semantics.
 *
 * <p>The shape deliberately follows {@link ChatClarification} (no separate Maven module, no SPI bean):
 * constants + hand-written schema + explicit registration in ContextPreparer + interception in ToolExecutor.
 */
public final class WaitConstants {

    public static final String INTERNAL_NAME = "wait";
    public static final String DISPLAY_NAME = "Wait";
    public static final String DISPLAY_NAME_CN = "等待";

    public static final String TOOL_NAME = InstanceCapabilityEnum.LLM_PREFIX_BUILTIN + BuiltinToolEnum.WAIT.getId();

    /** Status returned by the tool; outside the loop SessionRunner uses it to decide "this turn should suspend rather than go back to the model". */
    public static final String STATUS_WAITING = "waiting";

    public static final String JSON_STATUS = "status";
    public static final String JSON_WAIT_MS = "wait_ms";
    /** wait tool argument: optional background job to wait for instead of a fixed duration. */
    public static final String JSON_JOB_ID = "jobId";
    /** wait tool argument: milliseconds (required for a time wait, optional timeout for a job wait). */
    public static final String JSON_MS = "ms";

    /**
     * Single wait cap (10 minutes). Suspension itself is not bound by tool/step timeouts, but the model can suspend repeatedly,
     * and without a cap that would hand it an unbounded idle window.
     */
    public static final int MAX_WAIT_MS = 600_000;

    public static final int MIN_WAIT_MS = 100;

    /** Default timeout bound for wait(jobId) when the model omits ms; the job settle wakes the run much earlier. */
    public static final int DEFAULT_JOB_WAIT_MS = 120_000;

    /** Suspend kind for wait(jobId): the pending wait record's reason stores the jobId. */
    public static final String KIND_JOB = com.buukle.agent.common.constant.PendingWaitKind.JOB;

    /** Resume user message when a job wait wakes because the job settled. */
    public static final String JOB_RESUME_SETTLED_FORMAT =
            "[Background job %s finished (status=%s). Its result is in the wait tool result above.]";

    /** Resume user message when the job wait timed out while the job is still running. */
    public static final String JOB_RESUME_TIMEOUT_FORMAT =
            "[Background job %s is still running after %dms; the wait timed out. Its result will be delivered automatically when it settles.]";

    /** Fallback resume message when the wait tool result could not be updated before the resume. */
    public static final String JOB_RESUME_READ_FORMAT =
            "[Background job %s finished. Read its result with read_tool_result (callId=%s).]";

    /** Wait tool result recorded on wake when the timeout fired before the job settled. */
    public static final String JOB_TIMEOUT_RESULT_FORMAT =
            "{\"status\":\"timeout\",\"jobId\":\"%s\",\"message\":\"Background job is still running\"}";

    /** Sibling wait tool result filled when another condition in the same suspension batch resolved first. */
    public static final String SUPERSEDED_RESULT =
            "{\"status\":\"superseded\",\"reason\":\"another suspension condition resolved first\"}";

    /** Wait tool result recorded on wake when a settled job has no payload (rare). */
    public static final String JOB_EMPTY_RESULT_FORMAT =
            "{\"status\":\"%s\",\"jobId\":\"%s\"}";

    public static final String UNKNOWN_JOB_STATUS = "unknown";

    /**
     * Prefix fed back to the model on wake.
     *
     * <p>The wording matters: **never treat "waited" as "ready"**: waiting only gives the page time,
     * it guarantees no state change. If the model wakes up and assumes rendering finished, it will act on a stale page —
     * the same lesson repeatedly emphasized by the getContent(mode:ready) flow: "always re-check after waiting".
     */
    public static final String WAIT_RESUME_PREFIX =
            "[Waited the requested time. The page had time to settle but you do NOT know its current state — "
                    + "re-read it with getContent before acting; do NOT assume the wait changed anything, "
                    + "and do NOT re-issue the same wait]: ";

    public static final String DESCRIPTION =
            "Pause this run for a fixed number of milliseconds, or until a background job settles. "
                    + "Use jobId (returned by an async tool receipt) to wait for that background job: the tool suspends "
                    + "and returns the job result as its result as soon as the job settles; ms is then optional and acts as "
                    + "a timeout (default 120000, max 600000). Prefer wait(jobId) over polling read_tool_result or calling "
                    + "wait(ms) to wait for a job. "
                    + "With ms only: use it ONLY to give dynamic content time to appear or settle (dropdown flyouts, "
                    + "re-renders, async result counts). NEVER use it as a substitute for waiting for a specific condition — "
                    + "for that use getContent(mode=ready, selectors:[...], waitMs) and check `ready`. Waiting never "
                    + "guarantees the page is ready: after waking you MUST re-read the current state before acting, and "
                    + "must NOT repeat the same wait if it already elapsed.";

    /** Value persisted in agent_pending_wait.status before the condition fires. */
    public static final String WAITING_STATUS = "WAITING";
    /** Legacy alias retained for callers/tests; new rows are written as WAITING. */
    public static final String PENDING_STATUS = WAITING_STATUS;
    /** Condition satisfied and result captured; waiting for the Dispatcher. */
    public static final String READY_STATUS = "READY";
    /** Condition result injected into the resumed run. */
    public static final String CONSUMED_STATUS = "CONSUMED";
    /** Sibling condition closed because another condition in the same suspension won. */
    public static final String SUPERSEDED_STATUS = "SUPERSEDED";
    /** Legacy state used by old wake-release helpers. */
    public static final String RESUMED_STATUS = "RESUMED";
    /** Cancel a suspension when the run is stopped: once set, the waker (listDue/claimForResume only accept PENDING) will not resume the run. */
    public static final String CANCELLED_STATUS = "CANCELLED";
    /** Resume retry limit exceeded: set this status and emit the run terminal event so the run is not stuck in WAITING forever. */
    public static final String FAILED_STATUS = "FAILED";

    public static final String OUTCOME_SETTLED = "SETTLED";
    public static final String OUTCOME_TIMED_OUT = "TIMED_OUT";
    public static final String OUTCOME_ELAPSED = "ELAPSED";
    public static final String OUTCOME_ANSWERED = "ANSWERED";
    public static final String OUTCOME_APPROVED = "APPROVED";
    public static final String OUTCOME_DENIED = "DENIED";

    /** Suspend kind: the wait builtin tool (on wake, append the tool result + a synthetic user message). */
    public static final String KIND_WAIT = com.buukle.agent.common.constant.PendingWaitKind.WAIT;
    /** Suspension kind: graded retry after a transient LLM failure (on wake, no tool result and no synthetic user message). */
    public static final String KIND_LLM_RETRY = com.buukle.agent.common.constant.PendingWaitKind.LLM_RETRY;
    public static final String KIND_CLARIFICATION = "CLARIFICATION";
    public static final String KIND_TOOL_APPROVAL = "TOOL_APPROVAL";

    /** Resume retry limit for a single wait record (the cron runs every 10s, so about 5 retries within ~50s). */
    public static final int MAX_RESUME_ATTEMPTS = 5;

    private WaitConstants() {
    }
}