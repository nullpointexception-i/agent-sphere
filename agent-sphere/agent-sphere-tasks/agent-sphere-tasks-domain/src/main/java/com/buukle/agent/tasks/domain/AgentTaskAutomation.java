package com.buukle.agent.tasks.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Periodic automation bound to a chat session. */
@Data
@TableName("agent_task_automation")
public class AgentTaskAutomation {

    @TableId(type = IdType.AUTO)
    private Long id;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long sessionId;
    private Long instanceId;
    private String name;
    private String prompt;
    private String cron;
    private String timezone;
    private String status;
    private String misfirePolicy;
    private String blockPolicy;
    private Integer maxRuns;
    private Integer fireCount;
    private LocalDateTime endAt;
    private LocalDateTime nextFireAt;
    private LocalDateTime lastFireAt;
    private Long lastRunId;
    private String lastError;
    private Integer consecutiveFailures;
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
