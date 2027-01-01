package com.buukle.agent.completions.service.impl;

import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.event.AuditEvent;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.spi.UserSpi;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CompletionActorResolverTest {
    private final UserSpi users = mock(UserSpi.class);
    private final RoleSpi roles = mock(RoleSpi.class);
    private final ExternalTenantResolver tenants = mock(ExternalTenantResolver.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final CompletionActorResolver resolver = new CompletionActorResolver(users, roles, tenants, events);
    private final ExternalTenantContext tenant = new ExternalTenantContext(2L, "tenant", "Tenant", "ENTERPRISE", 2L);

    private CompletionsInput caller() {
        var input = new CompletionsInput();
        input.setVerifiedActor(8L);
        input.setVerifiedTenant(2L);
        input.setVerifiedService("configured-app");
        input.setVerifiedActorRoles(List.of("DOCUMENT_OPERATOR"));
        input.setRequestKey("request-1");
        return input;
    }

    private UserVO user(String status) {
        var user = new UserVO();
        user.setId(8L);
        user.setUsername("uploader");
        user.setStatus(status);
        return user;
    }

    @Test
    void retryRechecksRolesInTheOriginalSignedTenant() {
        when(tenants.resolveForMember(2L, 8L)).thenReturn(tenant);
        when(users.getByUserId(8L)).thenReturn(user("ACTIVE"));
        when(roles.activeCodesInTenant(8L, 2L)).thenReturn(List.of("DOCUMENT_OPERATOR"), List.of("ANALYST"));

        var input = caller();
        var resolved = resolver.resolve(input);
        assertEquals(8L, resolved.identity().getAgentUserId());
        assertEquals(tenant, resolved.tenant());
        assertDeniedAndAudited(input);
        verify(roles, times(2)).activeCodesInTenant(8L, 2L);
    }

    @Test
    void deniesAnActorOutsideTheSignedTenantBeforeReadingRoles() {
        when(tenants.resolveForMember(2L, 8L)).thenThrow(new BizException(CommonErrorCode.FORBIDDEN));
        assertDeniedAndAudited(caller());
        verifyNoInteractions(users, roles);
    }

    @Test
    void deniesADisabledAccountEvenWithAnAllowedRole() {
        when(tenants.resolveForMember(2L, 8L)).thenReturn(tenant);
        when(users.getByUserId(8L)).thenReturn(user("DISABLED"));
        assertDeniedAndAudited(caller());
        verifyNoInteractions(roles);
    }

    @Test
    void acceptsAnActiveTenantMemberWhenNoCallerRolesAreConfigured() {
        when(tenants.resolveForMember(2L, 8L)).thenReturn(tenant);
        when(users.getByUserId(8L)).thenReturn(user("ACTIVE"));
        var input = caller();
        input.setVerifiedActorRoles(List.of());

        var resolved = resolver.resolve(input);
        assertEquals(8L, resolved.identity().getAgentUserId());
        verifyNoInteractions(roles);
    }

    private void assertDeniedAndAudited(CompletionsInput input) {
        var failure = assertThrows(CompletionFault.class, () -> resolver.resolve(input));
        assertEquals("ACTOR_FORBIDDEN", failure.getMessage());
        var captured = ArgumentCaptor.forClass(AuditEvent.class);
        verify(events).publishEvent(captured.capture());
        assertEquals(8L, captured.getValue().getUserId());
        assertEquals(2L, captured.getValue().getTenantId());
        assertEquals("configured-app", captured.getValue().getResourceId());
        assertEquals("requestKey=request-1", captured.getValue().getDetail());
        assertFalse(captured.getValue().isSuccess());
    }
}
