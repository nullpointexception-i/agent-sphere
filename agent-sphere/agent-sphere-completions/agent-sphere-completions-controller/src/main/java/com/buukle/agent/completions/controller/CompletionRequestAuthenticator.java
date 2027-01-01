package com.buukle.agent.completions.controller;

import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.config.ServiceClients;
import com.buukle.agent.common.util.ServiceSignature;
import com.buukle.agent.completions.dtvo.ChatCompletionsReq;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class CompletionRequestAuthenticator {
    private static final Pattern POSITIVE_ID = Pattern.compile("[1-9][0-9]{0,18}");
    private static final Pattern REQUEST_KEY = Pattern.compile("[a-zA-Z0-9_.:-]{1,128}");

    private final ServiceAuthProperties properties;
    private final ServiceClients clients;

    boolean requiresSignature(String businessType) {
        if (businessType == null) return false;
        String domain = businessType.strip().toLowerCase(Locale.ROOT);
        if (properties.getProtectedCompletionsPrefixes().stream()
                .anyMatch(prefix -> !prefix.isBlank() && domain.startsWith(prefix.toLowerCase(Locale.ROOT)))) {
            return true;
        }
        return properties.getClients().values().stream()
                .map(ServiceAuthProperties.Client::getCompletions)
                .filter(java.util.Objects::nonNull)
                .flatMap(access -> access.getGrants().stream())
                .anyMatch(grant -> domain.equalsIgnoreCase(grant.getBusinessType()));
    }

    void verify(HttpServletRequest request, ChatCompletionsReq req, CompletionsInput input, byte[] raw) {
        String service = request.getHeader(ServiceSignature.SERVICE);
        String user = request.getHeader(ServiceSignature.USER);
        String tenant = request.getHeader(ServiceSignature.TENANT);
        String stamp = request.getHeader(ServiceSignature.TIMESTAMP);
        String key = request.getHeader(ServiceSignature.IDEMPOTENCY_KEY);
        var client = clients.lookup(service);
        if (client == null || !ServiceSignature.matchesToken(client, request.getHeader(ServiceSignature.TOKEN))
                || client.isLoopbackOnly() && !ServiceSignature.isLoopback(request.getRemoteAddr())
                || !validActor(client, user) || key == null || !REQUEST_KEY.matcher(key).matches()) {
            throw new CompletionFault(403, "FORBIDDEN");
        }
        var access = client.getCompletions();
        if (access == null || access.getTenantId() == null || access.getTenantId() <= 0
                || !access.getTenantId().toString().equals(tenant)
                || restricted(access) && access.getGrants().stream().noneMatch(grant -> allows(grant, req, input))) {
            throw new CompletionFault(403, "FORBIDDEN");
        }

        long timestamp;
        try {
            timestamp = Long.parseLong(stamp);
        } catch (NumberFormatException invalid) {
            throw new CompletionFault(401, "INVALID_SIGNATURE");
        }
        if (!ServiceSignature.fresh(timestamp, properties.getClockSkewSeconds())) {
            throw new CompletionFault(401, "EXPIRED");
        }
        String digest = ServiceSignature.sha256(raw);
        String message = String.join("\n", service, user, tenant, stamp,
                request.getMethod(), request.getRequestURI(), key, digest);
        if (!ServiceSignature.verify(client.getHmacSecret(), message, request.getHeader(ServiceSignature.SIGNATURE))) {
            throw new CompletionFault(401, "BAD_SIGNATURE");
        }
        verifyIdentity(client, access, req, input, user);
        input.setVerifiedService(service);
        input.setVerifiedTenant(access.getTenantId());
        input.setRequestKey(key);
        input.setDigest(digest);
    }

    private static void verifyIdentity(ServiceAuthProperties.Client client, ServiceAuthProperties.CompletionAccess access,
                                       ChatCompletionsReq req, CompletionsInput input, String user) {
        boolean omitted = req.getCode() == null && req.getSubject() == null;
        boolean acceptsDelegation = client.getFixedActor() == null && !client.isLoopbackOnly();
        if (!access.getActorRoles().isEmpty() || omitted && acceptsDelegation) {
            if (!omitted || !acceptsDelegation) {
                throw new CompletionFault(403, "FORBIDDEN");
            }
            try {
                input.setVerifiedActor(Long.parseLong(user));
            } catch (NumberFormatException invalid) {
                throw new CompletionFault(403, "FORBIDDEN");
            }
            input.setVerifiedActorRoles(access.getActorRoles());
            return;
        }
        if (!StringUtils.hasText(req.getCode()) || !StringUtils.hasText(req.getSubject())
                || !Objects.equals(req.getCode(), access.getCode())
                || !Objects.equals(req.getSubject(), access.getSubject())) {
            throw new CompletionFault(403, "FORBIDDEN");
        }
    }

    private static boolean restricted(ServiceAuthProperties.CompletionAccess access) {
        return access.getGrants() != null && !access.getGrants().isEmpty();
    }

    private static boolean validActor(ServiceAuthProperties.Client client, String actor) {
        return client.getFixedActor() == null
                ? actor != null && POSITIVE_ID.matcher(actor).matches()
                : client.getFixedActor().equals(actor) && !actor.isBlank();
    }

    private static boolean allows(ServiceAuthProperties.Grant grant, ChatCompletionsReq req, CompletionsInput input) {
        return grant.isEnabled() && req.getBusinessType() != null && req.getBusinessType().equals(grant.getBusinessType())
                && grant.getExactInput().entrySet().stream()
                .allMatch(entry -> input.getValues().get(entry.getKey()) instanceof String value
                        && entry.getValue().contains(value));
    }
}
