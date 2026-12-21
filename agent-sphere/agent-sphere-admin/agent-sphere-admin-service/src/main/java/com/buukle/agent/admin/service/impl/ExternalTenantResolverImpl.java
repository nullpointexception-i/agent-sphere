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
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Resolves the external tenantCode used by completions and tasks requests against the
 * tenant and membership stores.
 */
@Service
@RequiredArgsConstructor
public class ExternalTenantResolverImpl implements ExternalTenantResolver {

    private final SysTenantMapper tenantMapper;
    private final SysUserTenantMapper userTenantMapper;

    @Override
    public ExternalTenantContext resolveForCaller(String tenantCode, Long callerUserId) {
        String code = tenantCode == null ? "" : tenantCode.trim();
        if (!StringUtils.hasText(code)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "tenantCode is required");
        }
        SysTenant tenant = tenantMapper.selectOne(
                Wrappers.lambdaQuery(SysTenant.class)
                        .eq(SysTenant::getCode, code)
                        .eq(SysTenant::getStatus, TenantConstants.STATUS_ACTIVE)
                        .last("LIMIT 1"));
        if (tenant == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not found or disabled: " + code);
        }
        String tenantKind = TenantKind.normalize(tenant.getTenantKind());
        if (!TenantKind.ENTERPRISE.equals(tenantKind)
                && !TenantKind.ORGANIZATION.equals(tenantKind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Tenant is not an enterprise or organization: " + code);
        }
        Long enterpriseRootId;
        if (TenantKind.ENTERPRISE.equals(tenantKind)) {
            enterpriseRootId = tenant.getRootEnterpriseId() != null
                    ? tenant.getRootEnterpriseId() : tenant.getId();
        } else {
            enterpriseRootId = tenant.getRootEnterpriseId();
            if (enterpriseRootId == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Organization tenant has no enterprise root: " + code);
            }
        }
        if (callerUserId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Caller identity is required for tenant membership validation");
        }
        Long membership = userTenantMapper.selectCount(
                Wrappers.lambdaQuery(SysUserTenant.class)
                        .eq(SysUserTenant::getUserId, callerUserId)
                        .eq(SysUserTenant::getTenantId, tenant.getId())
                        .eq(SysUserTenant::getStatus, TenantConstants.STATUS_ACTIVE));
        if (membership == null || membership <= 0) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Caller is not an active member of tenant: " + code);
        }
        String normalizedCode = StringUtils.hasText(tenant.getCode())
                ? tenant.getCode().trim() : code;
        return new ExternalTenantContext(
                tenant.getId(),
                normalizedCode,
                tenant.getName(),
                tenantKind,
                enterpriseRootId);
    }
}
