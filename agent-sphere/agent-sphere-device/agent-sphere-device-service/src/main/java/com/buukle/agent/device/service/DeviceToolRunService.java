package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.device.domain.AgentDeviceToolRun;

import java.util.List;

/** Persistence and lifecycle for local tool executions. */
public interface DeviceToolRunService {

    AgentDeviceToolRun create(Long connectionId, Long deviceId, Long toolId, Long sessionId, Long runId,
                             String callId, String argumentsJson);

    void applyCallback(LocalToolCallbackDTO callback);

    void fail(Long runId, String errorCode, String errorMessage);

    AgentDeviceToolRun getByJobId(String jobId);

    AgentDeviceToolRun get(Long id);

    void cancel(Long id);

    List<AgentDeviceToolRun> list(Long sessionId, Long connectionId);
}
