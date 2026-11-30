package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class CapabilityVO implements Serializable {
    private Long id;
    private String capabilityType;
    private Long capabilityId;
    /** Logical key for device-provided tools (shell / computer / media). */
    private String capabilityKey;
    private String status;
}
