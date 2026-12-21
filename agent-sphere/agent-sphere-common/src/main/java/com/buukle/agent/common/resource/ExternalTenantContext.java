package com.buukle.agent.common.resource;

/**
 * Resolved active tenant for an external completions or tasks request.
 *
 * @param tenantId execution tenant id matching the requested tenant code
 * @param tenantCode normalized tenant code
 * @param tenantName tenant display name
 * @param tenantKind normalized tenant kind ({@code ENTERPRISE} or {@code ORGANIZATION})
 * @param enterpriseRootId root enterprise tenant id that owns tenant-scoped resources
 */
public record ExternalTenantContext(
        Long tenantId,
        String tenantCode,
        String tenantName,
        String tenantKind,
        Long enterpriseRootId) {
}
