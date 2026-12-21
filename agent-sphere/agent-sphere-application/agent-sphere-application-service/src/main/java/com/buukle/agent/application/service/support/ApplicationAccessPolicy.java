package com.buukle.agent.application.service.support;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationMember;
import com.buukle.agent.application.dtvo.enums.ApplicationMemberRole;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import org.springframework.util.StringUtils;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

/**
 * Ownership, membership, and instance-binding rules for applications.
 *
 * <p>Applications are owned through {@code owner_scope}: personal applications belong to
 * the owner (and their ADMIN members), while ENTERPRISE / ORGANIZATION / PLATFORM
 * applications are maintained by the matching scoped administrator. All checks fail
 * closed when the tenant context is missing or belongs to another enterprise.
 */
public final class ApplicationAccessPolicy {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_DISABLED = "DISABLED";

    private static final Set<String> SUPPORTED_SCOPES = Set.of(
            ResourceScope.PLATFORM,
            ResourceScope.ENTERPRISE,
            ResourceScope.ORGANIZATION,
            ResourceScope.USER);

    private ApplicationAccessPolicy() {
    }

    /** Normalizes a stored owner_scope; legacy or unknown values return null. */
    public static String storedScope(String raw) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        String value = raw.trim().toUpperCase(Locale.ROOT);
        return SUPPORTED_SCOPES.contains(value) ? value : null;
    }

    public static String storedScope(BizApplication app) {
        return app == null ? null : storedScope(app.getOwnerScope());
    }

    /** Normalizes an API requested owner_scope; blank defaults to USER. */
    public static String normalizeRequestedScope(String raw) {
        if (!StringUtils.hasText(raw)) {
            return ResourceScope.USER;
        }
        String value = raw.trim().toUpperCase(Locale.ROOT);
        if (!SUPPORTED_SCOPES.contains(value)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "unsupported owner scope: " + raw);
        }
        return value;
    }

    public static String requireStoredScope(BizApplication app) {
        String scope = storedScope(app);
        if (scope == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "unsupported application owner scope");
        }
        return scope;
    }

    public static TenantScope currentScope() {
        return ResourceAccessPolicy.requireCurrentTenantScope();
    }

    public static Long currentTenantId() {
        return currentScope().currentTenantId();
    }

    public static Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }

    public static String currentUsername() {
        return ResourceAccessPolicy.requireCurrentUsername();
    }

    public static boolean hasSharedManagePermission() {
        return ResourceAccessPolicy.hasManagePermission(
                PermissionCodes.APPLICATION_TENANT_MANAGE);
    }

    public static void assertSharedManagePermission() {
        if (!hasSharedManagePermission()) {
            throw forbidden("management permission is required for shared applications");
        }
    }

    /** Enterprise root tenant id for enterprise and organization contexts; null on platform. */
    public static Long enterpriseRootId(TenantScope scope) {
        if (scope == null || scope.isPlatform()) {
            return null;
        }
        if (scope.enterpriseId() != null) {
            return scope.enterpriseId();
        }
        return scope.isEnterprise() ? scope.currentTenantId() : null;
    }

    public static boolean isEnterpriseVisible(Long ownerTenantId, TenantScope scope) {
        if (scope == null || scope.isPlatform() || ownerTenantId == null) {
            return false;
        }
        Long root = enterpriseRootId(scope);
        return root != null && root.equals(ownerTenantId);
    }

    public static boolean isOrganizationVisible(Long ownerTenantId, TenantScope scope) {
        if (scope == null || !scope.isOrganization() || ownerTenantId == null) {
            return false;
        }
        Long root = enterpriseRootId(scope);
        if (root == null
                || ownerTenantId.equals(root)
                || ownerTenantId.equals(TenantKind.PLATFORM_TENANT_ID)) {
            return false;
        }
        if (ownerTenantId.equals(scope.currentTenantId())) {
            return true;
        }
        return pathContains(scope.path(), ownerTenantId);
    }

    /** Organization tenant ids visible from the current organization context (current + ancestors). */
    public static Set<Long> visibleOrganizationIds(TenantScope scope) {
        Set<Long> ids = new LinkedHashSet<>();
        if (scope == null || !scope.isOrganization()) {
            return ids;
        }
        Long root = enterpriseRootId(scope);
        if (root == null) {
            return ids;
        }
        if (scope.currentTenantId() != null) {
            ids.add(scope.currentTenantId());
        }
        if (StringUtils.hasText(scope.path())) {
            for (String part : scope.path().split("/")) {
                if (part.isBlank()) {
                    continue;
                }
                try {
                    Long id = Long.parseLong(part);
                    if (!id.equals(root) && !id.equals(TenantKind.PLATFORM_TENANT_ID)) {
                        ids.add(id);
                    }
                } catch (NumberFormatException ignored) {
                    // Ignore malformed path fragments.
                }
            }
        }
        ids.remove(root);
        return ids;
    }

    public static boolean isPersonalOwner(BizApplication app, Long userId, String username) {
        if (app == null) {
            return false;
        }
        if (app.getOwnerUserId() != null) {
            return userId != null && app.getOwnerUserId().equals(userId);
        }
        return StringUtils.hasText(username) && username.equals(app.getCreatedBy());
    }

    public static boolean isMember(BizApplicationMemberMapper memberMapper,
                                   Long applicationId, Long userId) {
        if (memberMapper == null || applicationId == null || userId == null) {
            return false;
        }
        return memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, userId)) > 0;
    }

    public static boolean hasManagerMemberRole(BizApplicationMemberMapper memberMapper,
                                               Long applicationId, Long userId) {
        if (memberMapper == null || applicationId == null || userId == null) {
            return false;
        }
        return memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, userId)
                .in(BizApplicationMember::getMemberRole,
                        ApplicationMemberRole.MANAGER_ROLES)) > 0;
    }

    public static boolean isPersonalVisible(BizApplication app, TenantScope scope,
                                            BizApplicationMemberMapper memberMapper) {
        if (app == null || scope == null || scope.currentTenantId() == null
                || !scope.currentTenantId().equals(app.getTenantId())) {
            return false;
        }
        Long userId = AuthContext.getUserId();
        String username = AuthContext.getUsername();
        if (isPersonalOwner(app, userId, username)) {
            return true;
        }
        return userId != null && isMember(memberMapper, app.getId(), userId);
    }

    public static void assertCanRead(BizApplication app, BizApplicationMemberMapper memberMapper) {
        String scope = storedScope(app);
        if (scope == null) {
            throw notFound();
        }
        TenantScope current = currentScope();
        switch (scope) {
            case ResourceScope.PLATFORM -> {
                return;
            }
            case ResourceScope.ENTERPRISE -> {
                Long root = enterpriseRootId(current);
                try {
                    ResourceAccessPolicy.assertEnterpriseShared(
                            scope, app.getTenantId(), root, false);
                } catch (BizException e) {
                    throw notFound();
                }
                return;
            }
            case ResourceScope.ORGANIZATION -> {
                if (!isOrganizationVisible(app.getTenantId(), current)) {
                    throw notFound();
                }
                return;
            }
            case ResourceScope.USER -> {
                if (!isPersonalVisible(app, current, memberMapper)) {
                    throw notFound();
                }
                return;
            }
            default -> throw notFound();
        }
    }

    public static void assertCanManage(BizApplication app,
                                       BizApplicationMemberMapper memberMapper) {
        String scope = storedScope(app);
        if (scope == null) {
            throw forbidden("unsupported application owner scope");
        }
        TenantScope current = currentScope();
        switch (scope) {
            case ResourceScope.PLATFORM -> ResourceAccessPolicy.assertPlatformAdmin(
                    PermissionCodes.APPLICATION_TENANT_MANAGE);
            case ResourceScope.ENTERPRISE -> ResourceAccessPolicy.assertEnterpriseShared(
                    scope, app.getTenantId(), enterpriseRootId(current),
                    PermissionCodes.APPLICATION_TENANT_MANAGE);
            case ResourceScope.ORGANIZATION -> assertOrganizationManage(app.getTenantId(), current);
            case ResourceScope.USER -> assertPersonalManage(app, memberMapper);
            default -> throw forbidden("unsupported application owner scope");
        }
    }

    private static void assertOrganizationManage(Long ownerTenantId, TenantScope current) {
        assertSharedManagePermission();
        if (current == null || !current.isOrganization() || enterpriseRootId(current) == null) {
            throw forbidden("organization shared writes require the organization context");
        }
        if (!Objects.equals(current.currentTenantId(), ownerTenantId)) {
            throw forbidden("organization shared resource must belong to the current organization");
        }
    }

    public static void assertPersonalManage(BizApplication app,
                                            BizApplicationMemberMapper memberMapper) {
        String scope = storedScope(app);
        if (!ResourceScope.USER.equals(scope)) {
            throw forbidden("personal application management requires owner_scope=USER");
        }
        TenantScope current = currentScope();
        if (!Objects.equals(current.currentTenantId(), app.getTenantId())) {
            throw notFound();
        }
        Long userId = currentUserId();
        String username = currentUsername();
        if (isPersonalOwner(app, userId, username)
                || hasManagerMemberRole(memberMapper, app.getId(), userId)) {
            return;
        }
        throw forbidden("only the application owner or an ADMIN member can modify it");
    }

    /**
     * Resolves the owning tenant id for a newly created application and validates that the
     * current context may create that scope.
     */
    public static Long resolveCreateTenant(String scope, TenantScope current) {
        String normalized = normalizeRequestedScope(scope);
        if (ResourceScope.USER.equals(normalized)) {
            return current.currentTenantId();
        }
        if (ResourceScope.ENTERPRISE.equals(normalized)) {
            Long root = enterpriseRootId(current);
            ResourceAccessPolicy.assertEnterpriseShared(
                    normalized, root, root, PermissionCodes.APPLICATION_TENANT_MANAGE);
            return root;
        }
        if (ResourceScope.ORGANIZATION.equals(normalized)) {
            assertOrganizationManage(current.currentTenantId(), current);
            return current.currentTenantId();
        }
        if (ResourceScope.PLATFORM.equals(normalized)) {
            ResourceAccessPolicy.assertPlatformAdmin(
                    PermissionCodes.APPLICATION_TENANT_MANAGE);
            return current.isPlatform() ? current.currentTenantId() : 0L;
        }
        throw forbidden("unsupported application owner scope");
    }

    public static boolean isInstanceBindableForApp(BizApplication app, InstanceVO instance,
                                                   TenantScope current, String appOwnerUsername) {
        if (app == null || instance == null || current == null) {
            return false;
        }
        String appScope = storedScope(app);
        String instanceScope = storedScope(instance.getOwnerScope());
        if (appScope == null || instanceScope == null) {
            return false;
        }
        if (ResourceScope.USER.equals(appScope)) {
            if (ResourceScope.USER.equals(instanceScope)) {
                return Objects.equals(instance.getTenantId(), app.getTenantId())
                        && StringUtils.hasText(appOwnerUsername)
                        && appOwnerUsername.equals(instance.getCreatedBy());
            }
            if (ResourceScope.ENTERPRISE.equals(instanceScope)) {
                return isEnterpriseVisible(instance.getTenantId(), current);
            }
            if (ResourceScope.ORGANIZATION.equals(instanceScope)) {
                return isOrganizationVisible(instance.getTenantId(), current);
            }
            return false;
        }
        if (ResourceScope.ENTERPRISE.equals(appScope)) {
            return ResourceScope.ENTERPRISE.equals(instanceScope)
                    && Objects.equals(instance.getTenantId(), app.getTenantId())
                    && Objects.equals(enterpriseRootId(current), app.getTenantId());
        }
        if (ResourceScope.ORGANIZATION.equals(appScope)) {
            if (!isOrganizationVisible(app.getTenantId(), current)) {
                return false;
            }
            if (ResourceScope.ENTERPRISE.equals(instanceScope)) {
                return Objects.equals(instance.getTenantId(), enterpriseRootId(current));
            }
            if (ResourceScope.ORGANIZATION.equals(instanceScope)) {
                return Objects.equals(instance.getTenantId(), app.getTenantId())
                        || isOrganizationVisible(instance.getTenantId(), current);
            }
            return false;
        }
        if (ResourceScope.PLATFORM.equals(appScope)) {
            return ResourceScope.PLATFORM.equals(instanceScope);
        }
        return false;
    }

    public static boolean isRouteCompatible(BizApplication app, InstanceVO instance,
                                            ModelRouteVO route, String appOwnerUsername) {
        if (route == null) {
            return true;
        }
        String routeScope = storedScope(route.getOwnerScope());
        String instanceScope = instance == null ? null : storedScope(instance.getOwnerScope());
        if (routeScope == null || instanceScope == null) {
            return false;
        }
        if (ResourceScope.USER.equals(instanceScope)) {
            if (!ResourceScope.USER.equals(routeScope)) {
                return false;
            }
            return !StringUtils.hasText(route.getCreatedBy())
                    || !StringUtils.hasText(appOwnerUsername)
                    || appOwnerUsername.equals(route.getCreatedBy());
        }
        if (ResourceScope.USER.equals(routeScope)) {
            return false;
        }
        String appScope = storedScope(app);
        if (ResourceScope.USER.equals(appScope)) {
            return ResourceScope.ENTERPRISE.equals(routeScope)
                    || ResourceScope.ORGANIZATION.equals(routeScope)
                    || ResourceScope.PLATFORM.equals(routeScope);
        }
        if (ResourceScope.ENTERPRISE.equals(appScope)) {
            return ResourceScope.ENTERPRISE.equals(routeScope);
        }
        if (ResourceScope.ORGANIZATION.equals(appScope)) {
            return ResourceScope.ENTERPRISE.equals(routeScope)
                    || ResourceScope.ORGANIZATION.equals(routeScope);
        }
        if (ResourceScope.PLATFORM.equals(appScope)) {
            return ResourceScope.PLATFORM.equals(routeScope);
        }
        return false;
    }

    private static boolean pathContains(String path, Long tenantId) {
        if (!StringUtils.hasText(path) || tenantId == null) {
            return false;
        }
        for (String part : path.split("/")) {
            if (part.isBlank()) {
                continue;
            }
            try {
                if (tenantId.equals(Long.parseLong(part))) {
                    return true;
                }
            } catch (NumberFormatException ignored) {
                // Ignore malformed path fragments.
            }
        }
        return false;
    }

    private static BizException notFound() {
        return new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
    }

    private static BizException forbidden(String message) {
        return new BizException(CommonErrorCode.FORBIDDEN, message);
    }
}
