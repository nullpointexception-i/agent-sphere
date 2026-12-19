package com.buukle.agent.completions.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("agent_completions")
public class AgentCompletions {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private String description;
    private Long modelRouteId;
    private Long activePromptId;
    private String inputSchema;
    private String outputSchema;
    private String config;
    private String status;
    private String remark;
    private String businessType;
    /** When FALSE, calls to this resource must not persist input/output (approved non-retaining integration); default TRUE keeps legacy behavior. */
    private Boolean retentionEnabled;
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
