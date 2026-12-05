package com.buukle.agent.device.service;

import com.buukle.agent.common.constant.HttpHeaders;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.ErrorResponse;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.domain.AgentDevice;
import com.buukle.agent.instance.dtvo.enums.UserEnum;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.spi.UserSpi;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Set;

/** Device-token authentication for device-level endpoints. */
@Component
@RequiredArgsConstructor
public class DeviceAuthInterceptor implements HandlerInterceptor {

    public static final String DEVICE_ID_ATTR = "agentSphereDeviceId";
    public static final String OWNER_ATTR = "agentSphereDeviceOwnerUserId";

    private static final int TOUCH_SECONDS = 15;

    private final AgentDeviceMapper deviceMapper;
    private final UserSpi userSpi;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response,
                             Object handler) throws IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(HttpHeaders.BEARER_PREFIX)) {
            writeUnauthorized(response);
            return false;
        }

        String token = header.substring(HttpHeaders.BEARER_PREFIX.length());
        AgentDevice device = deviceMapper.selectByTokenHash(TokenHasher.sha256(token));
        if (device == null) {
            writeUnauthorized(response);
            return false;
        }

        UserVO user = userSpi.getByUserId(device.getOwnerUserId());
        if (user == null || !UserEnum.STATUS_ACTIVE.equals(user.getStatus())) {
            writeUnauthorized(response);
            return false;
        }

        AuthContext.setToken(token);
        AuthContext.setUserId(user.getId());
        AuthContext.setUsername(user.getUsername());
        AuthContext.setDisplayName(user.getDisplayName());
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());

        if (device.getTenantId() != null) {
            TenantContext.set(device.getTenantId());
            TenantScopeHolder.start(TenantScope.tenantOnly(device.getTenantId(), user.getUsername()));
        }
        TenantUtil.start(user.getUsername());
        SessionSurfaceHolder.set(SessionSurface.INTERNAL);

        LocalDateTime now = LocalDateTime.now();
        deviceMapper.touch(device.getId(), now, now.minusSeconds(TOUCH_SECONDS));

        request.setAttribute(DEVICE_ID_ATTR, device.getId());
        request.setAttribute(OWNER_ATTR, device.getOwnerUserId());
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        TenantScopeHolder.clear();
        TenantUtil.stop();
        TenantContext.clear();
        AuthContext.clear();
        SessionSurfaceHolder.clear();
    }

    private void writeUnauthorized(HttpServletResponse response) throws IOException {
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(ErrorResponse.of(CommonErrorCode.UNAUTHORIZED).toJson());
    }
}
