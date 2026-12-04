package com.buukle.agent.channel.spi;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.common.approval.ClarificationAnswerDTO;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Typed card body embedded in an outbound CARD message. */
@Data
public class TaskCardPayload implements Serializable {
    private String cardType;
    private Long workItemId;
    private String title;
    private String status;
    private String summary;
    private Long superAgentId;

    /** Router input cards (ROUTER_CLARIFICATION / ROUTER_APPROVAL) only. */
    private String inputType;
    /** clarificationId / approvalId. */
    private String inputId;
    private Long sessionId;
    private Long runId;
    private String description;
    /** Clarification: whether multiple options may be selected. */
    private Boolean multiple;
    /** Clarification: options JSON passthrough. */
    private String options;
    /** Approval: pending tool calls. */
    private List<ApprovalToolCallDTO> toolCalls;
    /** Resolved clarification cards: submitted answer. */
    private ClarificationAnswerDTO answer;
    /** Approval cards only: structured decisions. */
    private List<ApprovalDecisionDTO> decisions;
    /** Resolved cards: username that answered/approved the input. */
    private String respondedBy;
    /** Resolved cards: answer/approval time. */
    private String respondedAt;
    /** True when the card body is hidden from the current viewer (strict clarification visibility). */
    private Boolean hidden;
}
