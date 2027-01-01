package com.buukle.agent.completions.service.impl;

import com.buukle.agent.admin.spi.RoleSpi;
import com.buukle.agent.common.event.AuditEvent;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.instance.dtvo.enums.UserEnum;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
class CompletionActorResolver {

    private final UserSpi users;
    private final RoleSpi roles;
    private final ExternalTenantResolver tenants;
    private final ApplicationEventPublisher events;

    record Actor(ResolvedIdentityVO identity, ExternalTenantContext tenant) {}

    Actor resolve(CompletionsInput input) {
        Long userId = input.getVerifiedActor();
        Long tenantId = input.getVerifiedTenant();
        ExternalTenantContext tenant;
        try {
            tenant = tenants.resolveForMember(tenantId, userId);
        } catch (BizException denied) {
            throw forbidden(input);
        }
        var user = users.getByUserId(userId);
        if (user == null || !UserEnum.STATUS_ACTIVE.equals(user.getStatus())) {
            throw forbidden(input);
        }
        var allowedRoles = input.getVerifiedActorRoles();
        if (allowedRoles != null && !allowedRoles.isEmpty()
                && roles.activeCodesInTenant(userId, tenantId).stream().noneMatch(allowedRoles::contains)) {
            throw forbidden(input);
        }
        return new Actor(ResolvedIdentityVO.of(userId, user.getUsername(), user.getDisplayName()), tenant);
    }

    private CompletionFault forbidden(CompletionsInput input) {
        events.publishEvent(AuditEvent.builder()
                .userId(input.getVerifiedActor())
                .tenantId(input.getVerifiedTenant())
                .action("COMPLETIONS_ACTOR_DENIED")
                .resourceType("ApplicationSigning")
                .resourceId(input.getVerifiedService())
                .detail("requestKey=" + input.getRequestKey())
                .success(false)
                .errorMessage("ACTOR_FORBIDDEN")
                .createdAt(LocalDateTime.now())
                .build());
        return new CompletionFault(403, "ACTOR_FORBIDDEN");
    }
}
