package com.buukle.agent.model.service.impl;

import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.metrics.AgentMetrics;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.service.converter.ModelProviderConverter;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ModelProviderScopeOwnershipTest {

    @Mock
    private ModelProviderMapper providerMapper;
    @Mock
    private ApiKeyMapper apiKeyMapper;

    private ModelProviderServiceImpl service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        ObjectProvider<MeterRegistry> registryProvider = mock(ObjectProvider.class);
        lenient().when(registryProvider.getIfAvailable()).thenReturn(null);
        service = new ModelProviderServiceImpl(
                mock(ModelProviderConverter.class),
                apiKeyMapper,
                new AgentRuntimeProperties(),
                new AgentMetrics(registryProvider),
                128);
        ReflectionTestUtils.setField(service, "baseMapper", providerMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void organizationAdminCannotDeleteInheritedEnterpriseProvider() {
        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(5L);
        provider.setName("Enterprise Provider");
        provider.setOwnerScope("ENTERPRISE");
        provider.setTenantId(2L);
        provider.setCreatedBy("enterprise-admin");
        given(providerMapper.selectById(5L)).willReturn(provider);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        TenantScopeHolder.start(new TenantScope(
                1L, "org-admin", 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));

        assertThrows(BizException.class, () -> service.deleteProvider(5L));
        verify(providerMapper, never()).deleteById(any(java.io.Serializable.class));
    }
}
