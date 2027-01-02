package com.buukle.agent.common.resource;

/**
 * Resolves the target tenant for external completions and tasks requests from the
 * caller's identity provider binding.
 *
 * <p>Implementations query the identity provider's tenant/default organization and
 * membership stores; resource resolution then uses
 * {@link ExternalTenantContext#enterpriseRootId()} while task and call records use
 * {@link ExternalTenantContext#tenantId()}.
 */
public interface ExternalTenantResolver {

    /**
     * Resolves an active tenant from the identity provider binding and verifies the
     * caller has an active membership in that tenant. The provider's default
     * organization is preferred when configured, falling back to the provider's
     * owning enterprise tenant.
     *
     * @param providerCode identity provider code supplied by the external caller, required
     * @param callerUserId resolved agent user id of the external caller
     * @return resolved active tenant context, never null
     * @throws com.buukle.agent.common.exception.BizException
     *         with {@code PARAM_INVALID} when the provider is blank, unknown, disabled,
     *         or not bound to an active enterprise/organization tenant;
     *         with {@code FORBIDDEN} when callerUserId is missing or not an active member
     */
    ExternalTenantContext resolveForCaller(String providerCode, Long callerUserId);

    /** Resolves the exact active tenant for a verified application acting for a tenant member. */
    ExternalTenantContext resolveForMember(Long tenantId, Long userId);
}
