package com.buukle.agent.application.dtvo;

import java.io.Serializable;

/** Scene-owned session summary returned to the application scene workspace. */
public record ApplicationSceneSessionVO(
        Long id,
        String title,
        Long sceneId,
        Long agentInstanceId,
        String agentInstanceName,
        String sessionType,
        String status,
        String summary,
        String createdAt,
        String updatedAt,
        Boolean readOnly) implements Serializable {
}
