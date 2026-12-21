package com.buukle.agent.completions.dtvo;

import lombok.Data;

import java.io.Serializable;

/** Descriptor for provisioning one default completion inside a tenant scope. */
@Data
public class TenantCompletionProvisionDTO implements Serializable {
    private String name;
    private String description;
    private String businessType;
    private Long modelRouteId;
    private String config;
    private String inputSchema;
    private String outputSchema;
    private String promptSystem;
    private String promptUser;
    private String remark;
}
