package com.buukle.agent.superagent.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.common.localtool.LocalToolCallbackDTO;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.superagent.domain.AgentLocalToolRun;
import com.buukle.agent.superagent.repository.AgentLocalToolRunMapper;
import com.buukle.agent.superagent.service.LocalToolRunService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class LocalToolRunServiceImpl implements LocalToolRunService {

    private static final Set<String> TERMINAL = Set.of(
            LocalToolConstants.STATUS_SUCCEEDED,
            LocalToolConstants.STATUS_FAILED,
            LocalToolConstants.STATUS_CANCELLED);

    private final AgentLocalToolRunMapper runMapper;

    @Override
    public AgentLocalToolRun create(Long runtimeId, Long toolId, Long sessionId, Long runId,
                                    String callId, String argumentsJson) {
        AgentLocalToolRun run = new AgentLocalToolRun();
        run.setRuntimeId(runtimeId);
        run.setToolId(toolId);
        run.setSessionId(sessionId);
        run.setRunId(runId);
        run.setCallId(callId);
        run.setStatus(LocalToolConstants.STATUS_QUEUED);
        run.setArguments(argumentsJson);
        run.setProgress(0);
        runMapper.insert(run);
        return run;
    }

    @Override
    public void applyCallback(LocalToolCallbackDTO callback) {
        if (callback == null || callback.getRunId() == null) {
            return;
        }
        AgentLocalToolRun run = runMapper.selectById(callback.getRunId());
        if (run == null) {
            log.warn("Local tool callback for unknown run {}", callback.getRunId());
            return;
        }
        if (callback.getStatus() != null) {
            run.setStatus(callback.getStatus());
        }
        run.setSummary(callback.getSummary());
        run.setResult(callback.getResultJson());
        run.setErrorCode(callback.getErrorCode());
        run.setErrorMessage(callback.getErrorMessage());
        run.setJobId(callback.getJobId());
        if (callback.getProgress() != null) {
            run.setProgress(callback.getProgress());
        }
        if (run.getStartedAt() == null) {
            run.setStartedAt(LocalDateTime.now());
        }
        if (TERMINAL.contains(run.getStatus())) {
            run.setFinishedAt(LocalDateTime.now());
        }
        runMapper.updateById(run);
    }

    @Override
    public void fail(Long runId, String errorCode, String errorMessage) {
        if (runId == null) {
            return;
        }
        AgentLocalToolRun run = runMapper.selectById(runId);
        if (run == null) {
            return;
        }
        run.setStatus(LocalToolConstants.STATUS_FAILED);
        run.setErrorCode(errorCode);
        run.setErrorMessage(errorMessage);
        run.setFinishedAt(LocalDateTime.now());
        runMapper.updateById(run);
    }

    @Override
    public AgentLocalToolRun getByJobId(String jobId) {
        if (jobId == null || jobId.isBlank()) {
            return null;
        }
        return runMapper.selectOne(Wrappers.<AgentLocalToolRun>lambdaQuery()
                .eq(AgentLocalToolRun::getJobId, jobId)
                .last("LIMIT 1"));
    }

    @Override
    public List<AgentLocalToolRun> list(Long sessionId, Long runtimeId) {
        var query = Wrappers.<AgentLocalToolRun>lambdaQuery()
                .orderByDesc(AgentLocalToolRun::getId)
                .last("LIMIT 100");
        if (sessionId != null) {
            query.eq(AgentLocalToolRun::getSessionId, sessionId);
        }
        if (runtimeId != null) {
            query.eq(AgentLocalToolRun::getRuntimeId, runtimeId);
        }
        return runMapper.selectList(query);
    }

    @Override
    public AgentLocalToolRun get(Long id) {
        return id == null ? null : runMapper.selectById(id);
    }

    @Override
    public void cancel(Long id) {
        AgentLocalToolRun run = get(id);
        if (run == null) {
            return;
        }
        if (TERMINAL.contains(run.getStatus())) {
            return;
        }
        run.setStatus(LocalToolConstants.STATUS_CANCELLED);
        run.setFinishedAt(LocalDateTime.now());
        runMapper.updateById(run);
    }
}
