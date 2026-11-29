package com.buukle.agent.application.dtvo;

/**
 * Resolved instance binding of one application chat scene.
 *
 * <p>The template fields are stored on {@code biz_application_instance} and are applied to the
 * agent instance on provisioning or repair.
 */
public record ApplicationInstanceVO(
        Long id,
        Long applicationId,
        Long sceneId,
        String ownerScope,
        Long ownerUserId,
        Long instanceId,
        String instanceName,
        String instanceStatus,
        Long modelRouteId,
        String modelName,
        String providerName,
        String status,
        String systemPrompt,
        String capabilitySpecs,
        String instanceConfig,
        Long templateInstanceId) {
}
