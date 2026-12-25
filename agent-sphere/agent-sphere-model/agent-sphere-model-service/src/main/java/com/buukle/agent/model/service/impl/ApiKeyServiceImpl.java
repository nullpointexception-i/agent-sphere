package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ResourceAccessPolicy;
import com.buukle.agent.common.security.CryptoService;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.dtvo.dto.CreateApiKeyDTO;
import com.buukle.agent.model.dtvo.vo.ApiKeyVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.service.ApiKeyService;
import com.buukle.agent.model.service.converter.ApiKeyConverter;
import com.buukle.agent.model.service.support.ModelResourceScopeSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class ApiKeyServiceImpl extends ServiceImpl<ApiKeyMapper, AgentApiKey> implements ApiKeyService {
    private final ApiKeyConverter apiKeyConverter;
    private final CryptoService cryptoService;
    private final ModelProviderMapper modelProviderMapper;

    @Override
    public ApiKeyVO createApiKey(CreateApiKeyDTO dto) {
        AgentModelProvider provider = requireManageableProvider(dto.getProviderId());
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        AgentApiKey apiKey = apiKeyConverter.toDO(dto);
        apiKey.setProviderId(provider.getId());
        apiKey.setOwnerScope(scope);
        apiKey.setTenantId(provider.getTenantId());
        String actor = ModelResourceScopeSupport.currentActorUsername();
        if (ResourceScope.USER.equals(scope)) {
            apiKey.setCreatedBy(provider.getCreatedBy());
        } else if (actor != null) {
            apiKey.setCreatedBy(actor);
        }
        save(apiKey);
        return apiKeyConverter.toVO(apiKey);
    }

    @Override
    public ApiKeyVO getApiKey(Long id) {
        AgentApiKey apiKey = requireApiKey(id);
        AgentModelProvider provider = requireManageableProvider(apiKey.getProviderId());
        assertKeyBelongsToProvider(apiKey, provider);
        return apiKeyConverter.toVO(apiKey);
    }

    @Override
    public List<ApiKeyVO> listApiKeysByProvider(Long providerId, String keyword) {
        AgentModelProvider provider = requireManageableProvider(providerId);
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        var query = Wrappers.<AgentApiKey>lambdaQuery()
                .eq(AgentApiKey::getProviderId, providerId)
                .eq(AgentApiKey::getOwnerScope, scope)
                .eq(AgentApiKey::getTenantId, provider.getTenantId());
        if (ResourceScope.USER.equals(scope)) {
            query.eq(AgentApiKey::getCreatedBy, provider.getCreatedBy());
        }
        List<AgentApiKey> apiKeys = baseMapper.selectList(
                query.like(keyword != null && !keyword.isBlank(), AgentApiKey::getAlias, keyword)
                        .orderByDesc(AgentApiKey::getCreatedAt));
        return apiKeys.stream()
                .filter(apiKey -> keyMatchesProvider(apiKey, provider))
                .map(apiKeyConverter::toVO)
                .toList();
    }

    @Override
    public ApiKeyVO updateApiKey(Long id, CreateApiKeyDTO dto) {
        AgentApiKey existing = requireApiKey(id);
        AgentModelProvider provider = requireManageableProvider(existing.getProviderId());
        assertKeyBelongsToProvider(existing, provider);
        if (dto.getProviderId() != null && !Objects.equals(dto.getProviderId(), existing.getProviderId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "An API key cannot be moved to another provider");
        }
        AgentApiKey updated = apiKeyConverter.toDO(dto);
        // Preserve original key if the incoming value is already masked
        if (dto.getKeyValue() != null && dto.getKeyValue().contains("...")) {
            updated.setKeyValue(existing.getKeyValue());
        }
        updated.setId(id);
        updated.setProviderId(existing.getProviderId());
        updated.setOwnerScope(existing.getOwnerScope());
        updated.setTenantId(existing.getTenantId());
        updateById(updated);
        return apiKeyConverter.toVO(updated);
    }

    @Override
    public void deleteApiKey(Long id) {
        AgentApiKey existing = requireApiKey(id);
        AgentModelProvider provider = requireManageableProvider(existing.getProviderId());
        assertKeyBelongsToProvider(existing, provider);
        removeById(id);
    }

    @Override
    public String getApiKeyValue(Long id) {
        AgentApiKey entity = ModelResourceScopeSupport.withSharedRead(() -> getById(id));
        if (entity == null) {
            return null;
        }
        assertKeyValueReadable(entity);
        try {
            return cryptoService.decrypt(entity.getKeyValue());
        } catch (Exception e) {
            // Not encrypted or not decryptable: keep the historical fallback.
            return entity.getKeyValue();
        }
    }

    @Override
    public String getApiKeyValueForRuntime(Long id, String resourceOwner, Long tenantId) {
        AgentApiKey entity = id == null ? null
                : ModelResourceScopeSupport.withSharedRead(() -> getById(id));
        if (entity == null) {
            return null;
        }
        if (tenantId != null && !Objects.equals(entity.getTenantId(), tenantId)) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(entity.getOwnerScope());
        if (ResourceScope.USER.equals(scope)
                && (resourceOwner == null || !Objects.equals(entity.getCreatedBy(), resourceOwner))) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        try {
            return cryptoService.decrypt(entity.getKeyValue());
        } catch (Exception e) {
            return entity.getKeyValue();
        }
    }

    private AgentApiKey requireApiKey(Long id) {
        AgentApiKey apiKey = ModelResourceScopeSupport.withSharedRead(() -> getById(id));
        if (apiKey == null) {
            throw new BizException(ModelErrorCode.API_KEY_NOT_FOUND);
        }
        return apiKey;
    }

    private AgentModelProvider requireManageableProvider(Long providerId) {
        if (providerId == null) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        AgentModelProvider provider = ModelResourceScopeSupport.withSharedRead(
                () -> modelProviderMapper.selectById(providerId));
        if (provider == null) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(provider.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    scope, provider.getCreatedBy(), provider.getTenantId());
        } else {
            ModelResourceScopeSupport.assertEnterpriseManage(
                    scope, provider.getTenantId(), PermissionCodes.MODEL_PROVIDER_TENANT);
        }
        return provider;
    }

    private static void assertKeyBelongsToProvider(AgentApiKey apiKey, AgentModelProvider provider) {
        if (!keyMatchesProvider(apiKey, provider)) {
            throw new BizException(ModelErrorCode.API_KEY_PROVIDER_MISMATCH);
        }
    }

    private static boolean keyMatchesProvider(AgentApiKey apiKey, AgentModelProvider provider) {
        if (apiKey == null || provider == null) {
            return false;
        }
        String keyScope;
        try {
            keyScope = ModelResourceScopeSupport.requireSupportedOwnerScope(apiKey.getOwnerScope());
        } catch (BizException ignored) {
            return false;
        }
        String providerScope;
        try {
            providerScope = ModelResourceScopeSupport.requireSupportedOwnerScope(
                    provider.getOwnerScope());
        } catch (BizException ignored) {
            return false;
        }
        return keyScope.equals(providerScope)
                && Objects.equals(apiKey.getTenantId(), provider.getTenantId())
                && Objects.equals(apiKey.getProviderId(), provider.getId())
                && (!ResourceScope.USER.equals(keyScope)
                || Objects.equals(apiKey.getCreatedBy(), provider.getCreatedBy()));
    }

    private static void assertKeyValueReadable(AgentApiKey apiKey) {
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null) {
            ModelResourceScopeSupport.requireSupportedOwnerScope(apiKey.getOwnerScope());
            return;
        }
        String scope = ModelResourceScopeSupport.requireSupportedOwnerScope(apiKey.getOwnerScope());
        if (ResourceScope.USER.equals(scope)) {
            ResourceAccessPolicy.assertPersonalOwnership(
                    scope, apiKey.getCreatedBy(), apiKey.getTenantId());
        } else {
            ModelResourceScopeSupport.assertEnterpriseRead(scope, apiKey.getTenantId());
        }
    }
}
