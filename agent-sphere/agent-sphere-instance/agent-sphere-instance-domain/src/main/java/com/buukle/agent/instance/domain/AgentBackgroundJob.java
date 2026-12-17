package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Callback correlation record for a browser/local tool call: SYNC waits internally; BACKGROUND delivers one notification. */
@Data
@TableName("agent_background_job")
public class AgentBackgroundJob {

    @TableId(type = IdType.AUTO)
    private Long id;
    private String jobId;
    private Long tenantId;
    private Long sessionId;
    private Long runId;
    private String callId;
    private String toolName;
    private String displayNameCn;
    private String displayNameEn;
    private String channel;
    private Long connectionId;
    private Long deviceId;
    private Long toolId;
    private String argumentsJson;
    private String recoveryJson;
    private String status;
    private String deliveryMode;
    private LocalDateTime backgroundedAt;
    private String resultJson;
    private String resultSummary;
    private String errorCode;
    private String errorMessage;
    private LocalDateTime deadlineAt;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private LocalDateTime cancelRequestedAt;
    private String ownerInstance;
    private String notificationId;
    private Integer attempts;
    private String lastError;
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
