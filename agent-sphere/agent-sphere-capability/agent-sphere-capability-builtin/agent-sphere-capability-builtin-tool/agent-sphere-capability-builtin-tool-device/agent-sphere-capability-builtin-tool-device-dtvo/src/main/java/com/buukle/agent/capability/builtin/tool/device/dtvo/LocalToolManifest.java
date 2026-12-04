package com.buukle.agent.capability.builtin.tool.device.dtvo;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Manifest reported by a desktop runtime for one local tool. */
@Data
public class LocalToolManifest implements Serializable {

    /** Internal tool name without the LLM prefix, e.g. {@code shell}. */
    private String name;
    private String version;
    private String displayName;
    private String description;
    /** READ / WRITE / CRITICAL. */
    private String risk;
    private List<String> platforms;
    private JsonNode inputSchema;
    private JsonNode outputSchema;
    private JsonNode requirements;
    private Boolean enabled;
    private Boolean async;
    private Integer maxTimeoutSec;
}
