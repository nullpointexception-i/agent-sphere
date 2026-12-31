package com.buukle.agent.instance.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;

/** Opaque-token introspection for trusted internal services such as the insight app. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/auth")
@RequiredArgsConstructor
public class AuthIntrospectController extends BaseController {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final String SERVICE_TOKEN_HEADER = "X-AS-Service-Token";
    private static final String TIMESTAMP_HEADER = "X-AS-Ts";
    private static final String SIGNATURE_HEADER = "X-AS-Signature";
    private static final String HMAC_ALGORITHM = "HmacSHA256";

    private final AuthIntrospectService introspectService;

    @Value("${buukle.agent.auth.introspect.service-token:dev-service-token}")
    private String serviceToken;
    @Value("${FINANCE_SERVICE_TOKEN:}")
    private String financeToken;
    @Value("${FINANCE_HMAC_SECRET:}")
    private String financeSecret;

    @Value("${buukle.agent.auth.introspect.hmac-secret:dev-hmac-secret}")
    private String hmacSecret;

    @Value("${buukle.agent.auth.introspect.clock-skew-seconds:60}")
    private long clockSkewSeconds;

    @PostMapping("/introspect")
    public ResponseEntity<?> introspect(HttpServletRequest request) {
        String token = bearerToken(request);
        if (token == null || !validServiceRequest(request, token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        AuthIntrospectVO claims = introspectService.introspect(token);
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

    private boolean validServiceRequest(HttpServletRequest request, String token) {
        boolean finance = "finance".equals(request.getHeader("X-AS-Service"));
        if (finance && (financeToken.isBlank() || financeSecret.isBlank())) return false;
        String provided = request.getHeader(SERVICE_TOKEN_HEADER);
        if (provided == null || !MessageDigest.isEqual(
                (finance ? financeToken : serviceToken).getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8))) {
            return false;
        }
        long timestamp;
        try {
            timestamp = Long.parseLong(request.getHeader(TIMESTAMP_HEADER));
        } catch (Exception e) {
            return false;
        }
        if (Math.abs(Instant.now().getEpochSecond() - timestamp) > clockSkewSeconds) {
            return false;
        }
        String signature = request.getHeader(SIGNATURE_HEADER);
        if (signature == null) {
            return false;
        }
        byte[] expected = hmac(finance ? financeSecret : hmacSecret, TokenHasher.sha256(token) + ":" + timestamp)
                .getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, signature.getBytes(StandardCharsets.UTF_8));
    }

    private String hmac(String secret, String payload) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM));
            return Base64.getEncoder().encodeToString(
                    mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC initialization failed", e);
        }
    }
}
