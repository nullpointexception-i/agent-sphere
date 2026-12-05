package com.buukle.agent.device.dtvo.vo;

import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Device summary: machine presence plus its independent runtime connections. */
@Data
public class DeviceVO implements Serializable {

    private Long id;
    private String name;
    private String os;
    private String arch;
    private String status;
    private boolean online;
    private DeviceToolAuthorization toolAuthorization;
    private LocalDateTime lastSeenAt;
    private LocalDateTime createdAt;
    private List<DeviceConnectionVO> connections = new ArrayList<>();
}
