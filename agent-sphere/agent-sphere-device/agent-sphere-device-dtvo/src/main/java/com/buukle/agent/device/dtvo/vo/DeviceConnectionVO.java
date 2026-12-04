package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

/** Device connection summary for the console and the desktop. */
@Data
public class DeviceConnectionVO implements Serializable {
    private Long id;
    private Long deviceId;
    private String name;
    private String connectionKind;
    private String status;
    private boolean online;
    private String appVersion;
    private String runtimeVersion;
    private String os;
    private String arch;
    private String tokenPrefix;
    private LocalDateTime lastSeenAt;
    private LocalDateTime createdAt;
}
