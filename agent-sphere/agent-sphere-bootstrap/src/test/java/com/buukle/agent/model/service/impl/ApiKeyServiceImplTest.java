package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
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
import com.buukle.agent.common.security.CryptoService;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.dto.CreateApiKeyDTO;
import com.buukle.agent.model.dtvo.vo.ApiKeyVO;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.service.converter.ApiKeyConverter;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ApiKeyServiceImplTest {

    @Mock
    private ApiKeyMapper apiKeyMapper;
    @Mock
    private ModelProviderMapper providerMapper;
    @Mock
    private CryptoService cryptoService;

    private ApiKeyServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[]{
                AgentApiKey.class, AgentModelProvider.class, AgentModelRoute.class}) {
            TableInfoHelper.initTableInfo(new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @BeforeEach
    void setUp() {
        lenient().when(cryptoService.encrypt(anyString()))
                .thenAnswer(invocation -> "enc:" + invocation.getArgument(0));
        lenient().when(cryptoService.decrypt(anyString()))
                .thenAnswer(invocation -> {
                    String value = invocation.getArgument(0);
                    return value != null && value.startsWith("enc:")
                            ? value.substring(4) : value;
                });
        service = new ApiKeyServiceImpl(new ApiKeyConverter(cryptoService), cryptoService,
                providerMapper);
        ReflectionTestUtils.setField(service, "baseMapper", apiKeyMapper);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
        TenantContext.clear();
        TenantUtil.stop();
    }

    @Test
    void personalKey_ownerCanCreateListAndReadPlaintext() {
        startScope(1L, "alice", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, true);
        AuthContext.setUsername("alice");
        AgentModelProvider provider = provider(5L, ResourceScope.USER, 2L, "alice");
        when(providerMapper.selectById(5L)).thenReturn(provider);
        when(apiKeyMapper.insert(any(AgentApiKey.class))).thenAnswer(invocation -> {
            AgentApiKey inserted = invocation.getArgument(0);
            inserted.setId(100L);
            return 1;
        });
        CreateApiKeyDTO dto = new CreateApiKeyDTO();
        dto.setProviderId(5L);
        dto.setAlias("main");
        dto.setKeyValue("secret");

        ApiKeyVO created = service.createApiKey(dto);

        assertEquals(100L, created.getId());
        assertEquals(ResourceScope.USER, created.getOwnerScope());
        ArgumentCaptor<AgentApiKey> inserted = ArgumentCaptor.forClass(AgentApiKey.class);
        verify(apiKeyMapper).insert(inserted.capture());
        assertEquals(ResourceScope.USER, inserted.getValue().getOwnerScope());
        assertEquals(2L, inserted.getValue().getTenantId());
        assertEquals("alice", inserted.getValue().getCreatedBy());
        assertEquals("enc:secret", inserted.getValue().getKeyValue());

        AgentApiKey key = key(100L, 5L, ResourceScope.USER, 2L, "alice");
        key.setAlias("main");
        key.setKeyValue("enc:secret");
        when(apiKeyMapper.selectList(any())).thenReturn(List.of(key));

        List<ApiKeyVO> listed = service.listApiKeysByProvider(5L, "main");

        assertEquals(1, listed.size());
        ArgumentCaptor<Wrapper<AgentApiKey>> captor = selectListCaptor();
        verify(apiKeyMapper).selectList(captor.capture());
        assertWrapperContains(captor.getValue(), "provider_id", "owner_scope", "tenant_id",
                "created_by");
        Map<String, Object> params = params(captor.getValue());
        assertTrue(params.containsValue(ResourceScope.USER));
        assertTrue(params.containsValue(2L));
        assertTrue(params.containsValue("alice"));
        when(apiKeyMapper.selectById(100L)).thenReturn(key);
        assertEquals("secret", service.getApiKeyValue(100L));
    }

    @Test
    void personalKey_adminCannotListOrRead() {
        startScope(1L, "admin", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, false);
        AuthContext.setUsername("admin");
        AgentModelProvider provider = provider(5L, ResourceScope.USER, 2L, "bob");
        when(providerMapper.selectById(5L)).thenReturn(provider);
        when(apiKeyMapper.selectById(100L)).thenReturn(
                key(100L, 5L, ResourceScope.USER, 2L, "bob"));

        BizException listError = assertThrows(BizException.class,
                () -> service.listApiKeysByProvider(5L, null));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), listError.getErrorCode());
        verify(apiKeyMapper, never()).selectList(any());

        BizException getError = assertThrows(BizException.class,
                () -> service.getApiKey(100L));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), getError.getErrorCode());
        BizException valueError = assertThrows(BizException.class,
                () -> service.getApiKeyValue(100L));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), valueError.getErrorCode());
    }

    @Test
    void enterpriseKey_ordinaryUserCannotListOrRead() {
        startScope(1L, "user", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, true);
        AuthContext.setUsername("user");
        AgentModelProvider provider = provider(6L, ResourceScope.ENTERPRISE, 2L,
                "enterprise-admin");
        when(providerMapper.selectById(6L)).thenReturn(provider);
        when(apiKeyMapper.selectById(200L)).thenReturn(
                key(200L, 6L, ResourceScope.ENTERPRISE, 2L, "enterprise-admin"));

        assertThrows(BizException.class, () -> service.listApiKeysByProvider(6L, null));
        assertThrows(BizException.class, () -> service.getApiKey(200L));
        verify(apiKeyMapper, never()).selectList(any());
    }

    @Test
    void enterpriseKey_organizationAdminCannotManageInheritedKeys() {
        startScope(1L, "org-admin", 10L, TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2, false);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelProvider provider = provider(6L, ResourceScope.ENTERPRISE, 2L,
                "enterprise-admin");
        when(providerMapper.selectById(6L)).thenReturn(provider);

        BizException ex = assertThrows(BizException.class,
                () -> service.listApiKeysByProvider(6L, null));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(apiKeyMapper, never()).selectList(any());
    }

    @Test
    void enterpriseKey_enterpriseAdminCanCreateListUpdateDelete() {
        startScope(1L, "ent-admin", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, false);
        AuthContext.setUsername("ent-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.MODEL_PROVIDER_TENANT));
        AgentModelProvider provider = provider(6L, ResourceScope.ENTERPRISE, 2L,
                "enterprise-admin");
        when(providerMapper.selectById(6L)).thenReturn(provider);
        when(apiKeyMapper.insert(any(AgentApiKey.class))).thenAnswer(invocation -> {
            AgentApiKey inserted = invocation.getArgument(0);
            inserted.setId(200L);
            return 1;
        });
        CreateApiKeyDTO create = new CreateApiKeyDTO();
        create.setProviderId(6L);
        create.setAlias("shared");
        create.setKeyValue("raw-key");

        ApiKeyVO created = service.createApiKey(create);

        assertEquals(200L, created.getId());
        assertEquals(ResourceScope.ENTERPRISE, created.getOwnerScope());
        ArgumentCaptor<AgentApiKey> inserted = ArgumentCaptor.forClass(AgentApiKey.class);
        verify(apiKeyMapper).insert(inserted.capture());
        assertEquals(ResourceScope.ENTERPRISE, inserted.getValue().getOwnerScope());
        assertEquals(2L, inserted.getValue().getTenantId());
        assertEquals("ent-admin", inserted.getValue().getCreatedBy());

        AgentApiKey existing = key(200L, 6L, ResourceScope.ENTERPRISE, 2L, "enterprise-admin");
        existing.setAlias("shared");
        existing.setKeyValue("enc:raw-key");
        when(apiKeyMapper.selectList(any())).thenReturn(List.of(existing));
        assertEquals(1, service.listApiKeysByProvider(6L, null).size());

        when(apiKeyMapper.selectById(200L)).thenReturn(existing);
        CreateApiKeyDTO update = new CreateApiKeyDTO();
        update.setProviderId(6L);
        update.setAlias("renamed");
        update.setKeyValue("abcd...wxyz");
        ApiKeyVO updated = service.updateApiKey(200L, update);
        assertEquals("renamed", updated.getAlias());
        ArgumentCaptor<AgentApiKey> updatedEntity = ArgumentCaptor.forClass(AgentApiKey.class);
        verify(apiKeyMapper).updateById(updatedEntity.capture());
        assertEquals("enc:raw-key", updatedEntity.getValue().getKeyValue());
        assertEquals(ResourceScope.ENTERPRISE, updatedEntity.getValue().getOwnerScope());

        service.deleteApiKey(200L);
        verify(apiKeyMapper).deleteById(200L);
    }

    @Test
    void runtimeKey_allowsMatchingOwnerInSameTenantOnly() {
        startScope(1L, "celine", 2L, TenantKind.ENTERPRISE, 2L, "/1/2/", 1, true);
        AuthContext.setUsername("celine");
        when(apiKeyMapper.selectById(300L)).thenReturn(
                key(300L, 7L, ResourceScope.USER, 2L, "elvin"));

        assertEquals("secret", service.getApiKeyValueForRuntime(300L, "elvin", 2L));
        assertThrows(BizException.class,
                () -> service.getApiKeyValueForRuntime(300L, "celine", 2L));
        assertThrows(BizException.class,
                () -> service.getApiKeyValueForRuntime(300L, "elvin", 3L));
    }

    @Test
    void enterpriseKey_crossEnterprisePlaintextReadIsRejected() {
        startScope(1L, "other-admin", 3L, TenantKind.ENTERPRISE, 3L, "/1/3/", 1, false);
        AuthContext.setUsername("other-admin");
        when(apiKeyMapper.selectById(201L)).thenReturn(
                key(201L, 7L, ResourceScope.ENTERPRISE, 2L, "enterprise-admin"));

        BizException ex = assertThrows(BizException.class,
                () -> service.getApiKeyValue(201L));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    private static void startScope(Long userId, String username, Long currentTenantId,
                                   String tenantKind, Long rootEnterpriseId, String path,
                                   int depth, boolean selfOnly) {
        TenantScopeHolder.start(new TenantScope(
                userId, username, currentTenantId, Set.of(currentTenantId), selfOnly,
                Set.of(currentTenantId), true, tenantKind, rootEnterpriseId, path, depth));
    }

    private static AgentModelProvider provider(Long id, String scope, Long tenantId,
                                               String createdBy) {
        AgentModelProvider provider = new AgentModelProvider();
        provider.setId(id);
        provider.setName("Provider " + id);
        provider.setStatus("ACTIVE");
        provider.setOwnerScope(scope);
        provider.setTenantId(tenantId);
        provider.setCreatedBy(createdBy);
        return provider;
    }

    private static AgentApiKey key(Long id, Long providerId, String scope, Long tenantId,
                                   String createdBy) {
        AgentApiKey key = new AgentApiKey();
        key.setId(id);
        key.setProviderId(providerId);
        key.setOwnerScope(scope);
        key.setTenantId(tenantId);
        key.setCreatedBy(createdBy);
        key.setStatus("ACTIVE");
        key.setKeyValue("enc:secret");
        return key;
    }

    @SuppressWarnings("unchecked")
    private static ArgumentCaptor<Wrapper<AgentApiKey>> selectListCaptor() {
        return ArgumentCaptor.forClass(Wrapper.class);
    }

    @SuppressWarnings("rawtypes")
    private static Map<String, Object> params(Wrapper<AgentApiKey> wrapper) {
        AbstractWrapper raw = (AbstractWrapper) wrapper;
        raw.getSqlSegment();
        return raw.getParamNameValuePairs();
    }

    @SuppressWarnings("rawtypes")
    private static void assertWrapperContains(Wrapper<AgentApiKey> wrapper,
                                              String... columns) {
        String sql = ((AbstractWrapper) wrapper).getSqlSegment();
        for (String column : columns) {
            assertTrue(sql.contains(column), "Expected SQL to contain " + column + ": " + sql);
        }
    }
}
