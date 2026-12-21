package com.buukle.agent.model.service.support;

import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.PersonalScope;
import com.buukle.agent.common.resource.ResourceAccessPolicy;

import java.util.Locale;
import java.util.function.Supplier;

/**
 * Scope and ownership helpers shared by the model provider, route and API key services.
 *
 * <p>Model resources only support two ownership scopes:
 * {@link ResourceScope#USER} (private to the creator in the current tenant) and
 * {@link ResourceScope#ENTERPRISE} (shared inside one enterprise root tenant).
 * Legacy {@code TENANT} and {@code ORGANIZATION} model scopes are rejected.
 */
public final class ModelResourceScopeSupport {

    private ModelResourceScopeSupport() {
    }

    /**
     * Resolves an explicit model resource scope. A missing scope defaults to
     * {@link ResourceScope#USER}; only {@code USER} and {@code ENTERPRISE} are accepted.
     *
     * @throws BizException with {@link CommonErrorCode#PARAM_INVALID} for unsupported scopes
     */
    public static String resolveScope(String requested) {
        if (requested == null || requested.isBlank()) {
            return ResourceScope.USER;
        }
        String normalized = requested.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.USER.equals(normalized)
                || ResourceScope.ENTERPRISE.equals(normalized)) {
            return normalized;
        }
        throw new BizException(CommonErrorCode.PARAM_INVALID,
                "Unsupported model resource scope: " + requested);
    }

    public static boolean isPersonalScope(String requested) {
        return ResourceScope.USER.equals(resolveScope(requested));
    }

    public static boolean isEnterpriseScope(String requested) {
        return ResourceScope.ENTERPRISE.equals(resolveScope(requested));
    }

    /** Returns the current authenticated user and tenant, failing closed when missing. */
    public static PersonalScope requirePersonalScope() {
        return ResourceAccessPolicy.personalScope();
    }

    /**
     * Normalizes and validates a persisted model resource owner scope.
     *
     * @throws BizException with {@link CommonErrorCode#FORBIDDEN} for legacy or unsupported values
     */
    public static String requireSupportedOwnerScope(String ownerScope) {
        if (ownerScope == null || ownerScope.isBlank()) {
            throw forbidden("Model resource owner scope is missing");
        }
        String normalized = ownerScope.trim().toUpperCase(Locale.ROOT);
        if (ResourceScope.USER.equals(normalized)
                || ResourceScope.ENTERPRISE.equals(normalized)) {
            return normalized;
        }
        throw forbidden("Unsupported model resource owner scope: " + ownerScope);
    }

    /**
     * Resolves the enterprise root tenant id from a tenant scope.
     *
     * <p>Legacy background scopes without tenant tree metadata are treated as belonging to
     * their current tenant only, matching the previous tenant-only runtime behavior.
     */
    public static Long resolveEnterpriseRootId(TenantScope scope) {
        if (scope == null || scope.isPlatform()) {
            return null;
        }
        if (scope.enterpriseId() != null) {
            return scope.enterpriseId();
        }
        if (scope.isEnterprise()) {
            return scope.currentTenantId();
        }
        if (scope.tenantKind() == null) {
            return scope.currentTenantId();
        }
        return null;
    }

    /**
     * Requires a current tenant context that belongs to an enterprise and returns the
     * enterprise root tenant id. Organization contexts inherit their enterprise root.
     */
    public static Long requireEnterpriseReadRoot() {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        if (scope.isPlatform()) {
            throw forbidden("Platform context cannot access enterprise shared model resources");
        }
        Long rootId = resolveEnterpriseRootId(scope);
        if (rootId == null) {
            throw forbidden("Enterprise context is required for enterprise shared model resources");
        }
        return rootId;
    }

    /** Validates read access to one enterprise shared model resource. */
    public static void assertEnterpriseRead(String ownerScope, Long ownerTenantId) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Long rootId = resolveEnterpriseRootId(scope);
        if (rootId == null) {
            throw forbidden("Enterprise context is required for enterprise shared model resources");
        }
        ResourceAccessPolicy.assertEnterpriseShared(ownerScope, ownerTenantId, rootId, false);
    }

    /**
     * Validates write access to one enterprise shared model resource: management permission
     * plus the enterprise root context (organization contexts are read-only inherited views).
     */
    public static void assertEnterpriseManage(String ownerScope, Long ownerTenantId,
                                               String permissionCode) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Long rootId = resolveEnterpriseRootId(scope);
        if (rootId == null) {
            throw forbidden("Enterprise context is required for enterprise shared model resources");
        }
        ResourceAccessPolicy.assertEnterpriseShared(ownerScope, ownerTenantId, rootId, permissionCode);
    }

    /** Validates that new enterprise shared resources are created in the enterprise root context. */
    public static Long requireEnterpriseCreateRoot(String permissionCode) {
        TenantScope scope = ResourceAccessPolicy.requireCurrentTenantScope();
        Long rootId = resolveEnterpriseRootId(scope);
        if (rootId == null) {
            throw forbidden("Enterprise context is required for enterprise shared model resources");
        }
        ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, rootId, rootId, permissionCode);
        return rootId;
    }

    /**
     * Executes a load while allowing inherited enterprise rows to be visible, then restores
     * the previous tenant scope. Callers must still run explicit ownership checks.
     */
    public static <T> T withSharedRead(Supplier<T> supplier) {
        TenantScope previous = TenantScopeHolder.get();
        TenantScope current = TenantScopeHolder.currentOrFallback();
        TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
        if (widened != null) {
            TenantScopeHolder.start(widened);
        }
        try {
            return supplier.get();
        } finally {
            if (previous == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(previous);
            }
        }
    }

    /** Returns the current actor username when available, without inventing a fallback. */
    public static String currentActorUsername() {
        String authUsername = AuthContext.getUsername();
        if (authUsername != null && !authUsername.isBlank()) {
            return authUsername;
        }
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (scope != null && scope.username() != null && !scope.username().isBlank()) {
            return scope.username();
        }
        return null;
    }

    /** Returns a forbidden exception with the common error code. */
    public static BizException forbidden(String message) {
        return new BizException(CommonErrorCode.FORBIDDEN, message);
    }
}
