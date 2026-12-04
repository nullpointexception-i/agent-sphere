package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

/** Update a device connection name or lifecycle status. */
@Data
public class UpdateDeviceConnectionDTO implements Serializable {

    @Size(max = 128)
    private String name;

    /** ACTIVE or DISABLED. */
    @Size(max = 32)
    private String status;
}
