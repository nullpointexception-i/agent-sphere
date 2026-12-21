package com.buukle.agent.application.service.support;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/** Ownership, member, and instance-binding policy for applications. */
@ExtendWith(MockitoExtension.class)
class ApplicationAccessPolicyTest {

    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final Long OTHER_ENTERPRISE_ID = 3L;
    private static final Long PLATFORM_ID = TenantKind.PLATFORM_TENANT_ID;
    private static final Long OWNER_USER_ID = 7L;
    private static final Long OTHER_USER_ID = 9L;
    private static final String OWNER_USERNAME = "owner";
    private static final String OTHER_USERNAME = "member";

    @Mock
    private BizApplicationMemberMapper memberMapper;

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void personalMemberCanReadButCannotManage() {
        login(OTHER_USER_ID, OTHER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        when(memberMapper.selectCount(any())).thenReturn(1L, 0L);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanRead(app, memberMapper));
        assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void personalAdminMemberCanManageApplication() {
        login(OTHER_USER_ID, OTHER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        when(memberMapper.selectCount(any())).thenReturn(1L);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void personalOwnerCanManageApplication() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void nonMemberCannotReadPersonalApplication() {
        login(OTHER_USER_ID, OTHER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        when(memberMapper.selectCount(any())).thenReturn(0L);

        BizException error = assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanRead(app, memberMapper));
        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void memberInAnotherEnterpriseCannotReadPersonalApplication() {
        login(OTHER_USER_ID, OTHER_USERNAME);
        startEnterpriseScope(OTHER_ENTERPRISE_ID);
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);

        BizException error = assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanRead(app, memberMapper));
        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void organizationAdminCanReadEnterpriseAppButCannotManageIt() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startOrganizationScope();
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(2L, ResourceScope.ENTERPRISE, ENTERPRISE_ID,
                null, OWNER_USERNAME);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanRead(app, memberMapper));
        assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void enterpriseAdminCanManageEnterpriseApp() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(2L, ResourceScope.ENTERPRISE, ENTERPRISE_ID,
                null, OWNER_USERNAME);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void enterpriseAdminCannotManageAnotherEnterpriseApp() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(2L, ResourceScope.ENTERPRISE, OTHER_ENTERPRISE_ID,
                null, OWNER_USERNAME);

        assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void organizationAdminCanManageOwnOrganizationApp() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startOrganizationScope();
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(3L, ResourceScope.ORGANIZATION, ORGANIZATION_ID,
                null, OWNER_USERNAME);

        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void organizationAdminCannotManageAnotherOrganizationApp() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startOrganizationScope();
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(3L, ResourceScope.ORGANIZATION, 11L,
                null, OWNER_USERNAME);

        assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void platformApplicationOnlyManagedByPlatformAdmin() {
        login(OWNER_USER_ID, OWNER_USERNAME);
        startEnterpriseScope(ENTERPRISE_ID);
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(4L, ResourceScope.PLATFORM, 0L, null, "system");

        assertThrows(BizException.class,
                () -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));

        TenantScopeHolder.clear();
        startPlatformScope();
        assertDoesNotThrow(() -> ApplicationAccessPolicy.assertCanManage(app, memberMapper));
    }

    @Test
    void sharedApplicationCannotBindPersonalInstance() {
        BizApplication app = application(2L, ResourceScope.ENTERPRISE, ENTERPRISE_ID,
                null, OWNER_USERNAME);
        TenantScope scope = simpleEnterpriseScope();

        assertFalse(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(1L, ResourceScope.USER, ENTERPRISE_ID, OWNER_USERNAME), scope, OWNER_USERNAME));
    }

    @Test
    void personalApplicationCannotBindAnotherUsersPersonalInstance() {
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        TenantScope scope = simpleEnterpriseScope();

        assertTrue(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(1L, ResourceScope.USER, ENTERPRISE_ID, OWNER_USERNAME), scope, OWNER_USERNAME));
        assertFalse(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(2L, ResourceScope.USER, ENTERPRISE_ID, OTHER_USERNAME), scope, OWNER_USERNAME));
    }

    @Test
    void personalApplicationCanBindAccessibleSharedInstance() {
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        TenantScope scope = simpleEnterpriseScope();

        assertTrue(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(3L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, "admin"), scope, OWNER_USERNAME));
    }

    @Test
    void organizationApplicationCanBindOrganizationOrEnterpriseSharedInstance() {
        BizApplication app = application(3L, ResourceScope.ORGANIZATION, ORGANIZATION_ID,
                null, OWNER_USERNAME);
        TenantScope scope = simpleOrganizationScope();

        assertTrue(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(4L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, "admin"), scope, OWNER_USERNAME));
        assertTrue(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(5L, ResourceScope.ORGANIZATION, ORGANIZATION_ID, "org-admin"), scope, OWNER_USERNAME));
        assertFalse(ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance(6L, ResourceScope.USER, ENTERPRISE_ID, OWNER_USERNAME), scope, OWNER_USERNAME));
    }

    @Test
    void personalInstanceRequiresPersonalRouteAndSharedInstanceRejectsPersonalRoute() {
        BizApplication app = application(1L, ResourceScope.USER, ENTERPRISE_ID,
                OWNER_USER_ID, OWNER_USERNAME);
        InstanceVO personal = instance(1L, ResourceScope.USER, ENTERPRISE_ID, OWNER_USERNAME);
        InstanceVO shared = instance(2L, ResourceScope.ENTERPRISE, ENTERPRISE_ID, "admin");

        assertFalse(ApplicationAccessPolicy.isRouteCompatible(app, personal,
                route(ResourceScope.ENTERPRISE, "admin"), OWNER_USERNAME));
        assertFalse(ApplicationAccessPolicy.isRouteCompatible(app, shared,
                route(ResourceScope.USER, OWNER_USERNAME), OWNER_USERNAME));
        assertTrue(ApplicationAccessPolicy.isRouteCompatible(app, shared,
                route(ResourceScope.ENTERPRISE, "admin"), OWNER_USERNAME));
    }

    private static BizApplication application(Long id, String scope, Long tenantId,
                                               Long ownerUserId, String createdBy) {
        BizApplication app = new BizApplication();
        app.setId(id);
        app.setOwnerScope(scope);
        app.setTenantId(tenantId);
        app.setOwnerUserId(ownerUserId);
        app.setCreatedBy(createdBy);
        return app;
    }

    private static InstanceVO instance(Long id, String scope, Long tenantId, String createdBy) {
        InstanceVO instance = new InstanceVO();
        instance.setId(id);
        instance.setOwnerScope(scope);
        instance.setTenantId(tenantId);
        instance.setCreatedBy(createdBy);
        instance.setStatus("ENABLED");
        instance.setInstanceRole("CHAT");
        instance.setModelRouteId(20L);
        return instance;
    }

    private static ModelRouteVO route(String scope, String createdBy) {
        ModelRouteVO route = new ModelRouteVO();
        route.setId(20L);
        route.setOwnerScope(scope);
        route.setCreatedBy(createdBy);
        return route;
    }

    private static void login(Long userId, String username) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setPermissions(Set.of());
    }

    private static void startEnterpriseScope(Long enterpriseId) {
        TenantContext.set(enterpriseId);
        TenantScopeHolder.start(new TenantScope(OWNER_USER_ID, OWNER_USERNAME,
                enterpriseId, Set.of(enterpriseId), false, Set.of(enterpriseId), true,
                TenantKind.ENTERPRISE, enterpriseId, "/1/" + enterpriseId + "/", 1));
    }

    private static void startOrganizationScope() {
        TenantContext.set(ORGANIZATION_ID);
        TenantScopeHolder.start(new TenantScope(OWNER_USER_ID, OWNER_USERNAME,
                ORGANIZATION_ID, Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID), true,
                TenantKind.ORGANIZATION, ENTERPRISE_ID, "/1/2/10/", 2));
    }

    private static void startPlatformScope() {
        TenantContext.set(PLATFORM_ID);
        TenantScopeHolder.start(new TenantScope(OWNER_USER_ID, OWNER_USERNAME,
                PLATFORM_ID, Set.of(PLATFORM_ID), false, Set.of(PLATFORM_ID), true,
                TenantKind.PLATFORM, null, "/1/", 0));
    }

    private static TenantScope simpleEnterpriseScope() {
        return new TenantScope(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID,
                Set.of(ENTERPRISE_ID), false, Set.of(ENTERPRISE_ID), true,
                TenantKind.ENTERPRISE, ENTERPRISE_ID, "/1/2/", 1);
    }

    private static TenantScope simpleOrganizationScope() {
        return new TenantScope(OWNER_USER_ID, OWNER_USERNAME, ORGANIZATION_ID,
                Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID), true,
                TenantKind.ORGANIZATION, ENTERPRISE_ID, "/1/2/10/", 2);
    }
}
