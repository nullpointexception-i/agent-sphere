package com.buukle.agent.instance.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

@Data
public class CreateInstanceCapabilityDTO implements Serializable {
    @NotNull(message = "instanceId can't be null")
    private Long instanceId;
    @NotBlank(message = "capabilityType can't be blank")
    @Size(min = 1, max = 64)
    private String capabilityType;
    /** Required for non-local capabilities; local tools bind by {@link #capabilityKey}. */
    private Long capabilityId;
    /** Logical key for local tools (shell / computer / media). */
    @Size(max = 64)
    private String capabilityKey;
    @NotBlank
    @Size(min = 1, max = 64)
    private String status;
}
