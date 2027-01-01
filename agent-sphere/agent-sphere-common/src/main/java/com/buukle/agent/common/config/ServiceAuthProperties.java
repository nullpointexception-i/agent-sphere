package com.buukle.agent.common.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "buukle.agent.service-auth")
public class ServiceAuthProperties {
    private static final long DEFAULT_CLOCK_SKEW_SECONDS = 60;

    private long clockSkewSeconds = DEFAULT_CLOCK_SKEW_SECONDS;
    private String legacyIntrospectionClient;
    private List<String> protectedCompletionsPrefixes = List.of();
    private Map<String, Client> clients = Map.of();

    public Client client(String name) {
        return name == null ? null : clients.get(name);
    }

    @Getter
    @Setter
    public static class Client {
        private String serviceToken;
        private String tokenDigest;
        private Long introspectionTenantId;
        private String hmacSecret;
        private boolean introspection;
        private boolean loopbackOnly;
        private String fixedActor;
        private CompletionAccess completions;
    }

    @Getter
    @Setter
    public static class CompletionAccess {
        private Long tenantId;
        private String code;
        private String subject;
        private List<String> actorRoles = List.of();
        private List<Grant> grants = List.of();
    }

    @Getter
    @Setter
    public static class Grant {
        private String businessType;
        private boolean enabled = true;
        private Map<String, List<String>> exactInput = Map.of();
    }
}
