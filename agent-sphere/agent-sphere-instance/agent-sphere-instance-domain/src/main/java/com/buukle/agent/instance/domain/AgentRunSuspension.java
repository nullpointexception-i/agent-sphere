package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** One suspension batch of a run: park intent, resume action and dispatch lease. */
@Data
@TableName("agent_run_suspension")
public class AgentRunSuspension {
    @TableId(type = IdType.AUTO)
    private Long id;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long sessionId;
    private Long runId;
    private Long generation;
    private Integer loopNo;
    private String kind;
    private String resumeAction;
    /** Multi-condition join policy: ANY (default) or ALL. */
    private String joinPolicy;
    private String state;
    private Long triggerWaitId;
    private String resumePayload;
    private String resumeResultRef;
    private String leaseOwner;
    private LocalDateTime leaseUntil;
    private Integer attempts;
    private String lastError;
    private String closeReason;
    private Long version;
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
