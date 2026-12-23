package com.buukle.agent.sso.spi;

/**
 * Tenant binding metadata of an identity provider used to resolve external API tenants
 * without requiring callers to send a tenant code.
 */
public record SsoProviderTenantBinding(
        Long tenantId,
        Long defaultOrgId,
        Boolean enabled,
        String status) {
}
