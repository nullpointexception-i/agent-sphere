package com.buukle.agent.runtime.kernel.runner.sub;

import com.fasterxml.jackson.databind.JsonNode;

/** Parsed delegate task (single or DAG lane). */
public record DelegateTask(String key, String goal, String agentRef, java.util.List<String> dependsOn,
                           JsonNode args) {
}
