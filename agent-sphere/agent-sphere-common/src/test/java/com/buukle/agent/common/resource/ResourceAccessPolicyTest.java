package com.buukle.agent.common.resource;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ResourceAccessPolicyTest {

    private static final Long USER_ID = 7L;
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final Long OTHER_ENTERPRISE_ID = 3L;
    private static final Long PLATFORM_TENANT_ID = TenantKind.PLATFORM_TENANT_ID;
    private static final String USERNAME = "alice";
    private static final String OTHER_USERNAME = "bob";
    private static final String ENTERPRISE_PATH = "/1/2/";
    private static final String ORGANIZATION_PATH = "/1/2/10/";
    private static final int ENTERPRISE_DEPTH = 1;
    private static final int ORGANIZATION_DEPTH = 2;

    @BeforeEach
    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
        TenantContext.clear();
        TenantUtil.stop();
    }

    @Test
    void requireCurrentUsername_returnsAuthenticatedUser() {
        login(USERNAME);

        assertEquals(USERNAME, ResourceAccessPolicy.requireCurrentUsername());
    }

    @Test
    void requireCurrentUsername_missingFailsClosed() {
        BizException ex = assertThrows(BizException.class,
                ResourceAccessPolicy::requireCurrentUsername);

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
    }

    @Test
    void requireCurrentUsername_blankFailsClosed() {
        login("   ");

        BizException ex = assertThrows(BizException.class,
                ResourceAccessPolicy::requireCurrentUsername);

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
    }

    @Test
    void requireCurrentTenantId_returnsCurrentTenantFromScope() {
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertEquals(ENTERPRISE_ID, ResourceAccessPolicy.requireCurrentTenantId());
    }

    @Test
    void requireCurrentTenantId_missingContextFailsClosed() {
        BizException ex = assertThrows(BizException.class,
                ResourceAccessPolicy::requireCurrentTenantId);

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void requireCurrentTenantId_emptyScopeFailsClosed() {
        TenantScopeHolder.start(TenantScope.empty(USER_ID, USERNAME));

        BizException ex = assertThrows(BizException.class,
                ResourceAccessPolicy::requireCurrentTenantId);

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void requireCurrentTenantId_fallsBackToLegacyTenantContext() {
        TenantContext.set(ENTERPRISE_ID);

        assertEquals(ENTERPRISE_ID, ResourceAccessPolicy.requireCurrentTenantId());
    }

    @Test
    void personalScope_returnsCurrentUsernameAndTenant() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        PersonalScope scope = ResourceAccessPolicy.personalScope();

        assertEquals(USERNAME, scope.username());
        assertEquals(ENTERPRISE_ID, scope.tenantId());
    }

    @Test
    void assertPersonalOwnership_acceptsOwnerInCurrentTenant() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertDoesNotThrow(() -> ResourceAccessPolicy.assertPersonalOwnership(
                ResourceScope.USER, USERNAME, ENTERPRISE_ID));
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertPersonalOwnership(
                ResourceScope.USER.toLowerCase(), USERNAME, ENTERPRISE_ID));
    }

    @Test
    void assertPersonalOwnership_rejectsNonUserScopes() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        for (String ownerScope : new String[]{null, "", ResourceScope.ENTERPRISE,
                ResourceScope.ORGANIZATION, ResourceScope.PLATFORM, ResourceScope.LEGACY_TENANT}) {
            BizException ex = assertThrows(BizException.class,
                    () -> ResourceAccessPolicy.assertPersonalOwnership(
                            ownerScope, USERNAME, ENTERPRISE_ID));
            assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        }
    }

    @Test
    void assertPersonalOwnership_rejectsOtherOwner() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertPersonalOwnership(
                        ResourceScope.USER, OTHER_USERNAME, ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertPersonalOwnership_rejectsOtherTenant() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertPersonalOwnership(
                        ResourceScope.USER, USERNAME, OTHER_ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertPersonalOwnership_requiresAuthentication() {
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertPersonalOwnership(
                        ResourceScope.USER, USERNAME, ENTERPRISE_ID));

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_enterpriseContextAllowsReadAndManage() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, true));
    }

    @Test
    void assertEnterpriseShared_organizationContextIsReadOnly() {
        login(USERNAME);
        startScope(ORGANIZATION_ID, TenantKind.ORGANIZATION, ENTERPRISE_ID,
                ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, true));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_rejectsCrossEnterpriseContext() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, OTHER_ENTERPRISE_ID, OTHER_ENTERPRISE_ID, false));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_rejectsNonEnterpriseScope() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        for (String ownerScope : new String[]{null, "", ResourceScope.USER,
                ResourceScope.ORGANIZATION, ResourceScope.PLATFORM, ResourceScope.LEGACY_TENANT}) {
            BizException ex = assertThrows(BizException.class,
                    () -> ResourceAccessPolicy.assertEnterpriseShared(
                            ownerScope, ENTERPRISE_ID, ENTERPRISE_ID, false));
            assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        }
    }

    @Test
    void assertEnterpriseShared_rejectsNonRootOwnerTenant() {
        login(USERNAME);
        startScope(ORGANIZATION_ID, TenantKind.ORGANIZATION, ENTERPRISE_ID,
                ORGANIZATION_PATH, ORGANIZATION_DEPTH);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ORGANIZATION_ID, ENTERPRISE_ID, false));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_rejectsPlatformContext() {
        login(USERNAME);
        startScope(PLATFORM_TENANT_ID, TenantKind.PLATFORM, null, "/1/", 0);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_organizationWithoutEnterpriseMetadataFailsClosed() {
        login(USERNAME);
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, ORGANIZATION_ID,
                Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID)));

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_legacyTenantOnlyAtEnterpriseRootAllowsReadAndManage() {
        login(USERNAME);
        TenantScopeHolder.start(TenantScope.tenantOnly(ENTERPRISE_ID, USERNAME));

        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, true));
    }

    @Test
    void assertEnterpriseShared_requiresTenantContext() {
        login(USERNAME);

        BizException ex = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, false));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void assertEnterpriseShared_permissionOverloadRequiresManagementGrantInEnterpriseContext() {
        login(USERNAME);
        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);

        BizException missingGrant = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID,
                        PermissionCodes.INSTANCE_TENANT));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), missingGrant.getErrorCode());

        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertEnterpriseShared(
                ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID,
                PermissionCodes.INSTANCE_TENANT));

        startScope(ORGANIZATION_ID, TenantKind.ORGANIZATION, ENTERPRISE_ID,
                ORGANIZATION_PATH, ORGANIZATION_DEPTH);
        BizException organizationContext = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertEnterpriseShared(
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID,
                        PermissionCodes.INSTANCE_TENANT));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), organizationContext.getErrorCode());
    }

    @Test
    void hasManagePermission_acceptsSuperAdminAndGrantedPermission() {
        assertFalse(ResourceAccessPolicy.hasManagePermission(PermissionCodes.INSTANCE_TENANT));

        AuthContext.setSuperAdmin(true);
        assertTrue(ResourceAccessPolicy.hasManagePermission(PermissionCodes.INSTANCE_TENANT));

        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        assertTrue(ResourceAccessPolicy.hasManagePermission(PermissionCodes.INSTANCE_TENANT));
        assertFalse(ResourceAccessPolicy.hasManagePermission(PermissionCodes.MODEL_PROVIDER_TENANT));
    }

    @Test
    void assertPlatformAdmin_requiresSuperAdminOrPlatformPermission() {
        login(USERNAME);
        startScope(PLATFORM_TENANT_ID, TenantKind.PLATFORM, null, "/1/", 0);

        BizException missingPermission = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.ADMIN_TENANT_READ));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), missingPermission.getErrorCode());

        AuthContext.setPermissions(Set.of(PermissionCodes.ADMIN_TENANT_READ));
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertPlatformAdmin(
                PermissionCodes.ADMIN_TENANT_READ));

        startScope(ENTERPRISE_ID, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                ENTERPRISE_PATH, ENTERPRISE_DEPTH);
        BizException nonPlatform = assertThrows(BizException.class,
                () -> ResourceAccessPolicy.assertPlatformAdmin(PermissionCodes.ADMIN_TENANT_READ));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), nonPlatform.getErrorCode());

        AuthContext.setSuperAdmin(true);
        assertDoesNotThrow(() -> ResourceAccessPolicy.assertPlatformAdmin(
                PermissionCodes.ADMIN_TENANT_READ));
    }

    private static void login(String username) {
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername(username);
    }

    private static void startScope(Long currentTenantId, String tenantKind,
                                   Long enterpriseRootId, String path, int depth) {
        TenantScopeHolder.start(new TenantScope(
                USER_ID, USERNAME, currentTenantId, Set.of(currentTenantId),
                false, Set.of(currentTenantId), false,
                tenantKind, enterpriseRootId, path, depth));
    }
}
