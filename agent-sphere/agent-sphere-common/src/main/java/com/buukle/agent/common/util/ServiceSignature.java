package com.buukle.agent.common.util;

import com.buukle.agent.common.config.ServiceAuthProperties;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Set;

import static java.nio.charset.StandardCharsets.UTF_8;

/** Wire conventions shared by the signed service endpoints. */
public final class ServiceSignature {
    public static final String SERVICE = "X-AS-Service";
    public static final String TOKEN = "X-AS-Service-Token";
    public static final String USER = "X-AS-User";
    public static final String TENANT = "X-AS-Tenant";
    public static final String TIMESTAMP = "X-AS-Ts";
    public static final String SIGNATURE = "X-AS-Signature";
    public static final String IDEMPOTENCY_KEY = "Idempotency-Key";

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Set<String> LOOPBACK = Set.of("127.0.0.1", "::1", "0:0:0:0:0:0:0:1");

    private ServiceSignature() {
    }

    public static boolean isLoopback(String address) {
        return address != null && LOOPBACK.contains(address);
    }

    public static boolean matches(String expected, String supplied) {
        return expected != null && !expected.isBlank() && supplied != null
                && MessageDigest.isEqual(expected.getBytes(UTF_8), supplied.getBytes(UTF_8));
    }

    public static boolean matchesToken(ServiceAuthProperties.Client client, String supplied) {
        if (!requiresToken(client)) return true;
        if (supplied == null) return false;
        return client.getTokenDigest() == null
                ? matches(client.getServiceToken(), supplied)
                : matches(client.getTokenDigest(), sha256(supplied.getBytes(UTF_8)));
    }

    public static boolean requiresToken(ServiceAuthProperties.Client client) {
        return hasText(client.getTokenDigest()) || hasText(client.getServiceToken());
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    public static boolean fresh(long timestamp, long skew) {
        long now = Instant.now().getEpochSecond();
        return skew >= 0 && timestamp >= now - skew && timestamp <= now + skew;
    }

    public static String sha256(byte[] input) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public static boolean verify(String secret, String message, String signature) {
        if (secret == null || secret.isBlank() || signature == null) return false;
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(UTF_8), HMAC_ALGORITHM));
            String expected = Base64.getEncoder().encodeToString(mac.doFinal(message.getBytes(UTF_8)));
            return matches(expected, signature);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Service signature unavailable", e);
        }
    }
}
