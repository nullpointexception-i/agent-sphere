package com.buukle.agent.common.constant;

/** Shared constants for the run-suspension state machine. */
public final class RunSuspensionConstants {

    private RunSuspensionConstants() {
    }

    public static final String STATE_PREPARING = "PREPARING";
    public static final String STATE_PARKED = "PARKED";
    public static final String STATE_CLAIMED = "CLAIMED";
    public static final String STATE_CLOSED_RESUMED = "CLOSED_RESUMED";
    public static final String STATE_CLOSED_CANCELLED = "CLOSED_CANCELLED";
    public static final String STATE_CLOSED_FAILED = "CLOSED_FAILED";

    public static final String KIND_WAIT = "WAIT";
    public static final String KIND_JOB = "JOB";
    public static final String KIND_LLM_RETRY = "LLM_RETRY";
    public static final String KIND_CLARIFICATION = "CLARIFICATION";
    public static final String KIND_TOOL_APPROVAL = "TOOL_APPROVAL";

    public static final String ACTION_WAIT_TOOL_RESULT = "WAIT_TOOL_RESULT";
    public static final String ACTION_LLM_RETRY = "LLM_RETRY";
    public static final String ACTION_CLARIFICATION = "CLARIFICATION_ANSWER";
    public static final String ACTION_TOOL_APPROVAL = "TOOL_APPROVAL";

    /** Multi-condition join policy: first READY condition wins (default). */
    public static final String JOIN_ANY = "ANY";
    /** Multi-condition join policy: resume only after every condition in the batch is READY. */
    public static final String JOIN_ALL = "ALL";

    public static int MAX_DISPATCH_ATTEMPTS = 5;

    /** Extended lease while the resumed turn is being assembled (e.g. approved tool calls). */
    public static long RESUME_LEASE_RENEW_MILLIS = 300_000L;
}
