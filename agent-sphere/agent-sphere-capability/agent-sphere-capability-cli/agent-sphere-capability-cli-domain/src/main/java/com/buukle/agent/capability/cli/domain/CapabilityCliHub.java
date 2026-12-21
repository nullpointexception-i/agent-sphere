package com.buukle.agent.capability.cli.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * Published CLI Hub snapshot. Scope kind is restricted to PLATFORM or ENTERPRISE.
 *
 * <p>Publishing and every re-publish increment {@code version}. Withdrawing soft-deletes the
 * entry while installed copies keep their content snapshots.
 */
@Data
@TableName("capability_cli_hub")
public class CapabilityCliHub {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long tenantId;
    private String scopeKind;
    private Long sourceCliId;
    private Long publisherUserId;
    private String name;
    private String description;
    private String commandTemplate;
    private String paramSchema;
    private String workingDir;
    private Boolean compressEnabled;
    private String accessMode;
    private String securityLevel;
    private String approvalScope;
    private Integer version;
    private Integer sourceVersion;
    private Integer installCount;
    private Integer followCount;
    private String status;

    @TableLogic
    private Boolean deleteFlag;

    private String createdBy;
    private String updatedBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
