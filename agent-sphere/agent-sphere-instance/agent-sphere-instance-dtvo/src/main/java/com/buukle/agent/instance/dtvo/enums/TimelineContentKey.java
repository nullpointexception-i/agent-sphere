package com.buukle.agent.instance.dtvo.enums;

/** Content key for parsing unified Timeline row {@code content} (avoids inlining magic strings in business logic). */
public enum TimelineContentKey {
    TEXT("text"),
    THINKING("thinking"),
    REPLY("reply"),
    DISPLAY_NAME("displayName"),
    DISPLAY_NAME_EN("displayNameEn"),
    STATUS("status"),
    ARGS("args"),
    ARTIFACT("artifact"),
    CLARIFICATION_ID("clarificationId"),
    APPROVAL_ID("approvalId"),
    DECISIONS("decisions"),
    TOOL_CALLS("toolCalls"),
    /** Approval source (CLOUD / DESKTOP) for TOOL_APPROVAL rows. */
    SOURCE("source"),
    TITLE("title"),
    TYPE("type"),
    MULTIPLE("multiple"),
    OPTIONS("options"),
    DESCRIPTION("description"),
    RESPONSE("response"),
    STATE("state"),
    STARTED_AT("startedAt"),
    STARTED_AT_MS("startedAtMs"),
    FINISHED_AT_MS("finishedAtMs"),
    /** Sub-agent type (SUBAGENT row). */
    AGENT_TYPE("agentType"),
    /** Sub-agent reference/identifier (SUBAGENT row). */
    AGENT_REF("agentRef"),
    DURATION_MS("durationMs"),
    MODEL_NAME("modelName"),
    /** Id of the parent tool call that triggered this sub-agent (SUBAGENT row; shared by parallel sub-agents in the same batch). */
    PARENT_TOOL_CALL_ID("parentToolCallId"),
    /** User message image attachment references ([{fileKey, contentType}]; the frontend fetches bytes by fileKey to display them). */
    IMAGES("images"),
    /** Usage aggregation ({promptTokens, completionTokens, totalTokens, cacheHitTokens, cacheMissTokens}; assistant / run_status rows). */
    USAGE("usage"),
    FEEDBACK("feedback"),
    /** Tool name (TOOL row; lets the frontend recognize internal protocol tools such as finish/builtin_12). */
    TOOL_NAME("toolName"),
    /** Standardized tool metadata (durationMs / statusCode / chars / exitCode / server …). */
    META("meta"),
    /** Background job fields (BACKGROUND_JOB row). */
    JOB_ID("jobId"),
    CALL_ID("callId"),
    ERROR_CODE("errorCode"),
    ERROR_MESSAGE("errorMessage"),
    CAN_STOP("canStop"),
    FINISHED_AT("finishedAt"),
    /** Active-run input message id (USER row whose body comes from agent_input_message). */
    MESSAGE_ID("messageId"),
    /** Active-run input mode snapshot (APPEND / INTERRUPT). */
    INPUT_MODE("mode"),
    /** Active-run input lifecycle status (PENDING / DISPATCHING / ...). */
    INPUT_STATUS("inputStatus"),
    /** Cancellation/withdrawal reason (WITHDRAWN / SUPERSEDED / USER_STOP ...). */
    CANCEL_REASON("cancelReason"),
    /** Prompt origin of a USER row (V220): USER / BACKGROUND / SYSTEM. */
    PROMPT_SOURCE("promptSource"),
    /** Running sync callback tool can be moved to background observation. */
    BACKGROUNDABLE("backgroundable"),
    /** Tool call was moved to background observation. */
    BACKGROUNDED("backgrounded"),
    /** Tool-call record primary key (used by the card background action). */
    TOOL_CALL_RECORD_ID("toolCallRecordId");

    private final String code;

    TimelineContentKey(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}