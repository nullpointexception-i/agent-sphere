package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.sso.domain.IdentityProvider;
import com.buukle.agent.sso.dtvo.enums.SsoProviderEnum;
import com.buukle.agent.sso.repository.IdentityProviderMapper;
import com.buukle.agent.sso.repository.SsoIdentityMapper;
import com.buukle.agent.sso.service.SsoOidcClient;
import com.buukle.agent.sso.service.SsoProvisioningService;
import com.buukle.agent.sso.service.SsoServiceImpl;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SsoCallbackProvisioningTest {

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
    @Mock
    RBucket<Object> bucket;

    AgentRuntimeProperties properties = new AgentRuntimeProperties();
    SsoServiceImpl ssoService;

    @BeforeEach
    void setUp() {
        ssoService = new SsoServiceImpl(identityProviderMapper, ssoIdentityMapper, ssoOidcClient,
                provisioningService, userSpi, redissonClient, properties, systemConfigSpi);
        when(redissonClient.getBucket(anyString())).thenReturn(bucket);
        when(bucket.get()).thenReturn("business|https://app.example/cb|verifier|nonce");
        when(systemConfigSpi.get(anyString(), anyString())).thenAnswer(inv -> inv.getArgument(1));
    }

    private IdentityProvider provider() {
        IdentityProvider p = new IdentityProvider();
        p.setCode("business");
        p.setName("Business SSO");
        p.setTenantId(11L);
        p.setEnabled(true);
        p.setStatus(SsoProviderEnum.STATUS_ACTIVE);
        return p;
    }

    @Test
    void callback_shouldProvisionIdentityOnlyAndRedirectWithOtcOnFirstLogin() {
        when(identityProviderMapper.selectOne(any(Wrapper.class))).thenReturn(provider());
        when(ssoOidcClient.exchangeAndVerify(any(), anyString(), anyString(), anyString(), anyString()))
                .thenReturn(new SsoOidcClient.IdTokenClaims("7", "e@x.com", "name", "pref"));
        when(provisioningService.provisionOrGet(anyString(), anyString(), anyString(), anyString(),
                anyString(), eq(11L), any()))
                .thenReturn(SsoProvisioningService.ProvisionResult.of(7L, "business_7", true));

        String redirect = ssoService.callback("code", "state", "iss", null);

        assertNotNull(redirect);
        assertTrue(redirect.contains("otc="));
        ArgumentCaptor<String> subject = ArgumentCaptor.forClass(String.class);
        verify(provisioningService).provisionOrGet(
                eq("business"), subject.capture(), eq("e@x.com"), eq("name"), eq("pref"),
                eq(11L), any());
        assertEquals("7", subject.getValue());
        verify(userSpi, org.mockito.Mockito.never()).getByUserId(any());
    }

    @Test
    void callback_shouldRedirectWithoutCreatingResourcesWhenProvisioningRedirects() {
        when(identityProviderMapper.selectOne(any(Wrapper.class))).thenReturn(provider());
        when(ssoOidcClient.exchangeAndVerify(any(), anyString(), anyString(), anyString(), anyString()))
                .thenReturn(new SsoOidcClient.IdTokenClaims("7", "e@x.com", "name", "pref"));
        when(provisioningService.provisionOrGet(anyString(), anyString(), anyString(), anyString(),
                anyString(), eq(11L), any()))
                .thenReturn(SsoProvisioningService.ProvisionResult.of(7L, "business_7", true));

        String redirect = ssoService.callback("code", "state", "iss", null);

        assertNotNull(redirect);
        assertTrue(redirect.contains("otc="));
        verify(provisioningService).provisionOrGet(
                eq("business"), eq("7"), eq("e@x.com"), eq("name"), eq("pref"), eq(11L), any());
    }
}
