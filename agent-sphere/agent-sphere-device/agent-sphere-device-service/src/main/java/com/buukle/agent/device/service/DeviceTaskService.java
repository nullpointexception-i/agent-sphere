package com.buukle.agent.device.service;

import com.buukle.agent.device.dtvo.dto.DeviceTaskChunkDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskCompleteDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskFailDTO;
import com.buukle.agent.device.dtvo.vo.DeviceTaskAckVO;
import com.buukle.agent.device.dtvo.vo.DeviceTaskVO;

import java.util.List;

/** Task lifecycle for desktop runtimes. */
public interface DeviceTaskService {

    DeviceTaskAckVO ack(Long connectionId, Long taskId);

    void chunk(Long connectionId, Long taskId, DeviceTaskChunkDTO dto);

    void complete(Long connectionId, Long taskId, DeviceTaskCompleteDTO dto);

    void fail(Long connectionId, Long taskId, DeviceTaskFailDTO dto);

    void cancel(Long connectionId, Long taskId);

    List<DeviceTaskVO> list(Long connectionId, List<String> statuses);
}
