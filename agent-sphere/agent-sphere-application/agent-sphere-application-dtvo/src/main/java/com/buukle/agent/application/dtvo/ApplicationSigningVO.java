package com.buukle.agent.application.dtvo;

public record ApplicationSigningVO(
        String serviceName, Long tenantId, boolean enabled,
        boolean credentialsConfigured, boolean encryptionAvailable, long revision) {
}
