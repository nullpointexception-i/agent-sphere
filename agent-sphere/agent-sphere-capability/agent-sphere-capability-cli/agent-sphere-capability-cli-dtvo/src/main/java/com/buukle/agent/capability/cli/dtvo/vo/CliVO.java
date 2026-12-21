package com.buukle.agent.capability.cli.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class CliVO implements Serializable {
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
    /** Local content version. */
    private Integer version;
    /** Installed copy source hub entry or own published hub entry id. */
    private Long hubCliId;
    /** Current version of the hub entry, when available. */
    private Integer hubVersion;
    /** Local version published to the hub (own published source only). */
    private Integer publishedVersion;
    /** True when the local CLI has changes newer than the published hub snapshot. */
    private Boolean hasUnpublished;
    /** Hub version last synchronized into this copy. */
    private Integer originVersion;
    private Boolean autoUpdate;
    private String syncedAt;
    private Integer syncedFromVersion;
    private String createdAt;
    private String createdBy;
    private String updatedBy;
    private String updatedAt;
}
