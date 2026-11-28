package com.buukle.agent.common.localtool;

import lombok.Data;

import java.io.Serializable;

/** A registered local tool as exposed to the backend tool resolver. */
@Data
public class LocalToolVO implements Serializable {

    private Long id;
    private Long runtimeId;
    private String name;
    private String displayName;
    private String description;
    private String version;
    /** READ / WRITE / CRITICAL. */
    private String risk;
    private boolean enabled;
    private boolean async;
    /** JSON object text. */
    private String inputSchema;
    /** JSON object text. */
    private String outputSchema;
    /** JSON object text. */
    private String requirements;
    private Integer maxTimeoutSec;
}
