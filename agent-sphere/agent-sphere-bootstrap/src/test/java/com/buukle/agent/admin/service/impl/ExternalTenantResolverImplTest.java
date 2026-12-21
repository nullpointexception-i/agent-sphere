package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ExternalTenantResolverImplTest {

    private static final Long CALLER_ID = 11L;

    @Mock
    SysTenantMapper tenantMapper;
    @Mock
    SysUserTenantMapper userTenantMapper;

    private ExternalTenantResolverImpl resolver() {
        return new ExternalTenantResolverImpl(tenantMapper, userTenantMapper);
    }

    private SysTenant tenant(Long id, String code, String kind, Long rootEnterpriseId) {
        SysTenant tenant = new SysTenant();
        tenant.setId(id);
        tenant.setCode(code);
        tenant.setName("Tenant " + code);
        tenant.setTenantKind(kind);
        tenant.setRootEnterpriseId(rootEnterpriseId);
        tenant.setStatus(TenantConstants.STATUS_ACTIVE);
        return tenant;
    }

    @Test
    void blankTenantCode_shouldThrowParamInvalid() {
        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("  ", CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectOne(any());
    }

    @Test
    void unknownOrDisabledTenant_shouldThrowParamInvalid() {
        given(tenantMapper.selectOne(any())).willReturn(null);

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("missing", CALLER_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void platformTenant_shouldBeRejected() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(1L, "platform", TenantKind.PLATFORM, null));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("platform", CALLER_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void organizationWithoutEnterpriseRoot_shouldBeRejected() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(5L, "org-a", TenantKind.ORGANIZATION, null));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("org-a", CALLER_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void missingCallerUserId_shouldThrowForbidden() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(2L, "acme", TenantKind.ENTERPRISE, 2L));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("acme", null));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void callerWithoutActiveMembership_shouldThrowForbidden() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(2L, "acme", TenantKind.ENTERPRISE, 2L));
        given(userTenantMapper.selectCount(any())).willReturn(0L);

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("acme", CALLER_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void enterpriseTenant_shouldReturnEnterpriseContext() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(2L, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller(" acme ", CALLER_ID);

        assertEquals(2L, context.tenantId());
        assertEquals("acme", context.tenantCode());
        assertEquals("Tenant acme", context.tenantName());
        assertEquals(TenantKind.ENTERPRISE, context.tenantKind());
        assertEquals(2L, context.enterpriseRootId());
    }

    @Test
    void organizationTenant_shouldReturnEnterpriseRoot() {
        given(tenantMapper.selectOne(any()))
                .willReturn(tenant(5L, "org-a", TenantKind.ORGANIZATION, 2L));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller("org-a", CALLER_ID);

        assertEquals(5L, context.tenantId());
        assertEquals(TenantKind.ORGANIZATION, context.tenantKind());
        assertEquals(2L, context.enterpriseRootId());
    }
}
