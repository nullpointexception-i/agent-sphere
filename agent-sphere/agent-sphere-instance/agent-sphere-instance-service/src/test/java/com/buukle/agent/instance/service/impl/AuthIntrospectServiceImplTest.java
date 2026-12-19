package com.buukle.agent.instance.service.impl;

import com.buukle.agent.admin.dtvo.vo.SysRoleVO;
import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.dtvo.enums.UserEnum;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.instance.spi.UserTokenSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Introspection must hand the verified token's real stored expiry to trusted services.
 *
 * <p>The insight contract requires a non-null future {@code expiresAt} as an ISO-8601 instant
 * string (see its introspect fixture); a null expiry makes every chapter/outline authorization
 * fail closed. The stored expiry is an {@code agent_user_token.expires_at} wall-clock value in
 * the database zone ({@code Asia/Shanghai}, fixed UTC+08:00, no DST).
 */
@ExtendWith(MockitoExtension.class)
class AuthIntrospectServiceImplTest {

    private static final String TOKEN = "opaque-token";
    private static final Long USER_ID = 1L;
    private static final Long TENANT_ID = 1L;
    private static final String USERNAME = "admin";
    private static final String ROLE_CODE = "USER";
    /** Stored expiry wall clock, as written by token issuance (Asia/Shanghai). */
    private static final LocalDateTime STORED_EXPIRY = LocalDateTime.of(2027, 1, 18, 9, 42, 12, 461788000);
    /** The same instant on the wire: 09:42:12.461788 +08:00 == 01:42:12.461788Z. */
    private static final String WIRE_EXPIRY = "2027-01-18T01:42:12.461788Z";

    @Mock
    private UserTokenSpi userTokenSpi;
    @Mock
    private UserSpi userSpi;
    @Mock
    private TenantScopeSpi tenantScopeSpi;
    @Mock
    private RoleSpi roleSpi;

    private AuthIntrospectServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new AuthIntrospectServiceImpl(userTokenSpi, userSpi, tenantScopeSpi, roleSpi);
    }

    @Test
    void returnsTokenExpiryAsIsoInstant() {
        givenValidToken(STORED_EXPIRY);

        AuthIntrospectVO vo = service.introspect(TOKEN);

        assertTrue(vo.isActive());
        assertEquals(WIRE_EXPIRY, vo.getExpiresAt());
    }

    @Test
    void keepsExpiryNullWhenTokenHasNoStoredExpiry() {
        givenValidToken(null);

        AuthIntrospectVO vo = service.introspect(TOKEN);

        assertTrue(vo.isActive());
        assertNull(vo.getExpiresAt());
    }

    @Test
    void invalidTokenIsInactiveWithoutExpiry() {
        given(userTokenSpi.validate(TOKEN)).willReturn(null);

        AuthIntrospectVO vo = service.introspect(TOKEN);

        assertFalse(vo.isActive());
        assertNull(vo.getExpiresAt());
        verifyNoInteractions(userSpi, tenantScopeSpi, roleSpi);
    }

    private void givenValidToken(LocalDateTime storedExpiry) {
        given(userTokenSpi.validate(TOKEN)).willReturn(USER_ID);
        given(userTokenSpi.findExpiryByHash(TokenHasher.sha256(TOKEN))).willReturn(storedExpiry);
        UserVO user = new UserVO();
        user.setId(USER_ID);
        user.setUsername(USERNAME);
        user.setStatus(UserEnum.STATUS_ACTIVE);
        given(userSpi.getByUserId(USER_ID)).willReturn(user);
        given(tenantScopeSpi.resolve(USER_ID, USERNAME)).willReturn(
                new TenantScope(USER_ID, USERNAME, TENANT_ID, Set.of(TENANT_ID), false, Set.of(TENANT_ID)));
        given(tenantScopeSpi.isTenantActive(TENANT_ID)).willReturn(true);
        SysRoleVO role = new SysRoleVO();
        role.setCode(ROLE_CODE);
        given(roleSpi.listByUserId(USER_ID, TENANT_ID)).willReturn(List.of(role));
    }
}
