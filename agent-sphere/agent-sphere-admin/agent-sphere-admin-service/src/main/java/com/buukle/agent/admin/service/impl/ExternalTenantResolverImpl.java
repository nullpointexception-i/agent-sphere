package com.buukle.agent.admin.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.admin.constant.TenantConstants;
import com.buukle.agent.admin.domain.SysTenant;
import com.buukle.agent.admin.domain.SysUserTenant;
import com.buukle.agent.admin.repository.SysTenantMapper;
import com.buukle.agent.admin.repository.SysUserTenantMapper;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.sso.spi.SsoProviderTenantBinding;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Resolves the external tenant used by completions and tasks requests from the
 * SSO identity provider binding and tenant/membership stores.
 */
@Service
@RequiredArgsConstructor
public class ExternalTenantResolverImpl implements ExternalTenantResolver {

    private final SsoIdentitySpi ssoIdentitySpi;
    private final SysTenantMapper tenantMapper;
    private final SysUserTenantMapper userTenantMapper;

    @Override
    public ExternalTenantContext resolveForCaller(String providerCode, Long callerUserId) {
        String code = providerCode == null ? "" : providerCode.trim();
        if (!StringUtils.hasText(code)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "providerCode is required");
        }
        SsoProviderTenantBinding binding = ssoIdentitySpi.resolveProviderTenant(code);
        if (binding == null
                || !Boolean.TRUE.equals(binding.enabled())
                || !TenantConstants.STATUS_ACTIVE.equalsIgnoreCase(binding.status())
                || binding.tenantId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Identity provider is not found, disabled, or unbound to a tenant: " + code);
        }
        if (callerUserId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Caller identity is required for tenant membership validation");
        }
        Long defaultOrgId = binding.defaultOrgId();
        if (defaultOrgId != null && !defaultOrgId.equals(binding.tenantId())) {
            BizException defaultOrgError = null;
            try {
                return resolveMembership(defaultOrgId, callerUserId);
            } catch (BizException e) {
                defaultOrgError = e;
            }
            try {
                return resolveMembership(binding.tenantId(), callerUserId);
            } catch (BizException fallbackError) {
                throw defaultOrgError != null ? defaultOrgError : fallbackError;
            }
        }
        return resolveMembership(binding.tenantId(), callerUserId);
    }

    @Override
    public ExternalTenantContext resolveForMember(Long tenantId, Long userId) {
        if (tenantId == null || userId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        ExternalTenantContext member = resolveMembership(tenantId, userId);
        if (!tenantId.equals(member.enterpriseRootId())) {
            SysTenant root = tenantMapper.selectById(member.enterpriseRootId());
            if (root == null || !TenantConstants.STATUS_ACTIVE.equalsIgnoreCase(root.getStatus())
                    || !TenantKind.ENTERPRISE.equals(TenantKind.normalize(root.getTenantKind()))) {
                throw new BizException(CommonErrorCode.FORBIDDEN);
            }
        }
        return member;
    }

    private ExternalTenantContext resolveMembership(Long tenantId, Long callerUserId) {
        SysTenant tenant = tenantMapper.selectById(tenantId);
        if (tenant == null
                || !TenantConstants.STATUS_ACTIVE.equalsIgnoreCase(tenant.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not found or disabled: " + tenantId);
        }
        String tenantKind = TenantKind.normalize(tenant.getTenantKind());
        if (!TenantKind.ENTERPRISE.equals(tenantKind)
                && !TenantKind.ORGANIZATION.equals(tenantKind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not an enterprise or organization: " + tenant.getCode());
        }
        Long enterpriseRootId;
        if (TenantKind.ENTERPRISE.equals(tenantKind)) {
            enterpriseRootId = tenant.getRootEnterpriseId() != null
                    ? tenant.getRootEnterpriseId() : tenant.getId();
        } else {
            enterpriseRootId = tenant.getRootEnterpriseId();
            if (enterpriseRootId == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Organization tenant has no enterprise root: " + tenant.getCode());
            }
        }
        Long membership = userTenantMapper.selectCount(
                Wrappers.lambdaQuery(SysUserTenant.class)
                        .eq(SysUserTenant::getUserId, callerUserId)
                        .eq(SysUserTenant::getTenantId, tenant.getId())
                        .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE));
        if (membership == null || membership <= 0) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Caller is not an active member of tenant: " + tenant.getCode());
        }
        return new ExternalTenantContext(
                tenant.getId(),
                tenant.getCode(),
                tenant.getName(),
                tenantKind,
                enterpriseRootId);
    }
}
