package com.buukle.agent.common.approval;

import com.buukle.agent.common.constant.ToolApprovalDecision;

/**
 * One structured tool-approval decision.
 *
 * <p>This is the only business type for approval decisions. JSON strings are kept only at
 * persistence / external-channel boundaries and are converted here.
 */
public record ApprovalDecisionDTO(String callId, String decision) {

    public ToolApprovalDecision decisionEnum() {
        return ToolApprovalDecision.from(decision);
    }
}
