package com.buukle.agent.instance.dtvo.vo;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class ToolApprovalVO implements Serializable {
    private Long id;
    private String approvalId;
    private Long sessionId;
    private Long runId;
    private String toolCallsJson;
    private List<ApprovalDecisionDTO> decisions;
    private String status;
    private String source;
    private String executor;
    private Long deviceId;
    private String scope;
    private LocalDateTime expiresAt;
    private String approvedBy;
    private LocalDateTime decidedAt;
    /** Owner username captured by the audit handler at creation time. */
    private String createdBy;
}
