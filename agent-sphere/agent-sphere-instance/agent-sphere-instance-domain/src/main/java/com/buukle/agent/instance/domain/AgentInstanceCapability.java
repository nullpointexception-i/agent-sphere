package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("agent_instance_capability")
public class AgentInstanceCapability {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long instanceId;
    private String capabilityType;
    private Long capabilityId;
    /** Logical key for device-provided tools (shell / computer / media); empty for other types. */
    private String capabilityKey;
    private String status;
    @TableLogic
    private Boolean deleteFlag;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
