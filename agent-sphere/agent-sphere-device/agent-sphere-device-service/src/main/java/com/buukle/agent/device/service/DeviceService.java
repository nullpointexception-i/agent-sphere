package com.buukle.agent.device.service;

import com.buukle.agent.device.dtvo.dto.DeviceHeartbeatDTO;
import com.buukle.agent.device.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import com.buukle.agent.device.dtvo.vo.DeviceVO;
import com.buukle.agent.device.dtvo.vo.RegisteredDeviceVO;

import java.util.List;

/** Device identity, presence and registration. */
public interface DeviceService {

    RegisteredDeviceVO register(RegisterDesktopDeviceDTO dto);

    DeviceVO heartbeat(Long deviceId, DeviceHeartbeatDTO dto);

    List<DeviceVO> list();

    DeviceVO get(Long deviceId);

    DeviceVO updateToolAuthorization(Long deviceId, DeviceToolAuthorization authorization);
}
