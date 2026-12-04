package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Issued device-connection token; the plaintext is returned only once. */
@Data
public class IssuedDeviceConnectionTokenVO implements Serializable {
    private Long id;
    private Long deviceId;
    private String name;
    private String connectionKind;
    private String token;
    private String tokenPrefix;
}
