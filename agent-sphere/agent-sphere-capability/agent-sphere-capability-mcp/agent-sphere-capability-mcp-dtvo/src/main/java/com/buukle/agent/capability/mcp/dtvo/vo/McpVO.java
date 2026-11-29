package com.buukle.agent.capability.mcp.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class McpVO implements Serializable {
    private Long id;
    private String name;
    private String description;
    private String serverUrl;
    private String serverType;
    private String authConfig;
    private String capabilityKey;
    private String toolDefinitions;
    private String status;
    private Boolean compressEnabled;
    private String accessMode;
    private String securityLevel;
    private String approvalScope;
    private Long hubMcpId;
    private Integer hubVersion;
    private Boolean hasUnpublished;
    private Boolean autoUpdate;
    private Integer originVersion;
    private String syncedAt;
    private String createdAt;
    private String createdBy;
    private String updatedBy;
    private String updatedAt;
}
