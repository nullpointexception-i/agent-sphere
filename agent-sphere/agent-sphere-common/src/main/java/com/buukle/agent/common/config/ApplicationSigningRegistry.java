package com.buukle.agent.common.config;

/** Trusted application-management settings for the external service endpoints. */
public interface ApplicationSigningRegistry {
    String MANAGED_PREFIX = "app-signing-";

    ServiceAuthProperties.Client lookup(String serviceName);
}
