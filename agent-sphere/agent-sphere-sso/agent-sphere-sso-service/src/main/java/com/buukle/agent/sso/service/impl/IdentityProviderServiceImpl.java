package com.buukle.agent.sso.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi;
import com.buukle.agent.admin.spi.TenantProvisioningSpi.TenantInfo;
import com.buukle.agent.common.config.SystemConfigKeys;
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
import com.buukle.agent.sso.dtvo.vo.ResourceTemplateVO;
import com.buukle.agent.sso.exception.SsoErrorCode;
import com.buukle.agent.sso.repository.IdentityProviderMapper;
import com.buukle.agent.sso.service.IdentityProviderService;
import com.buukle.agent.sso.service.SsoOidcClient;
import com.buukle.agent.sso.service.converter.IdentityProviderConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class IdentityProviderServiceImpl extends ServiceImpl<IdentityProviderMapper, IdentityProvider>
        implements IdentityProviderService {

    private final IdentityProviderConverter identityProviderConverter;
    private final SsoOidcClient ssoOidcClient;
    private final SystemConfigSpi systemConfigSpi;
    private final TenantProvisioningSpi tenantProvisioningSpi;
    private final RoleSpi roleSpi;

    @Override
    @Transactional
    public IdentityProviderVO createProvider(CreateIdentityProviderDTO dto) {
        long count = baseMapper.selectCount(Wrappers.lambdaQuery(IdentityProvider.class)
                .eq(IdentityProvider::getCode, dto.getCode()));
        if (count > 0) {
            throw new BizException(SsoErrorCode.PROVIDER_CODE_EXISTS);
        }
        Long enterpriseId = resolveEnterpriseForCreate(dto.getTenantId());
        Long defaultOrgId = validateDefaultOrg(dto.getDefaultOrgId(), enterpriseId);
        Long defaultRoleId = resolveDefaultRole(dto.getDefaultRoleId(), enterpriseId, defaultOrgId);

        IdentityProvider provider = identityProviderConverter.toDO(dto);
        provider.setScopeKind(TenantKind.ENTERPRISE);
        provider.setTenantId(enterpriseId);
        provider.setDefaultOrgId(defaultOrgId);
        provider.setDefaultRoleId(defaultRoleId);
        save(provider);
        return toVO(provider);
    }

    @Override
    public IdentityProviderVO getProvider(Long id) {
        return toVO(requireAccessibleProvider(id));
    }

    @Override
    public ResourceTemplateVO getDefaultResourceTemplate() {
        String template = systemConfigSpi.get(SystemConfigKeys.USER_RESOURCE_TEMPLATE, "");
        return new ResourceTemplateVO(template);
    }

    @Override
    public List<IdentityProviderVO> listProviders(String keyword) {
        List<IdentityProvider> providers = baseMapper.selectList(scopedQuery(keyword));
        return providers.stream().map(this::toVO).toList();
    }

    @Override
    public IPage<IdentityProviderVO> pageProviders(int page, int size, String keyword) {
        Page<IdentityProvider> source = baseMapper.selectPage(
                new Page<>(Math.max(1, page), Math.max(1, size)), scopedQuery(keyword));
        Page<IdentityProviderVO> result = new Page<>(
                source.getCurrent(), source.getSize(), source.getTotal());
        result.setRecords(source.getRecords().stream().map(this::toVO).toList());
        return result;
    }

    private LambdaQueryWrapper<IdentityProvider> scopedQuery(String keyword) {
        LambdaQueryWrapper<IdentityProvider> query = Wrappers.lambdaQuery(IdentityProvider.class)
                .and(keyword != null && !keyword.isBlank(),
                        w -> w.like(IdentityProvider::getName, keyword)
                                .or()
                                .like(IdentityProvider::getCode, keyword))
                .orderByDesc(IdentityProvider::getCreatedAt)
                .orderByDesc(IdentityProvider::getId);
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (!isPlatformCaller(scope)) {
            Long enterpriseId = scope == null ? null : scope.enterpriseId();
            if (enterpriseId == null) {
                query.eq(IdentityProvider::getId, -1L);
            } else {
                query.eq(IdentityProvider::getTenantId, enterpriseId)
                        .eq(IdentityProvider::getScopeKind, TenantKind.ENTERPRISE);
            }
        }
        return query;
    }

    @Override
    public IdentityProviderVO updateProvider(Long id, UpdateIdentityProviderDTO dto) {
        IdentityProvider existing = requireAccessibleProvider(id);
        Long nextDefaultOrg = nextDefaultOrg(existing, dto.getDefaultOrgId());
        Long nextDefaultRole = nextDefaultRole(existing, dto.getDefaultRoleId(), nextDefaultOrg);
        identityProviderConverter.applyUpdate(existing, dto);
        existing.setDefaultOrgId(nextDefaultOrg);
        existing.setDefaultRoleId(nextDefaultRole);
        if (existing.getScopeKind() == null) {
            existing.setScopeKind(existing.getTenantId() == null
                    ? TenantKind.PLATFORM : TenantKind.ENTERPRISE);
        }
        updateById(existing);
        return toVO(existing);
    }

    @Override
    public void deleteProvider(Long id) {
        requireAccessibleProvider(id);
        removeById(id);
    }

    @Override
    public void setEnabled(Long id, Boolean enabled) {
        requireAccessibleProvider(id);
        baseMapper.update(null, Wrappers.lambdaUpdate(IdentityProvider.class)
                .eq(IdentityProvider::getId, id)
                .set(IdentityProvider::getEnabled, enabled));
    }

    @Override
    public void testConnection(Long id) {
        ssoOidcClient.testConnection(requireAccessibleProvider(id));
    }

    private Long nextDefaultOrg(IdentityProvider existing, Long requestedOrgId) {
        if (existing.getTenantId() == null) {
            return validatePlatformDefaultOrg(requestedOrgId);
        }
        if (requestedOrgId == null) {
            return existing.getDefaultOrgId();
        }
        return validateDefaultOrg(requestedOrgId, existing.getTenantId());
    }

    private Long nextDefaultRole(IdentityProvider existing, Long requestedRoleId,
                                 Long nextDefaultOrg) {
        if (existing.getTenantId() == null) {
            if (requestedRoleId == null) {
                return existing.getDefaultRoleId();
            }
            return resolveDefaultRole(requestedRoleId, null, null);
        }
        boolean orgChanged = !Objects.equals(nextDefaultOrg, existing.getDefaultOrgId());
        if (requestedRoleId == null && !orgChanged) {
            return existing.getDefaultRoleId();
        }
        return resolveDefaultRole(requestedRoleId, existing.getTenantId(), nextDefaultOrg);
    }

    private Long resolveEnterpriseForCreate(Long requestedTenantId) {
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (isPlatformCaller(scope)) {
            if (requestedTenantId == null) {
                throw new BizException(SsoErrorCode.TENANT_SCOPE_INVALID);
            }
            TenantInfo tenant = tenantProvisioningSpi.findTenant(requestedTenantId);
            if (tenant == null || !tenant.active()
                    || !TenantKind.isEnterprise(tenant.tenantKind())) {
                throw new BizException(SsoErrorCode.TENANT_SCOPE_INVALID);
            }
            return tenant.id();
        }
        if (scope == null || scope.enterpriseId() == null) {
            throw new BizException(SsoErrorCode.ENTERPRISE_SCOPE_REQUIRED);
        }
        if (requestedTenantId != null && !requestedTenantId.equals(scope.enterpriseId())) {
            throw new BizException(SsoErrorCode.ENTERPRISE_SCOPE_DENIED);
        }
        return scope.enterpriseId();
    }

    private Long validatePlatformDefaultOrg(Long requestedOrgId) {
        if (requestedOrgId != null) {
            throw new BizException(SsoErrorCode.DEFAULT_ORG_SCOPE_INVALID);
        }
        return null;
    }

    private Long validateDefaultOrg(Long requestedOrgId, Long enterpriseId) {
        if (requestedOrgId == null) {
            return null;
        }
        TenantInfo org = tenantProvisioningSpi.findTenant(requestedOrgId);
        if (org == null || !org.active()
                || !TenantKind.isOrganization(org.tenantKind())
                || enterpriseId == null
                || !enterpriseId.equals(org.rootEnterpriseId())) {
            throw new BizException(SsoErrorCode.DEFAULT_ORG_SCOPE_INVALID);
        }
        return requestedOrgId;
    }

    private Long resolveDefaultRole(Long requestedRoleId, Long enterpriseId, Long defaultOrgId) {
        if (enterpriseId == null) {
            if (requestedRoleId == null) {
                return null;
            }
            Long roleTenantId = roleSpi.findTenantIdByRoleId(requestedRoleId);
            if (roleTenantId != null) {
                throw new BizException(SsoErrorCode.DEFAULT_ROLE_SCOPE_INVALID);
            }
            return requestedRoleId;
        }
        Long targetTenantId = defaultOrgId != null ? defaultOrgId : enterpriseId;
        if (requestedRoleId == null) {
            Long userRoleId = roleSpi.findUserRoleId(targetTenantId);
            if (userRoleId == null) {
                throw new BizException(SsoErrorCode.DEFAULT_ROLE_SCOPE_INVALID);
            }
            return userRoleId;
        }
        Long roleTenantId = roleSpi.findTenantIdByRoleId(requestedRoleId);
        if (roleTenantId == null || !roleTenantId.equals(targetTenantId)) {
            throw new BizException(SsoErrorCode.DEFAULT_ROLE_SCOPE_INVALID);
        }
        return requestedRoleId;
    }

    private boolean isPlatformCaller(TenantScope scope) {
        return AuthContext.isSuperAdmin() || (scope != null && scope.isPlatform());
    }

    private boolean canAccess(IdentityProvider provider, TenantScope scope) {
        if (isPlatformCaller(scope)) {
            return true;
        }
        if (scope == null || scope.enterpriseId() == null || provider.getTenantId() == null) {
            return false;
        }
        return scope.enterpriseId().equals(provider.getTenantId());
    }

    private IdentityProvider requireAccessibleProvider(Long id) {
        IdentityProvider provider = getById(id);
        if (provider == null) {
            throw new BizException(SsoErrorCode.PROVIDER_NOT_FOUND);
        }
        TenantScope scope = TenantScopeHolder.currentOrFallback();
        if (!canAccess(provider, scope)) {
            throw new BizException(SsoErrorCode.ENTERPRISE_SCOPE_DENIED);
        }
        return provider;
    }

    private IdentityProviderVO toVO(IdentityProvider provider) {
        IdentityProviderVO vo = identityProviderConverter.toVO(provider);
        if (vo != null && provider.getTenantId() != null) {
            vo.setTenantName(tenantProvisioningSpi.findTenantName(provider.getTenantId()));
        }
        if (vo != null && provider.getDefaultOrgId() != null) {
            vo.setDefaultOrgName(tenantProvisioningSpi.findTenantName(provider.getDefaultOrgId()));
        }
        if (vo != null && vo.getScopeKind() == null) {
            vo.setScopeKind(provider.getTenantId() == null
                    ? TenantKind.PLATFORM : TenantKind.ENTERPRISE);
        }
        return vo;
    }
}
