package com.buukle.agent.runtime.kernel.runner.sub;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Structured outcome of one sub-agent execution.
 *
 * <p>Execution status and error attribution are framework facts; the final text is passed through as-is
 * and is never treated as a formatting contract. A completed sub-agent with no text is still completed.
 */
public record SubRunOutcome(
        String status,
        String finalText,
        String errorCategory,
        String errorMessage,
        long durationMs,
        Long subAgentRunId,
        boolean truncated
) {

    public static final String STATUS_COMPLETED = "COMPLETED";
    public static final String STATUS_PARTIAL = "PARTIAL";
    public static final String STATUS_FAILED = "FAILED";
    public static final String STATUS_TIMEOUT = "TIMEOUT";
    public static final String STATUS_CANCELLED = "CANCELLED";

    public static final String CAT_DISABLED = "DISABLED";
    public static final String CAT_INVALID_DEFINITION = "INVALID_DEFINITION";
    public static final String CAT_LLM_ERROR = "LLM_ERROR";
    public static final String CAT_TOOL_ERROR = "TOOL_ERROR";
    public static final String CAT_TIMEOUT = "TIMEOUT";
    public static final String CAT_CANCELLED = "CANCELLED";
    public static final String CAT_UPSTREAM_FAILED = "UPSTREAM_FAILED";

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String JSON_STATUS = "status";
    private static final String JSON_RESULT = "result";
    private static final String JSON_ERROR = "error";
    private static final String JSON_ERROR_CATEGORY = "category";
    private static final String JSON_ERROR_MESSAGE = "message";
    private static final String JSON_DURATION_MS = "durationMs";
    private static final String JSON_SUB_AGENT_RUN_ID = "subAgentRunId";
    private static final String JSON_TRUNCATED = "truncated";
    private static final String NO_TEXT = "Sub-agent completed without a text response.";

    public static SubRunOutcome completed(String text, long durationMs, Long subAgentRunId) {
        return new SubRunOutcome(STATUS_COMPLETED, text != null ? text : "", null, null,
                durationMs, subAgentRunId, false);
    }

    public static SubRunOutcome partial(String text, long durationMs, Long subAgentRunId) {
        return new SubRunOutcome(STATUS_PARTIAL, text != null ? text : "", null, null,
                durationMs, subAgentRunId, false);
    }

    public static SubRunOutcome failed(String category, String message, long durationMs, Long subAgentRunId) {
        return new SubRunOutcome(STATUS_FAILED, "", category, message,
                durationMs, subAgentRunId, false);
    }

    public static SubRunOutcome timeout(String message, long durationMs, Long subAgentRunId) {
        return new SubRunOutcome(STATUS_TIMEOUT, "", CAT_TIMEOUT, message,
                durationMs, subAgentRunId, false);
    }

    public static SubRunOutcome cancelled(String message, long durationMs, Long subAgentRunId) {
        return new SubRunOutcome(STATUS_CANCELLED, "", CAT_CANCELLED, message,
                durationMs, subAgentRunId, false);
    }

    /** Completed or partially completed output is deliverable to the parent/downstream lanes. */
    public boolean delivered() {
        return STATUS_COMPLETED.equals(status) || STATUS_PARTIAL.equals(status);
    }

    public boolean hasText() {
        return finalText != null && !finalText.isBlank();
    }

    public boolean retryable() {
        return STATUS_FAILED.equals(status) && CAT_LLM_ERROR.equals(errorCategory);
    }

    /** Envelope node used in delegate tool results; business text stays untouched under "result". */
    public ObjectNode toEnvelopeNode() {
        ObjectNode node = JSON.createObjectNode();
        node.put(JSON_STATUS, status);
        if (hasText() || delivered()) {
            node.put(JSON_RESULT, finalText != null ? finalText : "");
        } else {
            node.putNull(JSON_RESULT);
        }
        if (errorCategory != null || errorMessage != null) {
            ObjectNode error = node.putObject(JSON_ERROR);
            error.put(JSON_ERROR_CATEGORY, errorCategory != null ? errorCategory : CAT_TOOL_ERROR);
            error.put(JSON_ERROR_MESSAGE, errorMessage != null ? errorMessage : "");
        } else {
            node.putNull(JSON_ERROR);
        }
        node.put(JSON_DURATION_MS, durationMs);
        if (subAgentRunId != null) {
            node.put(JSON_SUB_AGENT_RUN_ID, subAgentRunId);
        } else {
            node.putNull(JSON_SUB_AGENT_RUN_ID);
        }
        if (truncated) {
            node.put(JSON_TRUNCATED, true);
        }
        return node;
    }

    /** Text used in completed notifications; explicit placeholder when a completed run produced no text. */
    public String displayText() {
        if (delivered()) {
            return hasText() ? finalText : NO_TEXT;
        }
        if (errorMessage != null && !errorMessage.isBlank()) {
            return errorMessage;
        }
        return status;
    }
}
