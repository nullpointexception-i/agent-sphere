package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysRole;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.domain.SysUserTenant;
import com.buukle.agent.admin.dtvo.dto.TenantSaveReq;
import com.buukle.agent.admin.dtvo.vo.UserTenantVO;
import com.buukle.agent.admin.repository.SysRoleMapper;
import com.buukle.agent.admin.repository.SysRolePermissionMapper;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserRoleMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class TenantServiceEnterpriseOrgTest {

    @Mock
    private SysTenantMapper tenantMapper;
    @Mock
    private SysUserTenantMapper userTenantMapper;
    @Mock
    private SysUserRoleMapper userRoleMapper;
    @Mock
    private SysRoleMapper roleMapper;
    @Mock
    private SysRolePermissionMapper rolePermissionMapper;
    @Mock
    private TenantScopeServiceImpl tenantScopeService;
    @Mock
    private TenantResourceProvisioner tenantResourceProvisioner;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private TenantService tenantService;

    @AfterEach
    void clearContexts() {
        TenantScopeHolder.clear();
        AuthContext.clear();
    }

    @Test
    void createEnterpriseAlwaysMountsUnderPlatformAndCreatesRoles() {
        given(tenantMapper.selectById(TenantConstants.PLATFORM_TENANT_ID))
                .willReturn(tenant(1L, TenantKind.PLATFORM, null, "/1/", 0));
        given(tenantMapper.selectCount(any())).willReturn(0L);
        doAnswer(invocation -> {
            SysTenant inserted = invocation.getArgument(0);
            inserted.setId(9L);
            return 1;
        }).when(tenantMapper).insert(any(SysTenant.class));
        given(tenantResourceProvisioner.ensure(any(SysTenant.class), anyString())).willReturn(77L);
        AuthContext.setSuperAdmin(true);

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("ACME");
        req.setName("Acme");
        req.setPid(999L);

        SysTenant created = tenantService.createEnterprise(req);

        assertEquals(TenantConstants.PLATFORM_TENANT_ID, created.getPid());
        assertEquals(TenantKind.ENTERPRISE, created.getTenantKind());
        assertEquals(1, created.getDepth());
        assertEquals(9L, created.getRootEnterpriseId());
        assertEquals("/1/9/", created.getPath());
        assertEquals(77L, created.getCurrentInstanceId());

        ArgumentCaptor<SysRole> roles = ArgumentCaptor.forClass(SysRole.class);
        verify(roleMapper, times(2)).insert(roles.capture());
        assertEquals(
                List.of(TenantConstants.ROLE_ENTERPRISE_ADMIN, TenantConstants.ROLE_USER),
                roles.getAllValues().stream().map(SysRole::getCode).toList());
        verify(tenantResourceProvisioner).ensure(any(SysTenant.class), anyString());
    }

    @Test
    void enterpriseAdminCreatesOrganizationInsideEnterpriseWithoutProvisioning() {
        SysTenant enterprise = tenant(2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        TenantScope scope = new TenantScope(7L, "enterprise-admin", 2L,
                Set.of(2L, 4L), false, Set.of(2L, 4L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        TenantScopeHolder.start(scope);
        given(tenantMapper.selectById(2L)).willReturn(enterprise);
        given(tenantMapper.selectCount(any())).willReturn(0L);
        doAnswer(invocation -> {
            SysTenant inserted = invocation.getArgument(0);
            inserted.setId(10L);
            return 1;
        }).when(tenantMapper).insert(any(SysTenant.class));

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("EAST");
        req.setName("East");

        SysTenant created = tenantService.createOrganization(2L, req);

        assertEquals(TenantKind.ORGANIZATION, created.getTenantKind());
        assertEquals(2L, created.getPid());
        assertEquals(2L, created.getRootEnterpriseId());
        assertEquals(2, created.getDepth());
        assertEquals("/1/2/10/", created.getPath());
        ArgumentCaptor<SysRole> roles = ArgumentCaptor.forClass(SysRole.class);
        verify(roleMapper, times(2)).insert(roles.capture());
        assertEquals(
                List.of(TenantConstants.ROLE_ORG_ADMIN, TenantConstants.ROLE_USER),
                roles.getAllValues().stream().map(SysRole::getCode).toList());
        verify(tenantResourceProvisioner, never()).ensure(any(), anyString());
        verify(tenantResourceProvisioner).ensureCompletions(any(), anyString());
    }

    @Test
    void organizationAdminCannotCreateChildByDefault() {
        SysTenant organization = tenant(10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScope scope = new TenantScope(7L, "org-admin", 10L,
                Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScopeHolder.start(scope);
        AuthContext.setPermissions(Set.of(PermissionCodes.ADMIN_ORGANIZATION_READ));
        given(tenantMapper.selectById(10L)).willReturn(organization);

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("TEAM");
        req.setName("Team");

        assertThrows(BizException.class, () -> tenantService.createOrganization(10L, req));
        verify(tenantMapper, never()).insert(any(SysTenant.class));
    }

    @Test
    void organizationAdminWithCreateChildPermissionCreatesNestedOrganization() {
        SysTenant organization = tenant(10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScope scope = new TenantScope(7L, "org-admin", 10L,
                Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScopeHolder.start(scope);
        AuthContext.setPermissions(Set.of(PermissionCodes.ORG_CREATE_CHILD));
        given(tenantMapper.selectById(10L)).willReturn(organization);
        given(tenantMapper.selectCount(any())).willReturn(0L);
        doAnswer(invocation -> {
            SysTenant inserted = invocation.getArgument(0);
            inserted.setId(11L);
            return 1;
        }).when(tenantMapper).insert(any(SysTenant.class));

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("TEAM");
        req.setName("Team");

        SysTenant created = tenantService.createOrganization(10L, req);

        assertEquals(TenantKind.ORGANIZATION, created.getTenantKind());
        assertEquals(10L, created.getPid());
        assertEquals(2L, created.getRootEnterpriseId());
        assertEquals(3, created.getDepth());
        assertEquals("/1/2/10/11/", created.getPath());
    }

    @Test
    void enterpriseCannotCreateOrganizationUnderAnotherEnterprise() {
        SysTenant enterprise = tenant(2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        SysTenant otherEnterprise = tenant(3L, TenantKind.ENTERPRISE, 3L, "/1/3/", 1);
        TenantScope scope = new TenantScope(7L, "enterprise-admin", 2L,
                Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        TenantScopeHolder.start(scope);
        given(tenantMapper.selectById(2L)).willReturn(enterprise);
        given(tenantMapper.selectById(3L)).willReturn(otherEnterprise);

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("X");
        req.setName("X");

        assertThrows(BizException.class, () -> tenantService.createOrganization(3L, req));
        verify(tenantMapper, never()).insert(any(SysTenant.class));
    }

    @Test
    void enterpriseAdminCanMoveOrganizationWithinEnterpriseAndRebuildPaths() {
        SysTenant enterprise = tenant(2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        SysTenant source = tenant(10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        source.setPid(2L);
        SysTenant newParent = tenant(11L, TenantKind.ORGANIZATION, 2L, "/1/2/11/", 2);
        newParent.setPid(2L);
        SysTenant child = tenant(12L, TenantKind.ORGANIZATION, 2L, "/1/2/10/12/", 3);
        child.setPid(10L);

        TenantScope scope = new TenantScope(7L, "enterprise-admin", 2L,
                Set.of(2L, 10L, 11L, 12L), false, Set.of(2L, 10L, 11L, 12L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        TenantScopeHolder.start(scope);
        given(tenantMapper.selectById(2L)).willReturn(enterprise);
        given(tenantMapper.selectById(10L)).willReturn(source);
        given(tenantMapper.selectById(11L)).willReturn(newParent);
        given(tenantScopeService.subtreeIds(10L)).willReturn(Set.of(10L, 12L));
        given(tenantMapper.selectList(any())).willReturn(List.of(child));

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("T10");
        req.setName("Tenant 10");
        req.setPid(11L);

        SysTenant moved = tenantService.updateOrganization(10L, req);

        assertEquals(11L, moved.getPid());
        assertEquals("/1/2/11/10/", moved.getPath());
        assertEquals(3, moved.getDepth());
        assertEquals("/1/2/11/10/12/", child.getPath());
        assertEquals(4, child.getDepth());
        verify(tenantMapper).updateById(source);
        verify(tenantMapper).updateById(child);
    }

    @Test
    void movingOrganizationUnderItsDescendantIsRejected() {
        SysTenant enterprise = tenant(2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        SysTenant source = tenant(10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        source.setPid(2L);
        SysTenant descendant = tenant(12L, TenantKind.ORGANIZATION, 2L, "/1/2/10/12/", 3);
        descendant.setPid(10L);

        TenantScope scope = new TenantScope(7L, "enterprise-admin", 2L,
                Set.of(2L, 10L, 12L), false, Set.of(2L, 10L, 12L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        TenantScopeHolder.start(scope);
        given(tenantMapper.selectById(2L)).willReturn(enterprise);
        given(tenantMapper.selectById(10L)).willReturn(source);
        given(tenantMapper.selectById(12L)).willReturn(descendant);
        given(tenantScopeService.subtreeIds(10L)).willReturn(Set.of(10L, 12L));

        TenantSaveReq req = new TenantSaveReq();
        req.setCode("T10");
        req.setName("Tenant 10");
        req.setPid(12L);

        assertThrows(BizException.class, () -> tenantService.updateOrganization(10L, req));
        verify(tenantMapper, never()).updateById(any(SysTenant.class));
    }

    @Test
    void listUserAssignmentsIncludesHierarchyPathNames() {
        AuthContext.setUserId(7L);
        SysUserTenant row = new SysUserTenant();
        row.setUserId(7L);
        row.setTenantId(10L);
        row.setIsCurrent(true);
        row.setVisibility(TenantConstants.VISIBILITY_TENANT_SUBTREE);
        row.setStatus(TenantConstants.STATUS_ACTIVE);

        SysTenant platform = tenant(1L, TenantKind.PLATFORM, null, "/1/", 0);
        SysTenant enterprise = tenant(2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        SysTenant organization = tenant(10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        enterprise.setPid(1L);
        organization.setPid(2L);

        given(userTenantMapper.selectList(any())).willReturn(List.of(row));
        given(tenantMapper.selectBatchIds(any()))
                .willReturn(List.of(platform, enterprise, organization));

        List<UserTenantVO> result =
                tenantService.listUserAssignments(7L);

        assertEquals(1, result.size());
        UserTenantVO vo = result.get(0);
        assertEquals(TenantKind.ORGANIZATION, vo.getTenantKind());
        assertEquals(2L, vo.getRootEnterpriseId());
        assertEquals(2L, vo.getParentId());
        assertEquals("/1/2/10/", vo.getPath());
        assertEquals(2, vo.getDepth());
        assertEquals(List.of("Tenant 1", "Tenant 2", "Tenant 10"), vo.getPathNames());
        assertEquals(true, vo.getIsCurrent());
    }

    private static SysTenant tenant(Long id, String kind, Long rootEnterpriseId,
                                    String path, int depth) {
        SysTenant tenant = new SysTenant();
        tenant.setId(id);
        tenant.setCode("T" + id);
        tenant.setName("Tenant " + id);
        tenant.setStatus(TenantConstants.STATUS_ACTIVE);
        tenant.setTenantKind(kind);
        tenant.setRootEnterpriseId(rootEnterpriseId);
        tenant.setPath(path);
        tenant.setDepth(depth);
        return tenant;
    }
}
