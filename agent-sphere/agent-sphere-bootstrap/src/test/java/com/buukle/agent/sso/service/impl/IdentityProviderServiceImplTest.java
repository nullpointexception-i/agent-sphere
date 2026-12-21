package com.buukle.agent.sso.service.impl;

import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.TenantInfo;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.sso.domain.IdentityProvider;
import com.buukle.agent.sso.dtvo.dto.CreateIdentityProviderDTO;
import com.buukle.agent.sso.dtvo.dto.UpdateIdentityProviderDTO;
import com.buukle.agent.sso.dtvo.vo.IdentityProviderVO;
import com.buukle.agent.sso.repository.IdentityProviderMapper;
import com.buukle.agent.sso.service.SsoOidcClient;
import com.buukle.agent.sso.service.converter.IdentityProviderConverter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class IdentityProviderServiceImplTest {

    @Mock
    private IdentityProviderMapper identityProviderMapper;
    @Mock
    private IdentityProviderConverter identityProviderConverter;
    @Mock
    private SsoOidcClient ssoOidcClient;
    @Mock
    private SystemConfigSpi systemConfigSpi;
    @Mock
    private TenantProvisioningSpi tenantProvisioningSpi;
    @Mock
    private RoleSpi roleSpi;

    private IdentityProviderServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new IdentityProviderServiceImpl(
                identityProviderConverter,
                ssoOidcClient,
                systemConfigSpi,
                tenantProvisioningSpi,
                roleSpi);
        ReflectionTestUtils.setField(service, "baseMapper", identityProviderMapper);
    }

    @AfterEach
    void clearContexts() {
        TenantScopeHolder.clear();
        AuthContext.clear();
    }

    @Test
    void enterpriseAdminCreateBindsCurrentEnterpriseAndUsesUserRole() {
        enterEnterpriseContext(3L);
        given(identityProviderMapper.selectCount(any())).willReturn(0L);
        given(identityProviderMapper.insert(any(IdentityProvider.class))).willReturn(1);
        IdentityProvider provider = new IdentityProvider();
        given(identityProviderConverter.toDO(any())).willReturn(provider);
        given(roleSpi.findUserRoleId(3L)).willReturn(51L);
        given(identityProviderConverter.toVO(provider)).willReturn(new IdentityProviderVO());
        given(tenantProvisioningSpi.findTenantName(3L)).willReturn("BOLE");

        CreateIdentityProviderDTO dto = createDto();
        service.createProvider(dto);

        assertEquals(3L, provider.getTenantId());
        assertEquals(TenantKind.ENTERPRISE, provider.getScopeKind());
        assertEquals(51L, provider.getDefaultRoleId());
        verify(identityProviderMapper).insert(provider);
        verify(roleSpi).findUserRoleId(3L);
    }

    @Test
    void platformAdminMustBindActiveEnterpriseWhenCreatingProvider() {
        enterPlatformContext();
        CreateIdentityProviderDTO dto = createDto();
        dto.setTenantId(null);

        assertThrows(BizException.class, () -> service.createProvider(dto));
        verify(identityProviderMapper, never()).insert(any(IdentityProvider.class));
    }

    @Test
    void platformAdminCreateRejectsOrganizationAsProviderOwner() {
        enterPlatformContext();
        given(identityProviderMapper.selectCount(any())).willReturn(0L);
        given(tenantProvisioningSpi.findTenant(15L))
                .willReturn(new TenantInfo(15L, "EAST", "East",
                        TenantKind.ORGANIZATION, 3L, true));
        CreateIdentityProviderDTO dto = createDto();
        dto.setTenantId(15L);

        assertThrows(BizException.class, () -> service.createProvider(dto));
        verify(identityProviderMapper, never()).insert(any(IdentityProvider.class));
    }

    @Test
    void createRejectsDefaultOrganizationFromAnotherEnterprise() {
        enterEnterpriseContext(3L);
        given(identityProviderMapper.selectCount(any())).willReturn(0L);
        given(tenantProvisioningSpi.findTenant(15L))
                .willReturn(new TenantInfo(15L, "EAST", "East",
                        TenantKind.ORGANIZATION, 4L, true));
        CreateIdentityProviderDTO dto = createDto();
        dto.setDefaultOrgId(15L);

        assertThrows(BizException.class, () -> service.createProvider(dto));
        verify(identityProviderMapper, never()).insert(any(IdentityProvider.class));
    }

    @Test
    void updateRejectsDefaultRoleOutsideTargetTenant() {
        enterEnterpriseContext(3L);
        IdentityProvider existing = new IdentityProvider();
        existing.setId(5L);
        existing.setTenantId(3L);
        existing.setScopeKind(TenantKind.ENTERPRISE);
        existing.setDefaultRoleId(51L);
        given(identityProviderMapper.selectById(5L)).willReturn(existing);
        given(roleSpi.findTenantIdByRoleId(99L)).willReturn(4L);
        UpdateIdentityProviderDTO dto = new UpdateIdentityProviderDTO();
        dto.setName("BOLE SSO");
        dto.setIssuer("https://idp.example.com");
        dto.setClientId("client");
        dto.setAuthorizationEndpoint("https://idp.example.com/auth");
        dto.setTokenEndpoint("https://idp.example.com/token");
        dto.setJwksUrl("https://idp.example.com/jwks");
        dto.setDefaultRoleId(99L);

        assertThrows(BizException.class, () -> service.updateProvider(5L, dto));
        verify(identityProviderMapper, never()).updateById(any(IdentityProvider.class));
    }

    private static CreateIdentityProviderDTO createDto() {
        CreateIdentityProviderDTO dto = new CreateIdentityProviderDTO();
        dto.setCode("business");
        dto.setName("Business SSO");
        dto.setIssuer("https://idp.example.com");
        dto.setClientId("client");
        dto.setClientSecret("secret");
        dto.setAuthorizationEndpoint("https://idp.example.com/auth");
        dto.setTokenEndpoint("https://idp.example.com/token");
        dto.setJwksUrl("https://idp.example.com/jwks");
        return dto;
    }

    private static void enterEnterpriseContext(long enterpriseId) {
        TenantScopeHolder.start(new TenantScope(
                7L, "admin", enterpriseId, Set.of(enterpriseId), false,
                Set.of(enterpriseId), true, TenantKind.ENTERPRISE,
                enterpriseId, "/1/" + enterpriseId + "/", 1));
    }

    private static void enterPlatformContext() {
        AuthContext.setSuperAdmin(true);
        TenantScopeHolder.start(new TenantScope(
                7L, "root", 1L, Set.of(1L), false, Set.of(1L), true,
                TenantKind.PLATFORM, null, "/1/", 0));
    }
}
