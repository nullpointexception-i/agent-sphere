package com.buukle.agent.device.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** One local tool registered by a desktop runtime. */
@Data
@TableName("agent_device_tool")
public class AgentDeviceTool {

    @TableId(type = IdType.AUTO)
    private Long id;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private Long connectionId;
    private Long deviceId;
    /** Internal name without the LLM prefix, e.g. shell. */
    private String name;
    private String displayName;
    private String description;
    private String version;
    /** READ / WRITE / CRITICAL. */
    private String risk;
    private Boolean enabled;
    private Boolean async;
    private String platforms;
    private String inputSchema;
    private String outputSchema;
    private String requirements;
    private Integer maxTimeoutSec;
    private String status;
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
