package com.buukle.agent.application.dtvo;

import java.util.List;

/** Where an instance is referenced by application scenes. */
public record ApplicationInstanceReferenceVO(
        Long instanceId,
        List<ApplicationReferenceVO> applications) {

    public record ApplicationReferenceVO(
            Long applicationId,
            String applicationName,
            Long sceneId,
            String sceneName) {
    }
}
