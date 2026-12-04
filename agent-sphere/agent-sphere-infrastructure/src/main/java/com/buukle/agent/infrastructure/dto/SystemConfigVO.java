package com.buukle.agent.infrastructure.dto;

/** Admin system-config row; typed replacement for the previous untyped map payload. */
public record SystemConfigVO(
        String configGroup,
        String configKey,
        String configValue,
        boolean secret,
        String description) {
}

