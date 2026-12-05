package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Device registration result; the desktop keeps both tokens. */
@Data
public class RegisteredDeviceVO implements Serializable {

    private Long deviceId;
    private String deviceName;
    private String deviceToken;
    private Long connectionId;
    private String connectionToken;
    private String connectionKind;
}
