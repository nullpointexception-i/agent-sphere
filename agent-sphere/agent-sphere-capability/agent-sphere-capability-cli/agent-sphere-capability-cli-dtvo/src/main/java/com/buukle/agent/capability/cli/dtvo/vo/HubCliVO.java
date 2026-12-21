package com.buukle.agent.capability.cli.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** CLI Hub row plus viewer-specific state. */
@Data
public class HubCliVO implements Serializable {

    private Long id;
    private Long tenantId;
    private String scopeKind;
    private Long sourceCliId;
    private Long publisherUserId;
    private String publisherName;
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
    private Integer localVersion;
    private Boolean hasUnpublished;
    private Integer installCount;
    private Integer followCount;

    private Boolean followed;
    private Long installedCliId;
    private Boolean mine;

    private String createdAt;
    private String updatedAt;
}
