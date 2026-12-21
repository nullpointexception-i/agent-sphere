package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.domain.SysUserTenant;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;

@ExtendWith(MockitoExtension.class)
class TenantScopeServiceImplTest {

    @Mock
    private SysTenantMapper tenantMapper;
    @Mock
    private SysUserTenantMapper userTenantMapper;

    @InjectMocks
    private TenantScopeServiceImpl service;

    @AfterEach
    void clearAuth() {
        AuthContext.clear();
    }

    @Test
    void resolveCarriesTenantKindEnterpriseAndPath() {
        SysUserTenant assignment = new SysUserTenant();
        assignment.setUserId(7L);
        assignment.setTenantId(15L);
        assignment.setVisibility(TenantConstants.VISIBILITY_TENANT_SUBTREE);
        assignment.setIsCurrent(true);
        assignment.setStatus(TenantConstants.STATUS_ACTIVE);
        given(userTenantMapper.selectList(any())).willReturn(List.of(assignment));

        SysTenant enterprise = tenant(2L, 1L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1);
        SysTenant org = tenant(15L, 2L, TenantKind.ORGANIZATION, 2L, "/1/2/15/", 2);
        SysTenant child = tenant(16L, 15L, TenantKind.ORGANIZATION, 2L, "/1/2/15/16/", 3);
        given(tenantMapper.selectById(15L)).willReturn(org);
        given(tenantMapper.selectList(any())).willReturn(List.of(enterprise, org, child));

        TenantScope scope = service.resolve(7L, "alice");

        assertEquals(15L, scope.currentTenantId());
        assertEquals(TenantKind.ORGANIZATION, scope.tenantKind());
        assertEquals(2L, scope.enterpriseId());
        assertEquals("/1/2/15/", scope.path());
        assertEquals(2, scope.depth());
        assertTrue(scope.visibleTenantIds().containsAll(Set.of(15L, 16L)));
    }

    private static SysTenant tenant(Long id, Long pid, String kind,
                                    Long rootEnterpriseId, String path, int depth) {
        SysTenant tenant = new SysTenant();
        tenant.setId(id);
        tenant.setPid(pid);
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
