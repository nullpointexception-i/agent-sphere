package com.buukle.agent.application.dtvo;

import java.io.Serializable;

/** Eligible agent instance for rebinding an application chat scene. */
public record ApplicationInstanceCandidateVO(
        Long id,
        String name,
        String ownerScope,
        Long modelRouteId,
        String modelName,
        String providerName,
        String status) implements Serializable {
}
