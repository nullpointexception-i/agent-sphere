package com.buukle.agent.model.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.security.CryptoService;
import com.buukle.agent.model.domain.AgentApiKey;
import com.buukle.agent.model.dtvo.dto.CreateApiKeyDTO;
import com.buukle.agent.model.dtvo.vo.ApiKeyVO;
import com.buukle.agent.model.exception.ModelErrorCode;
import com.buukle.agent.model.repository.ApiKeyMapper;
import com.buukle.agent.model.service.ApiKeyService;
import com.buukle.agent.model.service.converter.ApiKeyConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ApiKeyServiceImpl extends ServiceImpl<ApiKeyMapper, AgentApiKey> implements ApiKeyService {
    private final ApiKeyConverter apiKeyConverter;
    private final CryptoService cryptoService;

    @Override
    public ApiKeyVO createApiKey(CreateApiKeyDTO dto) {
        AgentApiKey apiKey = apiKeyConverter.toDO(dto);
        save(apiKey);
        return apiKeyConverter.toVO(apiKey);
    }

    @Override
    public ApiKeyVO getApiKey(Long id) {
        AgentApiKey apiKey = getById(id);
        if (apiKey == null) throw new BizException(ModelErrorCode.API_KEY_NOT_FOUND);
        return apiKeyConverter.toVO(apiKey);
    }

    @Override
    public List<ApiKeyVO> listApiKeysByProvider(Long providerId, String keyword) {
        List<AgentApiKey> apiKeys = lambdaQuery()
                .eq(AgentApiKey::getProviderId, providerId)
                .like(keyword != null && !keyword.isBlank(), AgentApiKey::getAlias, keyword)
                .orderByDesc(AgentApiKey::getCreatedAt)
                .list();
        return apiKeys.stream().map(apiKeyConverter::toVO).toList();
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
                TenantScopeHolder.start(new TenantScope(
                        current.userId(), current.username(), current.currentTenantId(),
                        current.visibleTenantIds(), false,
                        current.manageableTenantIds(), current.subtreeVisible()));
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
