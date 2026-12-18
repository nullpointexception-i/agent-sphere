package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Durable outbox row for a sub-agent completion report delivered to the parent session. */
@Data
@TableName("agent_sub_agent_report")
public class AgentSubAgentReport {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String reportId;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long parentSessionId;
    private Long parentRunId;
    private Long parentSubAgentRunId;
    private Long subAgentRunId;
    private String groupId;
    private String kind;
    private String status;
    private String payloadJson;
    private String deliveryStatus;
    private Integer attempts;
    private String lastError;
    private LocalDateTime deliveredAt;
    private String remark;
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
