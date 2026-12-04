package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.io.Serializable;

/** Final reply from the desktop driver. */
@Data
public class DeviceTaskCompleteDTO implements Serializable {

    @NotBlank
    private String leaseToken;

    @NotBlank
    private String text;

    private String sessionRef;
}
