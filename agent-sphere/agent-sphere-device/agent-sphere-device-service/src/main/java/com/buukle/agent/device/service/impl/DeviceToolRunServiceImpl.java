package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.repository.AgentDeviceToolRunMapper;
import com.buukle.agent.device.service.DeviceToolRunService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceToolRunServiceImpl implements DeviceToolRunService {

    private static final Set<String> TERMINAL = Set.of(
            LocalToolConstants.STATUS_SUCCEEDED,
            LocalToolConstants.STATUS_FAILED,
            LocalToolConstants.STATUS_CANCELLED);
    private static final int MIN_PAGE = 1;
    private static final int MIN_PAGE_SIZE = 1;
    private static final int MAX_PAGE_SIZE = 100;

    private final AgentDeviceToolRunMapper runMapper;

    @Override
    public AgentDeviceToolRun create(Long connectionId, Long deviceId, Long toolId, Long sessionId,
                                    Long runId, String callId, String argumentsJson) {
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setConnectionId(connectionId);
        run.setDeviceId(deviceId);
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
        AgentDeviceToolRun run = runMapper.selectById(callback.getRunId());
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
        AgentDeviceToolRun run = runMapper.selectById(runId);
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
    public AgentDeviceToolRun getByJobId(String jobId) {
        if (jobId == null || jobId.isBlank()) {
            return null;
        }
        return runMapper.selectOne(Wrappers.<AgentDeviceToolRun>lambdaQuery()
                .eq(AgentDeviceToolRun::getJobId, jobId)
                .last("LIMIT 1"));
    }

    @Override
    public AgentDeviceToolRun findByRunAndCallId(Long runId, String callId) {
        if (runId == null || callId == null || callId.isBlank()) {
            return null;
        }
        return runMapper.selectOne(Wrappers.<AgentDeviceToolRun>lambdaQuery()
                .eq(AgentDeviceToolRun::getRunId, runId)
                .eq(AgentDeviceToolRun::getCallId, callId)
                .orderByDesc(AgentDeviceToolRun::getId)
                .last("LIMIT 1"));
    }

    @Override
    public List<AgentDeviceToolRun> list(Long sessionId, Long connectionId) {
        var query = Wrappers.<AgentDeviceToolRun>lambdaQuery()
                .orderByDesc(AgentDeviceToolRun::getId)
                .last("LIMIT 100");
        if (sessionId != null) {
            query.eq(AgentDeviceToolRun::getSessionId, sessionId);
        }
        if (connectionId != null) {
            query.eq(AgentDeviceToolRun::getConnectionId, connectionId);
        }
        return runMapper.selectList(query);
    }

    @Override
    public PageResult<AgentDeviceToolRun> page(Long sessionId, Long connectionId, int page, int size) {
        int safePage = Math.max(page, MIN_PAGE);
        int safeSize = Math.min(Math.max(size, MIN_PAGE_SIZE), MAX_PAGE_SIZE);
        var query = Wrappers.<AgentDeviceToolRun>lambdaQuery()
                .eq(sessionId != null, AgentDeviceToolRun::getSessionId, sessionId)
                .eq(connectionId != null, AgentDeviceToolRun::getConnectionId, connectionId)
                .orderByDesc(AgentDeviceToolRun::getId);
        Page<AgentDeviceToolRun> result = runMapper.selectPage(new Page<>(safePage, safeSize), query);
        List<AgentDeviceToolRun> records = result == null || result.getRecords() == null
                ? List.of() : result.getRecords();
        long total = result == null ? 0L : result.getTotal();
        return PageResult.of(records, total, safePage, safeSize);
    }

    @Override
    public AgentDeviceToolRun get(Long id) {
        return id == null ? null : runMapper.selectById(id);
    }

    @Override
    public void cancel(Long id) {
        AgentDeviceToolRun run = get(id);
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
