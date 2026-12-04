package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.JacksonTypeHandler;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@TableName(value = "agent_tool_approval", autoResultMap = true)
public class AgentToolApproval {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String approvalId;
    private Long sessionId;
    private Long runId;
    @TableField(value = "tool_calls", typeHandler = JacksonTypeHandler.class)
    private List<ApprovalToolCallDTO> toolCalls;
    @TableField(value = "decisions", typeHandler = JacksonTypeHandler.class)
    private List<ApprovalDecisionDTO> decisions;
    private String status;
    private String approvedBy;
    private String comment;
    /** CLOUD or DESKTOP. */
    private String source;
    /** BACKEND or DESKTOP. */
    private String executor;
    private Long connectionId;
    private String scope;
    private LocalDateTime expiresAt;
    private LocalDateTime decidedAt;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    @TableLogic
    private Boolean deleteFlag;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
