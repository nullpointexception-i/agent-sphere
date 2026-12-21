package com.buukle.agent.admin.dtvo.vo;

import lombok.Data;

import java.util.List;

@Data
public class UserTenantVO {
    private Long tenantId;
    private String tenantCode;
    private String tenantName;
    private String tenantStatus;
    private String tenantKind;
    private Long rootEnterpriseId;
    private Long parentId;
    private String path;
    private Integer depth;
    /** Human-readable tenant hierarchy names from platform down to this tenant. */
    private List<String> pathNames;
    private String visibility;
    private Boolean isCurrent;
    private Boolean manageable;
    /** Tenant's current GROUP_ROUTER instance (group chat routing), when set. */
    private Long currentInstanceId;
}
