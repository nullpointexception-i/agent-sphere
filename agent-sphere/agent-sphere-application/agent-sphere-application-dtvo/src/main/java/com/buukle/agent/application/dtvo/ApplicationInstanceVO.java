package com.buukle.agent.application.dtvo;

/** Resolved instance binding of one application chat scene. */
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
        String status) {
}
