package com.buukle.agent.sso.service.impl;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.sso.domain.IdentityProvider;
import com.buukle.agent.sso.repository.IdentityProviderMapper;
import com.buukle.agent.sso.repository.SsoIdentityMapper;
import com.buukle.agent.sso.service.SsoOidcClient;
import com.buukle.agent.sso.service.SsoProvisioningService;
import com.buukle.agent.sso.service.SsoServiceImpl;
import com.buukle.agent.sso.spi.SsoProviderTenantBinding;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class SsoServiceImplResolveProviderTenantTest {

    @Mock
    IdentityProviderMapper identityProviderMapper;
    @Mock
    SsoIdentityMapper ssoIdentityMapper;
    @Mock
    SsoOidcClient ssoOidcClient;
    @Mock
    SsoProvisioningService provisioningService;
    @Mock
    UserSpi userSpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    SystemConfigSpi systemConfigSpi;

    SsoServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new SsoServiceImpl(identityProviderMapper, ssoIdentityMapper, ssoOidcClient,
                provisioningService, userSpi, redissonClient,
                new AgentRuntimeProperties(), systemConfigSpi);
    }

    @Test
    void blankProviderCode_returnsNullWithoutQuery() {
        assertNull(service.resolveProviderTenant(null));
        assertNull(service.resolveProviderTenant("  "));
        verifyNoInteractions(identityProviderMapper);
    }

    @Test
    void unknownProviderCode_returnsNull() {
        given(identityProviderMapper.selectOne(any())).willReturn(null);

        assertNull(service.resolveProviderTenant("missing"));
        verify(identityProviderMapper).selectOne(any());
    }

    @Test
    void knownProviderCode_returnsTenantBinding() {
        IdentityProvider provider = new IdentityProvider();
        provider.setCode("business");
        provider.setTenantId(11L);
        provider.setDefaultOrgId(15L);
        provider.setEnabled(true);
        provider.setStatus("ACTIVE");
        given(identityProviderMapper.selectOne(any())).willReturn(provider);

        SsoProviderTenantBinding binding = service.resolveProviderTenant(" business ");

        assertEquals(11L, binding.tenantId());
        assertEquals(15L, binding.defaultOrgId());
        assertEquals(Boolean.TRUE, binding.enabled());
        assertEquals("ACTIVE", binding.status());
        verify(identityProviderMapper).selectOne(any());
    }

    @Test
    void disabledProvider_returnsBindingForCallerValidation() {
        IdentityProvider provider = new IdentityProvider();
        provider.setCode("business");
        provider.setTenantId(11L);
        provider.setEnabled(false);
        provider.setStatus("ACTIVE");
        given(identityProviderMapper.selectOne(any())).willReturn(provider);

        SsoProviderTenantBinding binding = service.resolveProviderTenant("business");

        assertEquals(Boolean.FALSE, binding.enabled());
        assertEquals(11L, binding.tenantId());
        assertNull(binding.defaultOrgId());
    }
}
