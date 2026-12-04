package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Task accepted by the desktop runtime. */
@Data
public class DeviceTaskAckVO implements Serializable {
    private DeviceTaskPayloadVO task;
    private String leaseToken;
}
