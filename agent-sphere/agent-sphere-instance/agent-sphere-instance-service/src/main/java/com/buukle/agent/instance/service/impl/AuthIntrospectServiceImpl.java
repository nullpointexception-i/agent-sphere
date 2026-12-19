package com.buukle.agent.instance.service.impl;

import com.buukle.agent.admin.dtvo.vo.SysRoleVO;
import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.util.TimeUtils;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.dtvo.enums.UserEnum;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.instance.spi.UserTokenSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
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
        vo.setExpiresAt(expiresAt(token));
        return vo;
    }

    /**
     * ISO-8601 instant of the verified token's stored expiry, as required by the introspection
     * contract; null when no expiry is stored, so callers fail closed instead of guessing.
     */
    private String expiresAt(String token) {
        LocalDateTime expiry = userTokenSpi.findExpiryByHash(TokenHasher.sha256(token));
        return expiry == null ? null : expiry.atZone(TimeUtils.ZONE).toInstant().toString();
    }

    private List<String> roles(Long userId, Long tenantId) {
        List<SysRoleVO> assignments = tenantId == null
                ? roleSpi.listByUserId(userId)
                : roleSpi.listByUserId(userId, tenantId);
        return assignments.stream().map(SysRoleVO::getCode).toList();
    }
}
