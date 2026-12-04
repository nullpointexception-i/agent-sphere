package com.buukle.agent.superagent.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.extension.handlers.JacksonTypeHandler;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.common.approval.ClarificationAnswerDTO;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Router parked input (clarification / L2 tool approval) bridged to the IM DM as a card.
 *
 * @see com.buukle.agent.superagent.spi.SessionInputSpi
 */
@Data
@TableName(value = "agent_session_input", autoResultMap = true)
public class AgentSessionInput {

    @TableId(type = IdType.AUTO)
    private Long id;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long superAgentId;
    private Long threadId;
    private Long sessionId;
    private Long runId;
    /** CLARIFICATION / APPROVAL */
    private String inputType;
    /** clarificationId / approvalId */
    private String inputId;
    private String title;
    private String description;
    private String options;
    private Boolean multiple;
    @TableField(value = "tool_calls", typeHandler = JacksonTypeHandler.class)
    private List<ApprovalToolCallDTO> toolCalls;
    /** Approval decisions captured when the input was resolved. */
    @TableField(value = "decisions", typeHandler = JacksonTypeHandler.class)
    private List<ApprovalDecisionDTO> decisions;
    /** Clarification answer captured when the input was resolved. */
    @TableField(value = "answer", typeHandler = JacksonTypeHandler.class)
    private ClarificationAnswerDTO answer;
    /** PENDING / ANSWERED / CANCELLED */
    private String status;
    private Long cardOutboundId;
    /** User id that triggered the parked run (the asker); used by strict clarification mode. */
    private Long requestedBy;
    private String respondedBy;
    private LocalDateTime respondedAt;
    private String remark;
    @TableLogic(value = "false", delval = "true")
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
