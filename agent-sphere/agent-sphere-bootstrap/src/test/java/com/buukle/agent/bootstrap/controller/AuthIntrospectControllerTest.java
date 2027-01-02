package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.config.ApplicationSigningRegistry;
import com.buukle.agent.common.config.ServiceAuthProperties;
import com.buukle.agent.common.config.ServiceClients;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.instance.controller.AuthIntrospectController;
import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;
import com.buukle.agent.instance.service.AuthIntrospectService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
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
    private ApplicationSigningRegistry applicationSigning;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        introspectService = mock(AuthIntrospectService.class);
        var properties = new ServiceAuthProperties();
        var client = new ServiceAuthProperties.Client();
        client.setIntrospection(true);
        client.setServiceToken(SERVICE_TOKEN);
        client.setHmacSecret(HMAC_SECRET);
        properties.setClients(Map.of("sample-app", client));
        properties.setLegacyIntrospectionClient("sample-app");
        applicationSigning = mock(ApplicationSigningRegistry.class);
        AuthIntrospectController controller = new AuthIntrospectController(introspectService, properties,
                new ServiceClients(properties, applicationSigning));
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
    void namedClientMustBeRegistered() throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .header("X-AS-Service", "unregistered")
                        .header("X-AS-Service-Token", SERVICE_TOKEN)
                        .header("X-AS-Ts", String.valueOf(timestamp))
                        .header("X-AS-Signature", signature(timestamp)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void acceptsAnExplicitApplicationSigningName() throws Exception {
        var client = new ServiceAuthProperties.Client();
        client.setIntrospection(true);
        client.setHmacSecret(HMAC_SECRET);
        given(applicationSigning.lookup("configured-app")).willReturn(client);
        given(introspectService.introspect(USER_TOKEN)).willReturn(new AuthIntrospectVO());

        long timestamp = Instant.now().getEpochSecond();
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .header("X-AS-Service", "configured-app")
                        .header("X-AS-Ts", String.valueOf(timestamp))
                        .header("X-AS-Signature", signature(timestamp)))
                .andExpect(status().isOk());
    }

    @Test
    void applicationYamlBindsTheLegacyInsightClient() throws Exception {
        var environment = new StandardEnvironment();
        for (var source : new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))) {
            environment.getPropertySources().addLast(source);
        }
        var bound = Binder.get(environment).bind("buukle.agent.service-auth", Bindable.of(ServiceAuthProperties.class)).get();
        assertTrue(bound.client(bound.getLegacyIntrospectionClient()).isIntrospection());
        assertNull(bound.client(bound.getLegacyIntrospectionClient()).getCompletions());
    }

    private static String signature(long timestamp) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(HMAC_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String payload = TokenHasher.sha256(USER_TOKEN) + ":" + timestamp;
        return Base64.getEncoder().encodeToString(
                mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }
}
