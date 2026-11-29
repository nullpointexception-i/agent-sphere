package com.buukle.agent.application.dtvo;

import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

/**
 * Template applied when provisioning (or repairing) the agent instance of a chat scene.
 *
 * <p>{@code capabilitySpecs} is a JSON array such as
 * {@code [{"type":"mcp","key":"insight"}]}. {@code instanceConfig} carries sampling/request
 * parameters in the same shape as the instance config field. Empty values leave the current
 * instance value untouched.
 */
@Data
public class ApplicationInstanceTemplateDTO implements Serializable {

    @Size(max = 20000, message = "systemPrompt must be <= 20000 chars")
    private String systemPrompt;

    @Size(max = 8000, message = "capabilitySpecs must be <= 8000 chars")
    private String capabilitySpecs;

    @Size(max = 8000, message = "instanceConfig must be <= 8000 chars")
    private String instanceConfig;

    /** Optional existing instance whose prompt/config/capabilities are copied on first provision. */
    private Long templateInstanceId;
}
