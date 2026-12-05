package com.buukle.agent.device.service;

import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.DeviceConnectionHeartbeatDTO;
import com.buukle.agent.device.dtvo.dto.UpdateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.vo.IssuedDeviceConnectionTokenVO;
import com.buukle.agent.device.dtvo.vo.DeviceConnectionVO;

import java.util.List;

/** Desktop runtime registry and presence. */
public interface DeviceConnectionService {

    IssuedDeviceConnectionTokenVO create(CreateDeviceConnectionDTO dto);

    List<DeviceConnectionVO> list();

    List<DeviceConnectionVO> listByDevice(Long deviceId);

    DeviceConnectionVO update(Long id, UpdateDeviceConnectionDTO dto);

    IssuedDeviceConnectionTokenVO rotateToken(Long id);

    void delete(Long id);

    DeviceConnectionVO me(Long connectionId);

    DeviceConnectionVO heartbeat(Long connectionId, DeviceConnectionHeartbeatDTO dto);
}
