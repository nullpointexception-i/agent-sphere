package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.controller.AuthIntrospectController;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthIntrospectControllerTest {

    private static final String SERVICE_TOKEN = "svc-token";
    private static final String HMAC_SECRET = "hmac-secret";
    private static final String USER_TOKEN = "opaque-token";

    private AuthIntrospectService introspectService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        introspectService = mock(AuthIntrospectService.class);
        AuthIntrospectController controller = new AuthIntrospectController(introspectService);
        ReflectionTestUtils.setField(controller, "serviceToken", SERVICE_TOKEN);
        ReflectionTestUtils.setField(controller, "hmacSecret", HMAC_SECRET);
        ReflectionTestUtils.setField(controller, "clockSkewSeconds", 60L);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void rejectsMissingServiceToken() throws Exception {
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsBadSignature() throws Exception {
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .header("X-AS-Service-Token", SERVICE_TOKEN)
                        .header("X-AS-Ts", String.valueOf(Instant.now().getEpochSecond()))
                        .header("X-AS-Signature", "bad"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsClaimsForValidServiceRequest() throws Exception {
        AuthIntrospectVO claims = new AuthIntrospectVO();
        claims.setActive(true);
        claims.setUserId(7L);
        claims.setTenantId(3L);
        claims.setTenantStatus("ACTIVE");
        given(introspectService.introspect(anyString())).willReturn(claims);

        long timestamp = Instant.now().getEpochSecond();
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .header("X-AS-Service-Token", SERVICE_TOKEN)
                        .header("X-AS-Ts", String.valueOf(timestamp))
                        .header("X-AS-Signature", signature(timestamp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.tenantId").value(3));
    }

    @Test
    void returnsExpiresAtAsIsoInstantString() throws Exception {
        // Contracted wire shape (insight introspect fixture): a plain ISO-8601 instant string.
        AuthIntrospectVO claims = new AuthIntrospectVO();
        claims.setActive(true);
        claims.setExpiresAt("2026-12-31T23:59:59Z");
        given(introspectService.introspect(anyString())).willReturn(claims);

        long timestamp = Instant.now().getEpochSecond();
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .header("X-AS-Service-Token", SERVICE_TOKEN)
                        .header("X-AS-Ts", String.valueOf(timestamp))
                        .header("X-AS-Signature", signature(timestamp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiresAt").value("2026-12-31T23:59:59Z"));
    }

    private static String signature(long timestamp) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(HMAC_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String payload = TokenHasher.sha256(USER_TOKEN) + ":" + timestamp;
        return Base64.getEncoder().encodeToString(
                mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }
}
