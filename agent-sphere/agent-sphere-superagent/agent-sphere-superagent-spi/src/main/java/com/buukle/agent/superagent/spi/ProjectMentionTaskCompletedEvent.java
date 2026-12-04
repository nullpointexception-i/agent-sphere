package com.buukle.agent.superagent.spi;

/** Published after a device connection completed a project mention task. */
public record ProjectMentionTaskCompletedEvent(
        Long tenantId,
        Long taskId,
        Long mentionId,
        Long agentId,
        String agentName,
        String text
) {
}
