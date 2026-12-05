package com.buukle.agent.device.dtvo.dto;

import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.io.Serializable;

/** Change the device-level local tool authorization policy. */
@Data
public class UpdateDeviceToolAuthorizationDTO implements Serializable {

    @NotNull
    private DeviceToolAuthorization toolAuthorization;
}
