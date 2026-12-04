package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Select the desktop device that should execute local tools for a session. */
@Data
public class UpdateSessionDeviceDTO implements Serializable {
    private Long deviceConnectionId;
}
