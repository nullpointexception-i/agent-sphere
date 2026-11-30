package com.buukle.agent.superagent.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

/** Auto-register the desktop device on login; no manual runtime creation. */
@Data
public class RegisterDesktopDeviceDTO implements Serializable {

    @NotBlank
    @Size(max = 64)
    private String deviceKey;

    @Size(max = 128)
    private String name;

    @Size(max = 32)
    private String os;

    @Size(max = 32)
    private String arch;

    @Size(max = 32)
    private String appVersion;
}
