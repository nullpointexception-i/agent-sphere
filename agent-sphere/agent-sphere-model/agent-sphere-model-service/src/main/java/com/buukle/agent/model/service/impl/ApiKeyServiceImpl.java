package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.security.CryptoService;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.domain.AgentModelProvider;
import com.buukle.agent.model.dtvo.dto.CreateApiKeyDTO;
import com.buukle.agent.model.dtvo.vo.ApiKeyVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.repository.ModelProviderMapper;
import com.buukle.agent.model.service.ApiKeyService;
import com.buukle.agent.common.constant.OwnerScope;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.model.service.converter.ApiKeyConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ApiKeyServiceImpl extends ServiceImpl<ApiKeyMapper, AgentApiKey> implements ApiKeyService {
    private final ApiKeyConverter apiKeyConverter;
    private final CryptoService cryptoService;
    private final ModelProviderMapper modelProviderMapper;

    @Override
    public ApiKeyVO createApiKey(CreateApiKeyDTO dto) {
        AgentModelProvider provider = findProviderForKey(dto.getProviderId());
        if (provider == null) {
            throw new BizException(ModelErrorCode.PROVIDER_NOT_FOUND);
        }
        String ownerScope = ResourceScope.normalize(provider.getOwnerScope());
        assertCanManageSharedProvider(provider);
        AgentApiKey apiKey = apiKeyConverter.toDO(dto);
        apiKey.setOwnerScope(ownerScope);
        apiKey.setTenantId(provider.getTenantId());
        save(apiKey);
        return apiKeyConverter.toVO(apiKey);
    }

    private AgentModelProvider findProviderForKey(Long providerId) {
        if (providerId == null) {
            return null;
        }
        AgentModelProvider provider = modelProviderMapper.selectById(providerId);
        if (provider != null) {
            return provider;
        }
        TenantScope scope = TenantScopeHolder.get();
        TenantScope widened = ResourceScopeContext.widenForSharedRead(scope);
        if (widened == null) {
            return null;
        }
        TenantScopeHolder.start(widened);
        try {
            AgentModelProvider candidate = modelProviderMapper.selectById(providerId);
            return candidate != null && OwnerScope.isTenant(candidate.getOwnerScope())
                    ? candidate : null;
        } finally {
            if (scope == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(scope);
            }
        }
    }

    private void assertCanManageSharedProvider(AgentModelProvider provider) {
        String scope = ResourceScope.normalize(provider.getOwnerScope());
        if (!ResourceScope.isShared(scope)) {
            return;
        }
        if (AuthContext.isSuperAdmin()) {
            return;
        }
        if (!AuthContext.hasPermission(PermissionCodes.MODEL_PROVIDER_TENANT)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Cannot operate on a shared provider key");
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.tenantKind() == null) {
            return;
        }
        String kind = ResourceScopeContext.currentTenantKind();
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            if (!com.buukle.agent.common.constant.TenantKind.ENTERPRISE.equals(kind)
                    || !java.util.Objects.equals(current.enterpriseId(), provider.getTenantId())) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                        "Enterprise keys can only be maintained in their enterprise context");
            }
            return;
        }
        if (ResourceScope.ORGANIZATION.equals(scope)) {
            if (!com.buukle.agent.common.constant.TenantKind.ORGANIZATION.equals(kind)
                    || !java.util.Objects.equals(current.currentTenantId(), provider.getTenantId())) {
                throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                        "Organization keys can only be maintained in their organization context");
            }
            return;
        }
        if (ResourceScope.PLATFORM.equals(scope)
                && !com.buukle.agent.common.constant.TenantKind.PLATFORM.equals(kind)) {
            throw new BizException(com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Platform keys can only be maintained in the platform context");
        }
    }

    @Override
    public ApiKeyVO getApiKey(Long id) {
        AgentApiKey apiKey = getById(id);
        if (apiKey == null) throw new BizException(ModelErrorCode.API_KEY_NOT_FOUND);
        return apiKeyConverter.toVO(apiKey);
    }

    @Override
    public List<ApiKeyVO> listApiKeysByProvider(Long providerId, String keyword) {
        AgentModelProvider provider = findProviderForKey(providerId);
        boolean sharedProvider = provider != null && OwnerScope.isTenant(provider.getOwnerScope());
        TenantScope previous = TenantScopeHolder.get();
        TenantScope current = TenantScopeHolder.currentOrFallback();
        boolean widened = sharedProvider;
        try {
            if (widened) {
                TenantScope scoped = ResourceScopeContext.widenForSharedRead(current);
                if (scoped != null) {
                    TenantScopeHolder.start(scoped);
                }
            }
            List<AgentApiKey> apiKeys = lambdaQuery()
                    .eq(AgentApiKey::getProviderId, providerId)
                    .like(keyword != null && !keyword.isBlank(), AgentApiKey::getAlias, keyword)
                    .orderByDesc(AgentApiKey::getCreatedAt)
                    .list();
            return apiKeys.stream().map(apiKeyConverter::toVO).toList();
        } finally {
            if (widened) {
                if (previous == null) {
                    TenantScopeHolder.clear();
                } else {
                    TenantScopeHolder.start(previous);
                }
            }
        }
    }

    @Override
    public ApiKeyVO updateApiKey(Long id, CreateApiKeyDTO dto) {
        AgentApiKey existing = getById(id);
        if (existing == null) throw new BizException(ModelErrorCode.API_KEY_NOT_FOUND);
        AgentApiKey updated = apiKeyConverter.toDO(dto);
        // Preserve original key if the incoming value is already masked
        if (dto.getKeyValue() != null && dto.getKeyValue().contains("...")) {
            updated.setKeyValue(existing.getKeyValue());
        }
        updated.setId(id);
        updateById(updated);
        return apiKeyConverter.toVO(updated);
    }

    @Override
    public void deleteApiKey(Long id) {
        removeById(id);
    }

    @Override
    public String getApiKeyValue(Long id) {
        TenantScope previous = TenantScopeHolder.get();
        TenantScope current = TenantScopeHolder.currentOrFallback();
        boolean widen = current != null && current.selfOnly();
        try {
            // Tenant-owned providers are shared by every tenant user; the key may
            // have been created by another administrator. Keep the tenant filter,
            // but drop the created_by self-only restriction for key resolution.
            if (widen) {
                TenantScope widened = ResourceScopeContext.widenForSharedRead(current);
                TenantScopeHolder.start(widened == null ? current : widened);
            }
            AgentApiKey entity = getById(id);
            if (entity == null) return null;
            try {
                return cryptoService.decrypt(entity.getKeyValue());
            } catch (Exception e) {
                // Not encrypted or not decryptable — return as-is for backward compatibility
                return entity.getKeyValue();
            }
        } finally {
            if (widen) {
                if (previous == null) {
                    TenantScopeHolder.clear();
                } else {
                    TenantScopeHolder.start(previous);
                }
            }
        }
    }
}
