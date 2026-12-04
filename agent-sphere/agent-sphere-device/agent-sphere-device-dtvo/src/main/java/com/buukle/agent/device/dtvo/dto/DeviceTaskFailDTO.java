package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.io.Serializable;

/** Task failure reported by the desktop driver. */
@Data
public class DeviceTaskFailDTO implements Serializable {

    @NotBlank
    private String leaseToken;

    private String errorCode;

    private String errorMessage;
}
