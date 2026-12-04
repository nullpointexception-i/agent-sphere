package com.buukle.agent.superagent.dtvo.vo;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.common.approval.ClarificationAnswerDTO;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.List;

/** Bridged Router input (clarification / tool approval) projected to the IM DM. */
@Data
@NoArgsConstructor
public class SessionInputVO implements Serializable {
    private Long id;
    private Long superAgentId;
    private Long threadId;
    private Long sessionId;
    private Long runId;
    private String inputType;
    private String inputId;
    private String title;
    private String description;
    private String options;
    private Boolean multiple;
    private List<ApprovalToolCallDTO> toolCalls;
    private String status;
    /** User id that triggered the parked run; present only for inputs created after V173. */
    private Long requestedBy;
    /** Clarification answer; null for approvals. */
    private ClarificationAnswerDTO answer;
    /** Structured decisions for approval inputs; null for clarification answers. */
    private List<ApprovalDecisionDTO> decisions;
    private String respondedBy;
    private String respondedAt;
}
