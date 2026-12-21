package com.buukle.agent.tasks.repository;

import lombok.Data;

/** Tenant tree metadata row read by task background scopes. */
@Data
public class TaskTenantMetadata {
    private Long id;
    private String code;
    private String name;
    private String tenantKind;
    private Long rootEnterpriseId;
    private String path;
    private Integer depth;
    private String status;
}
