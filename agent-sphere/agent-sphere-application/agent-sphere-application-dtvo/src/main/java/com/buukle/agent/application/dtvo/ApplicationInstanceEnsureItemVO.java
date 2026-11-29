package com.buukle.agent.application.dtvo;

/** One scene processed by the batch instance ensure operation. */
public record ApplicationInstanceEnsureItemVO(
        Long applicationId,
        Long sceneId,
        String status,
        String message) {
}
