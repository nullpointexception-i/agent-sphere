package com.buukle.agent.common.resource;

import com.buukle.agent.common.constant.ResourceScope;

import java.util.Locale;

/**
 * Resolved identity and ownership metadata for a runtime resource.
 *
 * <p>The resolver validates the current enterprise boundary and returns this reference;
 * callers load full domain details through the owning module SPI or repository using
 * {@link #resourceId()}.
 */
public record SharedResourceRef(
        SharedResourceType resourceType,
        Long resourceId,
        String ownerScope,
        Long ownerTenantId,
        Long enterpriseRootId,
        String createdBy) {

    public SharedResourceRef {
        if (resourceType == null) {
            throw new IllegalArgumentException("resourceType is required");
        }
        if (resourceId == null) {
            throw new IllegalArgumentException("resourceId is required");
        }
    }

    /** True when the resolved resource is personally owned. */
    public boolean isPersonal() {
        return ResourceScope.USER.equals(normalizedOwnerScope());
    }

    /** True when the resolved resource is enterprise shared. */
    public boolean isEnterpriseShared() {
        return ResourceScope.ENTERPRISE.equals(normalizedOwnerScope());
    }

    private String normalizedOwnerScope() {
        return ownerScope == null ? null : ownerScope.trim().toUpperCase(Locale.ROOT);
    }
}
