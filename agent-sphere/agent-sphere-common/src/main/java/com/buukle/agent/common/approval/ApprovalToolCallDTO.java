package com.buukle.agent.common.approval;

import com.buukle.agent.common.constant.ToolApprovalScope;

/**
 * One tool call inside an L2 approval batch.
 *
 * <p>Stored as JSON text by {@code JacksonTypeHandler}, but represented as a typed list
 * throughout the domain, API, runtime events, and cards. {@code pending == null} is
 * treated as pending for rows written before the flag existed.
 */
public record ApprovalToolCallDTO(
        String callId,
        String toolRef,
        String toolName,
        String displayName,
        String displayNameEn,
        String securityLevel,
        String action,
        String arguments,
        ToolApprovalScope approvalScope,
        Boolean pending
) {
    /** Missing flag (rows written before the field existed) means pending. */
    public boolean countsAsPending() {
        return pending == null || pending;
    }
}
