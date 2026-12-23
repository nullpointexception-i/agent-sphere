package com.buukle.agent.instance.spi;

public record SceneTrainingMessageCommand(
        String message,
        String runMode,
        Long modelRouteId,
        String reasoningEffort) {
}
