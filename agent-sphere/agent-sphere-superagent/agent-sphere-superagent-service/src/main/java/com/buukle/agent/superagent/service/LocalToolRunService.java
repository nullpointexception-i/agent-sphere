package com.buukle.agent.superagent.service;

import com.buukle.agent.common.localtool.LocalToolCallbackDTO;
import com.buukle.agent.superagent.domain.AgentLocalToolRun;

import java.util.List;

/** Persistence and lifecycle for local tool executions. */
public interface LocalToolRunService {

    AgentLocalToolRun create(Long runtimeId, Long toolId, Long sessionId, Long runId,
                             String callId, String argumentsJson);

    void applyCallback(LocalToolCallbackDTO callback);

    void fail(Long runId, String errorCode, String errorMessage);

    AgentLocalToolRun getByJobId(String jobId);

    AgentLocalToolRun get(Long id);

    void cancel(Long id);

    List<AgentLocalToolRun> list(Long sessionId, Long runtimeId);
}
