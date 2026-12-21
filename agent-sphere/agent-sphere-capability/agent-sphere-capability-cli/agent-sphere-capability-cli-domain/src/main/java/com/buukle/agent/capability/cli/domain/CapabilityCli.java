package com.buukle.agent.capability.cli.domain;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("capability_cli")
public class CapabilityCli {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private String commandTemplate;
    private String paramSchema;
    private String workingDir;
    private String status;
    private Boolean compressEnabled;
    private String accessMode;
    private String securityLevel;
    private String approvalScope;
    /** Local content version: bumped on every content edit; starts at 1. */
    private Integer version;
    /** Hub entry this local CLI was installed from; null for local originals. */
    private Long hubCliId;
    /** Whether this installed copy keeps following the hub entry automatically. */
    private Boolean autoUpdate;
    /** Hub version already synchronized into this copy (optimistic-lock field). */
    private Integer originVersion;
    /** Last successful synchronization timestamp (display snapshot). */
    private LocalDateTime syncedAt;
    /** Hub version last synchronized into this copy (display snapshot). */
    private Integer syncedFromVersion;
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
