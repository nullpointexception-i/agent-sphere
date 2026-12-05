package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

/** Device-level heartbeat; independent of any runtime connection. */
@Data
public class DeviceHeartbeatDTO implements Serializable {

    @Size(max = 32)
    private String appVersion;

    @Size(max = 32)
    private String os;

    @Size(max = 32)
    private String arch;

    @Size(max = 128)
    private String name;
}
