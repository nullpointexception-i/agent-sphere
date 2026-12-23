package com.buukle.agent.instance.spi;

public record SceneTrainingSessionCommand(
        Long sceneId,
        Long applicationId,
        Long instanceId,
        Long tenantId,
        Long ownerUserId,
        String ownerUsername,
        String sceneName) {
}
