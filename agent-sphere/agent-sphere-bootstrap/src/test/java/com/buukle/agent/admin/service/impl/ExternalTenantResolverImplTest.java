package com.buukle.agent.admin.service.impl;

import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.sso.spi.SsoProviderTenantBinding;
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
    private static final String PROVIDER = "bole";
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORG_ID = 5L;

    @Mock
    SsoIdentitySpi ssoIdentitySpi;
    @Mock
    SysTenantMapper tenantMapper;
    @Mock
    SysUserTenantMapper userTenantMapper;

    private ExternalTenantResolverImpl resolver() {
        return new ExternalTenantResolverImpl(ssoIdentitySpi, tenantMapper, userTenantMapper);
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

    private SsoProviderTenantBinding binding(Long tenantId, Long defaultOrgId) {
        return new SsoProviderTenantBinding(
                tenantId, defaultOrgId, true, TenantConstants.STATUS_ACTIVE);
    }

    @Test
    void blankProviderCode_shouldThrowParamInvalid() {
        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller("  ", CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(ssoIdentitySpi, never()).resolveProviderTenant(any());
        verify(tenantMapper, never()).selectById(any());
    }

    @Test
    void unknownProvider_shouldThrowParamInvalid() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER)).willReturn(null);

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectById(any());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void disabledProvider_shouldThrowParamInvalid() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER)).willReturn(
                new SsoProviderTenantBinding(
                        ENTERPRISE_ID, null, false, TenantConstants.STATUS_ACTIVE));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectById(any());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void inactiveProvider_shouldThrowParamInvalid() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER)).willReturn(
                new SsoProviderTenantBinding(
                        ENTERPRISE_ID, null, true, "DISABLED"));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectById(any());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void providerWithoutTenantBinding_shouldThrowParamInvalid() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER)).willReturn(
                new SsoProviderTenantBinding(
                        null, null, true, TenantConstants.STATUS_ACTIVE));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectById(any());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void platformTenant_shouldBeRejected() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(1L, null));
        given(tenantMapper.selectById(1L))
                .willReturn(tenant(1L, "platform", TenantKind.PLATFORM, null));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void organizationWithoutEnterpriseRoot_shouldBeRejected() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ORG_ID, null));
        given(tenantMapper.selectById(ORG_ID))
                .willReturn(tenant(ORG_ID, "org-a", TenantKind.ORGANIZATION, null));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void missingCallerUserId_shouldThrowForbidden() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, null));

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, null));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(tenantMapper, never()).selectById(any());
        verify(userTenantMapper, never()).selectCount(any());
    }

    @Test
    void callerWithoutActiveMembership_shouldThrowForbidden() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, null));
        given(tenantMapper.selectById(ENTERPRISE_ID))
                .willReturn(tenant(ENTERPRISE_ID, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(0L);

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void enterpriseProvider_shouldReturnEnterpriseContext() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, null));
        given(tenantMapper.selectById(ENTERPRISE_ID))
                .willReturn(tenant(ENTERPRISE_ID, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller(" bole ", CALLER_ID);

        assertEquals(2L, context.tenantId());
        assertEquals("acme", context.tenantCode());
        assertEquals("Tenant acme", context.tenantName());
        assertEquals(TenantKind.ENTERPRISE, context.tenantKind());
        assertEquals(2L, context.enterpriseRootId());
        verify(ssoIdentitySpi).resolveProviderTenant(PROVIDER);
        verify(tenantMapper).selectById(ENTERPRISE_ID);
    }

    @Test
    void organizationProviderTenant_shouldReturnEnterpriseRoot() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ORG_ID, null));
        given(tenantMapper.selectById(ORG_ID))
                .willReturn(tenant(ORG_ID, "org-a", TenantKind.ORGANIZATION, ENTERPRISE_ID));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller(PROVIDER, CALLER_ID);

        assertEquals(5L, context.tenantId());
        assertEquals(TenantKind.ORGANIZATION, context.tenantKind());
        assertEquals(2L, context.enterpriseRootId());
    }

    @Test
    void defaultOrgPreferredWhenCallerIsMember() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, ORG_ID));
        given(tenantMapper.selectById(ORG_ID))
                .willReturn(tenant(ORG_ID, "org-a", TenantKind.ORGANIZATION, ENTERPRISE_ID));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller(PROVIDER, CALLER_ID);

        assertEquals(ORG_ID, context.tenantId());
        assertEquals("org-a", context.tenantCode());
        assertEquals(TenantKind.ORGANIZATION, context.tenantKind());
        assertEquals(ENTERPRISE_ID, context.enterpriseRootId());
        verify(tenantMapper).selectById(ORG_ID);
        verify(tenantMapper, never()).selectById(ENTERPRISE_ID);
    }

    @Test
    void defaultOrgMembershipMissingFallsBackToProviderTenant() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, ORG_ID));
        given(tenantMapper.selectById(ORG_ID))
                .willReturn(tenant(ORG_ID, "org-a", TenantKind.ORGANIZATION, ENTERPRISE_ID));
        given(tenantMapper.selectById(ENTERPRISE_ID))
                .willReturn(tenant(ENTERPRISE_ID, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(0L, 1L);

        ExternalTenantContext context = resolver().resolveForCaller(PROVIDER, CALLER_ID);

        assertEquals(ENTERPRISE_ID, context.tenantId());
        assertEquals("acme", context.tenantCode());
        assertEquals(TenantKind.ENTERPRISE, context.tenantKind());
        assertEquals(ENTERPRISE_ID, context.enterpriseRootId());
        verify(tenantMapper).selectById(ORG_ID);
        verify(tenantMapper).selectById(ENTERPRISE_ID);
    }

    @Test
    void invalidDefaultOrgFallsBackToProviderTenant() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, ORG_ID));
        given(tenantMapper.selectById(ORG_ID)).willReturn(null);
        given(tenantMapper.selectById(ENTERPRISE_ID))
                .willReturn(tenant(ENTERPRISE_ID, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(1L);

        ExternalTenantContext context = resolver().resolveForCaller(PROVIDER, CALLER_ID);

        assertEquals(ENTERPRISE_ID, context.tenantId());
        assertEquals(TenantKind.ENTERPRISE, context.tenantKind());
        verify(tenantMapper).selectById(ORG_ID);
        verify(tenantMapper).selectById(ENTERPRISE_ID);
    }

    @Test
    void bothDefaultOrgAndProviderTenantFail_shouldThrowDefaultOrgError() {
        given(ssoIdentitySpi.resolveProviderTenant(PROVIDER))
                .willReturn(binding(ENTERPRISE_ID, ORG_ID));
        given(tenantMapper.selectById(ORG_ID))
                .willReturn(tenant(ORG_ID, "org-a", TenantKind.ORGANIZATION, ENTERPRISE_ID));
        given(tenantMapper.selectById(ENTERPRISE_ID))
                .willReturn(tenant(ENTERPRISE_ID, "acme", TenantKind.ENTERPRISE, null));
        given(userTenantMapper.selectCount(any())).willReturn(0L);

        BizException ex = assertThrows(BizException.class,
                () -> resolver().resolveForCaller(PROVIDER, CALLER_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(tenantMapper).selectById(ORG_ID);
        verify(tenantMapper).selectById(ENTERPRISE_ID);
    }
}
