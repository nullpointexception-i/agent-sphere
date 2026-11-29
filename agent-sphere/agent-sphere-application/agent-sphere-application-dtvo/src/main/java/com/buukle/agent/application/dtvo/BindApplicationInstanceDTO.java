package com.buukle.agent.application.dtvo;

import jakarta.validation.constraints.NotNull;

/** Rebind a chat scene to an existing instance. */
public record BindApplicationInstanceDTO(@NotNull Long instanceId) {
}
