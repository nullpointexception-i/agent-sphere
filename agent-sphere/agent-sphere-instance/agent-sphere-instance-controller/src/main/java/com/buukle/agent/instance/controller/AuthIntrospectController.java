package com.buukle.agent.instance.controller;

import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.config.ServiceClients;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.common.util.ServiceSignature;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Opaque-token introspection for trusted internal services such as the insight app. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/auth")
@RequiredArgsConstructor
public class AuthIntrospectController extends BaseController {

    private static final String BEARER_PREFIX = "Bearer ";
    private final AuthIntrospectService introspectService;
    private final ServiceAuthProperties properties;
    private final ServiceClients clients;

    @PostMapping("/introspect")
    public ResponseEntity<?> introspect(HttpServletRequest request) {
        String token = bearerToken(request);
        var client = token == null ? null : verifiedClient(request, token);
        if (client == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        AuthIntrospectVO claims = introspectService.introspect(token);
        if (client.getIntrospectionTenantId() != null && claims.isActive()
                && !client.getIntrospectionTenantId().equals(claims.getTenantId())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ok(claims);
    }

    private static String bearerToken(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            return null;
        }
        String token = header.substring(BEARER_PREFIX.length()).trim();
        return token.isEmpty() ? null : token;
    }

    private ServiceAuthProperties.Client verifiedClient(HttpServletRequest request, String token) {
        String service = request.getHeader(ServiceSignature.SERVICE);
        var client = clients.lookup(service == null ? properties.getLegacyIntrospectionClient() : service);
        if (client == null || !client.isIntrospection()
                || client.isLoopbackOnly() && !ServiceSignature.isLoopback(request.getRemoteAddr())
                || !ServiceSignature.matchesToken(client, request.getHeader(ServiceSignature.TOKEN))) {
            return null;
        }
        long timestamp;
        try {
            timestamp = Long.parseLong(request.getHeader(ServiceSignature.TIMESTAMP));
        } catch (NumberFormatException invalid) {
            return null;
        }
        return ServiceSignature.fresh(timestamp, properties.getClockSkewSeconds())
                && ServiceSignature.verify(client.getHmacSecret(), TokenHasher.sha256(token) + ":" + timestamp,
                        request.getHeader(ServiceSignature.SIGNATURE)) ? client : null;
    }
}
