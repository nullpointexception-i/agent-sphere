package com.buukle.agent.common.resource;

/**
 * Current personal resource scope: the authenticated user and current tenant.
 *
 * <p>Personal resource rows must satisfy
 * {@code owner_scope = USER AND created_by = username AND tenant_id = tenantId}.
 */
public record PersonalScope(String username, Long tenantId) {
}
