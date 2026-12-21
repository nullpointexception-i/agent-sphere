package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.admin.spi.PermissionSpi;
import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.constant.RoleCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.domain.AgentUser;
import com.buukle.agent.instance.dtvo.dto.RegisterDTO;
import com.buukle.agent.instance.dtvo.vo.IssuedTokenVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.repository.UserMapper;
import com.buukle.agent.instance.service.impl.UserServiceImpl;
import com.buukle.agent.instance.spi.UserTokenSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;

/** Self-registration only creates the user, roles and tenant membership; it never copies resource templates. */
@ExtendWith(MockitoExtension.class)
class UserServiceRegistrationTest {

    @Mock
    PasswordEncoder passwordEncoder;
    @Mock
    PermissionSpi permissionSpi;
    @Mock
    RoleSpi roleSpi;
    @Mock
    UserTokenSpi userTokenSpi;
    @Mock
    TenantScopeSpi tenantScopeSpi;
    @Mock
    UserMapper userMapper;

    UserServiceImpl service;

    @BeforeEach
    void setUp() {
        service = spy(new UserServiceImpl(passwordEncoder, permissionSpi, roleSpi, userTokenSpi, tenantScopeSpi));
        ReflectionTestUtils.setField(service, "baseMapper", userMapper);
    }

    @AfterEach
    void clearContexts() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void registerOnlyCreatesUserRoleAndMembershipWithoutResourceProvisioning() {
        assertEquals(0L, Arrays.stream(UserServiceImpl.class.getDeclaredFields())
                .filter(field -> field.getType().getSimpleName().contains("EventPublisher"))
                .count(), "registration must not publish resource provisioning events");
        given(passwordEncoder.encode("secret123")).willReturn("encoded");
        doReturn(true).when(service).checkUsername("alice");
        given(userMapper.insert(any(AgentUser.class))).willAnswer(invocation -> {
            AgentUser user = invocation.getArgument(0);
            user.setId(7L);
            return 1;
        });
        given(userMapper.updateById(any(AgentUser.class))).willReturn(1);
        given(tenantScopeSpi.defaultTenantId()).willReturn(9L);
        given(roleSpi.findIdByTenantAndCode(9L, RoleCodes.USER)).willReturn(42L);
        IssuedTokenVO issued = new IssuedTokenVO();
        issued.setToken("token-7");
        given(userTokenSpi.issue(eq(7L), anyString(), any(), any())).willReturn(issued);
        TenantScope scope = TenantScope.tenantOnly(
                9L, "alice", TenantKind.ENTERPRISE, 9L, "/1/9/", 1);
        given(tenantScopeSpi.resolve(7L, "alice")).willReturn(scope);
        given(roleSpi.listAssignments(7L)).willReturn(List.of());
        given(permissionSpi.listCodesByUserId(7L, 9L)).willReturn(List.of());

        RegisterDTO dto = new RegisterDTO();
        dto.setUsername("alice");
        dto.setPassword("secret123");
        dto.setRepeatPassword("secret123");
        UserVO vo = service.register(dto);

        assertEquals(7L, vo.getId());
        assertEquals("alice", vo.getUsername());
        assertEquals("token-7", vo.getToken());
        verify(tenantScopeSpi).ensureDefaultAssignment(7L);
        verify(tenantScopeSpi, never()).ensureAssignment(any(), any());
        verify(roleSpi).assignRoles(7L, List.of(42L));
    }
}
