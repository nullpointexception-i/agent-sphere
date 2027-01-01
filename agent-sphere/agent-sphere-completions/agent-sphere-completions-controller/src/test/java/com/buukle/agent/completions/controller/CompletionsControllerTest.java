package com.buukle.agent.completions.controller;

import com.buukle.agent.common.config.ApplicationSigningRegistry;
import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.config.ServiceClients;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.completions.dtvo.CompletionFault;
import com.buukle.agent.completions.service.CompletionsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class CompletionsControllerTest {
    private static final String PRODUCTION = "document-reader";
    private static final String PREVIEW = "local-reader";
    private static final String READER = "document_read";
    private static final String OPTIONAL = "label_read";
    private static final String IMAGE = ",\"images\":[{\"base64\":\"aA==\",\"mimeType\":\"image/jpeg\"}]";
    private final CompletionsService service = mock(CompletionsService.class);
    private final ServiceAuthProperties.Grant optional = grant(OPTIONAL, false);
    private final ServiceAuthProperties properties = properties();
    private final CompletionsController controller = new CompletionsController(service, new ObjectMapper(),
            Validation.buildDefaultValidatorFactory().getValidator(), new CompletionRequestAuthenticator(properties,
                    new ServiceClients(properties, org.mockito.Mockito.mock(ApplicationSigningRegistry.class))));

    private ServiceAuthProperties properties() {
        var props = new ServiceAuthProperties();
        props.setProtectedCompletionsPrefixes(List.of("reserved_"));
        var access = new ServiceAuthProperties.CompletionAccess();
        access.setTenantId(9L);
        access.setCode("demo");
        access.setSubject("owner");
        access.setGrants(List.of(grant(READER, true), optional));
        var production = client(access, "sample", "test-key");
        var local = client(access, "local", "local-key");
        local.setLoopbackOnly(true);
        local.setFixedActor(PREVIEW);
        props.setClients(Map.of(PRODUCTION, production, PREVIEW, local));
        return props;
    }

    private static ServiceAuthProperties.Client client(
            ServiceAuthProperties.CompletionAccess access, String token, String secret) {
        var client = new ServiceAuthProperties.Client();
        client.setServiceToken(token);
        client.setHmacSecret(secret);
        client.setCompletions(access);
        return client;
    }

    private static ServiceAuthProperties.Grant grant(String businessType, boolean enabled) {
        var grant = new ServiceAuthProperties.Grant();
        grant.setBusinessType(businessType);
        grant.setEnabled(enabled);
        grant.setExactInput(Map.of("mode", List.of("structured")));
        return grant;
    }

    private static MockHttpServletRequest request(String domain, String extra) {
        var req = new MockHttpServletRequest("POST", ApiPrefix.V1 + "/api/completions");
        req.setContent(("{\"code\":\"demo\",\"subject\":\"owner\",\"businessType\":\"" + domain + "\"" + extra + "}").getBytes(UTF_8));
        return req;
    }

    @Test
    void keepsLegacyTextAndProtectsConfiguredDomains() throws Exception {
        controller.execute(request("legacy", ""));
        verify(service).execute(any(), argThat(input -> input.getImages() == null));
        assertThrows(CompletionFault.class, () -> controller.execute(request(READER, "")));
        assertThrows(CompletionFault.class, () -> controller.execute(request(OPTIONAL, "")));
        assertThrows(CompletionFault.class, () -> controller.execute(request("reserved_example", "")));
        assertThrows(CompletionFault.class, () -> controller.execute(request("legacy", IMAGE)));
    }

    private static MockHttpServletRequest signed(
            String domain, String service, String actor, String token, String secret, String mode) throws Exception {
        var req = request(domain, ",\"input\":{\"mode\":\"" + mode + "\"}" + IMAGE);
        return signed(req, service, actor, token, secret);
    }

    private static MockHttpServletRequest signed(MockHttpServletRequest req, String service,
                                                 String actor, String token, String secret) throws Exception {
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(req.getContentAsByteArray()));
        String data = String.join("\n", service, actor, "9", timestamp, "POST", req.getRequestURI(), "key", hash);
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(UTF_8), "HmacSHA256"));
        req.addHeader("X-AS-Service", service);
        req.addHeader("X-AS-Service-Token", token);
        req.addHeader("X-AS-User", actor);
        req.addHeader("X-AS-Tenant", "9");
        req.addHeader("X-AS-Ts", timestamp);
        req.addHeader("Idempotency-Key", "key");
        req.addHeader("X-AS-Signature", Base64.getEncoder().encodeToString(mac.doFinal(data.getBytes(UTF_8))));
        return req;
    }

    @Test
    void appliesConfiguredPreviewActorOriginAndInput() throws Exception {
        var req = signed(READER, PREVIEW, PREVIEW, "local", "local-key", "structured");
        req.setRemoteAddr("192.0.2.1");
        assertThrows(CompletionFault.class, () -> controller.execute(req));
        assertThrows(CompletionFault.class, () -> controller.execute(
                signed(READER, PREVIEW, "8", "local", "local-key", "structured")));
        assertThrows(CompletionFault.class, () -> controller.execute(
                signed(READER, PREVIEW, PREVIEW, "local", "local-key", "other")));
        verifyNoInteractions(service);
        controller.execute(signed(READER, PREVIEW, PREVIEW, "local", "local-key", "structured"));
        verify(service).execute(any(), argThat(input -> PREVIEW.equals(input.getVerifiedService())));
    }

    @Test
    void anAdditionalBusinessTypeUsesTheSameEndpointWhenEnabled() throws Exception {
        var req = signed(OPTIONAL, PRODUCTION, "8", "sample", "test-key", "structured");
        assertThrows(CompletionFault.class, () -> controller.execute(req));
        optional.setEnabled(true);
        controller.execute(signed(OPTIONAL, PRODUCTION, "8", "sample", "test-key", "structured"));
        verify(service).execute(argThat(auth -> OPTIONAL.equals(auth.businessType())), any());
    }

    @Test
    void verifiesOriginalBytesAndTenant() throws Exception {
        controller.execute(signed(READER, PRODUCTION, "8", "sample", "test-key", "structured"));
        verify(service).execute(any(), argThat(input -> input.getVerifiedTenant() == 9 && input.getImages().size() == 1));
        var changedBody = signed(READER, PRODUCTION, "8", "sample", "test-key", "structured");
        changedBody.setContent((new String(changedBody.getContentAsByteArray(), UTF_8) + " ").getBytes(UTF_8));
        assertEquals(401, assertThrows(CompletionFault.class, () -> controller.execute(changedBody)).status);
        var changedTenant = signed(READER, PRODUCTION, "8", "sample", "test-key", "structured");
        changedTenant.removeHeader("X-AS-Tenant");
        changedTenant.addHeader("X-AS-Tenant", "10");
        assertEquals(403, assertThrows(CompletionFault.class, () -> controller.execute(changedTenant)).status);
    }

    @Test
    void omittedCallerIdentityUsesTheSignedUserWithoutConfiguredRoles() throws Exception {
        controller.execute(signed(delegatedRequest(), PRODUCTION, "8", "sample", "test-key"));
        verify(service).execute(argThat(auth -> auth.code() == null && auth.subject() == null),
                argThat(input -> input.getVerifiedActor() == 8L
                        && input.getVerifiedActorRoles().isEmpty()));

        var invalidSignature = assertThrows(CompletionFault.class, () -> controller.execute(
                signed(delegatedRequest(), PRODUCTION, "8", "sample", "incorrect")));
        assertEquals(401, invalidSignature.status);
        assertEquals("BAD_SIGNATURE", invalidSignature.getMessage());

        var preview = assertThrows(CompletionFault.class, () -> controller.execute(
                signed(delegatedRequest(), PREVIEW, PREVIEW, "local", "local-key")));
        assertEquals(403, preview.status);
        assertEquals("FORBIDDEN", preview.getMessage());
    }

    private static MockHttpServletRequest delegatedRequest() {
        String body = "{\"businessType\":\"" + READER + "\",\"input\":{\"mode\":\"structured\"}" + IMAGE + "}";
        var req = new MockHttpServletRequest("POST", ApiPrefix.V1 + "/api/completions");
        req.setContent(body.getBytes(UTF_8));
        return req;
    }

    @Test
    void delegatedCallsUseOnlyTheSignedUserAndConfiguredRoles() throws Exception {
        properties.client(PRODUCTION).getCompletions().setActorRoles(List.of("OPERATIONS"));
        controller.execute(signed(delegatedRequest(), PRODUCTION, "8", "sample", "test-key"));
        verify(service).execute(argThat(auth -> auth.code() == null && auth.subject() == null),
                argThat(input -> input.getVerifiedActor() == 8L
                        && input.getVerifiedActorRoles().equals(List.of("OPERATIONS"))));

        assertEquals(403, assertThrows(CompletionFault.class, () -> controller.execute(
                signed(READER, PRODUCTION, "8", "sample", "test-key", "structured"))).status);

        var changed = delegatedRequest();
        signed(changed, PRODUCTION, "8", "sample", "test-key");
        changed.removeHeader("X-AS-User");
        changed.addHeader("X-AS-User", "9");
        assertEquals(401, assertThrows(CompletionFault.class, () -> controller.execute(changed)).status);
    }

    @Test
    void acceptsManagedHmacClientsWithoutAServiceToken() throws Exception {
        var access = new ServiceAuthProperties.CompletionAccess();
        access.setTenantId(9L);
        access.setActorRoles(List.of("OPERATIONS"));
        access.setGrants(List.of(grant(READER, true)));
        var managed = new ServiceAuthProperties.Client();
        managed.setHmacSecret("managed-key");
        managed.setCompletions(access);
        var registry = mock(ApplicationSigningRegistry.class);
        when(registry.lookup("app-signing-4")).thenReturn(managed);
        var hmacOnly = new CompletionsController(service, new ObjectMapper(),
                Validation.buildDefaultValidatorFactory().getValidator(),
                new CompletionRequestAuthenticator(new ServiceAuthProperties(),
                        new ServiceClients(new ServiceAuthProperties(), registry)));

        var req = delegatedRequest();
        signed(req, "app-signing-4", "8", "unused", "managed-key");
        req.removeHeader("X-AS-Service-Token");
        hmacOnly.execute(req);
        verify(service).execute(argThat(auth -> auth.code() == null && auth.subject() == null),
                argThat(input -> "app-signing-4".equals(input.getVerifiedService())
                        && input.getVerifiedActor() == 8L));
    }

}
