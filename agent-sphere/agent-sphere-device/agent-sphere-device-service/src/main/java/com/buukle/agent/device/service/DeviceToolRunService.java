package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.device.domain.AgentDeviceToolRun;

import java.util.List;

/** Persistence and lifecycle for local tool executions. */
public interface DeviceToolRunService {

    AgentDeviceToolRun create(Long connectionId, Long deviceId, Long toolId, Long sessionId, Long runId,
                             String callId, String argumentsJson);

    void applyCallback(LocalToolCallbackDTO callback);

    void fail(Long runId, String errorCode, String errorMessage);

    AgentDeviceToolRun getByJobId(String jobId);

    /** Locate the local run of an agent run + tool call id (used for best-effort remote cancel). */
    AgentDeviceToolRun findByRunAndCallId(Long runId, String callId);

    AgentDeviceToolRun get(Long id);

    void cancel(Long id);

    List<AgentDeviceToolRun> list(Long sessionId, Long connectionId);

    PageResult<AgentDeviceToolRun> page(Long sessionId, Long connectionId, int page, int size);
}
