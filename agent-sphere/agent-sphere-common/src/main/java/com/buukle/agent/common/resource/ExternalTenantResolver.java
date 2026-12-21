package com.buukle.agent.common.resource;

/**
 * Resolves the target tenant for external completions and tasks requests carrying a
 * {@code tenantCode}.
 *
 * <p>Implementations query the tenant and membership stores; resource resolution then
 * uses {@link ExternalTenantContext#enterpriseRootId()} while task and call records use
 * {@link ExternalTenantContext#tenantId()}.
 */
public interface ExternalTenantResolver {

    /**
     * Resolves an active tenant by code and verifies the caller has an active
     * membership in that tenant.
     *
     * @param tenantCode tenant code supplied by the external caller, required
     * @param callerUserId resolved agent user id of the external caller
     * @return resolved active tenant context, never null
     * @throws com.buukle.agent.common.exception.BizException
     *         with {@code PARAM_INVALID} when tenantCode is blank, unknown, or disabled;
     *         with {@code FORBIDDEN} when callerUserId is missing or not an active member
     *         of the tenant
     */
    ExternalTenantContext resolveForCaller(String tenantCode, Long callerUserId);
}
