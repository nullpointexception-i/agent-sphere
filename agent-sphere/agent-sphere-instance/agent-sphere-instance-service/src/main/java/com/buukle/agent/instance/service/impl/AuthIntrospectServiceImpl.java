package com.buukle.agent.instance.service.impl;

import com.buukle.agent.admin.dtvo.vo.SysRoleVO;
import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.instance.dtvo.enums.UserEnum;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.instance.spi.UserTokenSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AuthIntrospectServiceImpl implements AuthIntrospectService {

    private static final String TENANT_ACTIVE = "ACTIVE";
    private static final String TENANT_DISABLED = "DISABLED";

    private final UserTokenSpi userTokenSpi;
    private final UserSpi userSpi;
    private final TenantScopeSpi tenantScopeSpi;
    private final RoleSpi roleSpi;

    @Override
    public AuthIntrospectVO introspect(String token) {
        AuthIntrospectVO vo = new AuthIntrospectVO();
        Long userId = userTokenSpi.validate(token);
        if (userId == null) {
            vo.setActive(false);
            return vo;
        }
        UserVO user = userSpi.getByUserId(userId);
        if (user == null || !UserEnum.STATUS_ACTIVE.equals(user.getStatus())) {
            vo.setActive(false);
            return vo;
        }

        TenantScope scope = tenantScopeSpi.resolve(userId, user.getUsername());
        Long tenantId = scope == null ? null : scope.currentTenantId();
        boolean tenantActive = tenantId != null && tenantScopeSpi.isTenantActive(tenantId);

        vo.setActive(tenantActive);
        vo.setUserId(userId);
        vo.setUsername(user.getUsername());
        vo.setTenantId(tenantId);
        vo.setTenantStatus(tenantActive ? TENANT_ACTIVE : TENANT_DISABLED);
        vo.setRoles(roles(userId, tenantId));
        return vo;
    }

    private List<String> roles(Long userId, Long tenantId) {
        List<SysRoleVO> assignments = tenantId == null
                ? roleSpi.listByUserId(userId)
                : roleSpi.listByUserId(userId, tenantId);
        return assignments.stream().map(SysRoleVO::getCode).toList();
    }
}
