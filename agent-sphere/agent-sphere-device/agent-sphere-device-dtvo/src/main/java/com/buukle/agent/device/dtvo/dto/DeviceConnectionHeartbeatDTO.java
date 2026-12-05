package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Desktop heartbeat; running tasks keep their leases alive. */
@Data
public class DeviceConnectionHeartbeatDTO implements Serializable {

    @Size(max = 32)
    private String appVersion;

    @Size(max = 32)
    private String os;

    @Size(max = 32)
    private String arch;

    /** Device display name; blank keeps the stored name (old clients omit it). */
    @Size(max = 128)
    private String name;

    @Size(max = 32)
    private String driverState;

    @Size(max = 64)
    private String driverVersion;

    @Size(max = 512)
    private String driverMessage;

    private List<Long> runningTaskIds;
}
