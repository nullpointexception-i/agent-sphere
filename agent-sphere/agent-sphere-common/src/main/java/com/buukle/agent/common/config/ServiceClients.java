package com.buukle.agent.common.config;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ServiceClients {
    private final ServiceAuthProperties properties;
    private final ApplicationSigningRegistry applications;

    public ServiceAuthProperties.Client lookup(String name) {
        if (name == null || name.isBlank()) return null;
        if (name.startsWith(ApplicationSigningRegistry.MANAGED_PREFIX)) {
            return applications.lookup(name);
        }
        var configured = properties.client(name);
        return configured != null ? configured : applications.lookup(name);
    }
}
