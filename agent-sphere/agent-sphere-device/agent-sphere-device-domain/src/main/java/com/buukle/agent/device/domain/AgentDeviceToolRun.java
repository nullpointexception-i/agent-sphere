package com.buukle.agent.device.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** One execution of a desktop local tool. */
@Data
@TableName("agent_device_tool_run")
public class AgentDeviceToolRun {

    @TableId(type = IdType.AUTO)
    private Long id;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long connectionId;
    private Long deviceId;
    private Long toolId;
    private Long sessionId;
    private Long runId;
    private String callId;
    private String status;
    private String arguments;
    private String result;
    private String summary;
    private String remark;
    private String errorCode;
    private String errorMessage;
    private String jobId;
    private Integer progress;
    private String leaseToken;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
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
