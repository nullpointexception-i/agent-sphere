package com.buukle.agent.application.dtvo;

import java.io.Serializable;

/** Training session handle for an application scene. */
public record ApplicationTrainingSessionVO(
        Long sessionId,
        Long sceneId,
        Long instanceId,
        Long modelRouteId,
        String status) implements Serializable {
}
