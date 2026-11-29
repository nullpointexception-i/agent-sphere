package com.buukle.agent.application.dtvo;

import java.io.Serializable;

/**
 * Result of provisioning/repairing one scene instance.
 *
 * @param status REPAIRED / SKIPPED / FAILED
 */
public record ApplicationInstanceRepairItemVO(
        Long applicationId,
        Long sceneId,
        Long instanceId,
        String status,
        String message) implements Serializable {
}
