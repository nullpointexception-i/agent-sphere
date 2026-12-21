package com.buukle.agent.admin.repository;

import lombok.Data;

/** Aggregated tenant count row keyed by tenant or enterprise id. */
@Data
public class TenantCountRow {
    private Long tenantId;
    private Long tenantCount;
}
