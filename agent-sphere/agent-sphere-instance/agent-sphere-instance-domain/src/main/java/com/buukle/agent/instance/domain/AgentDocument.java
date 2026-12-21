package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("agent_document")
public class AgentDocument {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String title;
    private String content;
    private String contentType;
    /** Document content version, incremented on every update (for display). */
    private Integer version;
    private Long sessionId;
    private Long instanceId;
    private Long folderId;
    private Long runId;
    @TableLogic
    private Boolean deleteFlag;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    private String shareToken;
    /** Explicit ownership scope: PLATFORM / ENTERPRISE / ORGANIZATION / USER / legacy TENANT. */
    private String ownerScope;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
