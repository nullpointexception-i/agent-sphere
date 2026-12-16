package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Durable inbox entry for input admitted while the session has an active run. */
@Data
@TableName("agent_input_message")
public class AgentInputMessage {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String messageId;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long sessionId;
    private Long anchorRunId;
    private Long consumedRunId;
    /** USER or BACKGROUND. */
    private String source;
    /** APPEND or INTERRUPT. */
    private String mode;
    /** PENDING/DISPATCHING/CONSUMED/WITHDRAWN/CANCELLED/FAILED. */
    private String status;
    private Long enqueuedSeq;
    private String content;
    /** JSON [{fileKey, contentType}]. */
    private String attachments;
    private Long modelRouteId;
    private String reasoningEffort;
    private String runMode;
    private Long deviceConnectionId;
    private Boolean noClarification;
    private Long timelineSeq;
    private Long consumedBoundary;
    private LocalDateTime claimExpiresAt;
    private Integer attempts;
    private String errorMessage;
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
