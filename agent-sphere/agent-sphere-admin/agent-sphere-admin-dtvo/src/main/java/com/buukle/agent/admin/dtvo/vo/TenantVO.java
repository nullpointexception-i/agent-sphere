package com.buukle.agent.admin.dtvo.vo;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
public class TenantVO {
    private Long id;
    private String code;
    private String name;
    private Long pid;
    private String parentName;
    private String tenantKind;
    private Long rootEnterpriseId;
    private String path;
    private Integer depth;
    private Integer sortOrder;
    private String status;
    private String remark;
    private Long currentInstanceId;
    private LocalDateTime createdAt;
    /** Enterprise: total organization count in the enterprise subtree; organization: direct child count. */
    private Long organizationCount;
    /** Enterprise: distinct users in the enterprise subtree; organization: directly assigned members. */
    private Long memberCount;
    /** Shared resources owned by this tenant node. */
    private Long providerCount;
    private Long routeCount;
    private Long instanceCount;
    /** Whether the current operator can manage this tenant. */
    private Boolean manageable;
    private List<TenantVO> children;
}
