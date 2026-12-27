package com.buukle.agent.tasks.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.constant.SessionTypeCodes;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.security.SessionAccessPolicy;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationInputVO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationLogVO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;
import com.buukle.agent.tasks.repository.AgentTaskAutomationLogMapper;
import com.buukle.agent.tasks.repository.AgentTaskAutomationMapper;
import com.buukle.agent.tasks.service.TaskAutomationService;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/** Persistence and lifecycle management for periodic task automations. */
@Service
@RequiredArgsConstructor
public class TaskAutomationServiceImpl implements TaskAutomationService {

    private final AgentTaskAutomationMapper automationMapper;
    private final AgentTaskAutomationLogMapper logMapper;
    private final SessionSpi sessionSpi;
    private final TaskAutomationSettings settings;
    private final TaskAutomationNextFire nextFire;
    private final TaskAutomationTerminalLogWriter terminalLogWriter;

    @Override
    @Transactional
    public TaskAutomationVO create(Long sessionId, CreateTaskAutomationDTO dto) {
        if (dto == null) {
            throw invalid("automation body is required");
        }
        SessionVO session = requireWritableSession(sessionId);
        String username = requireUsername();
        String prompt = normalizePrompt(dto.getPrompt());
        String cron = normalizeCron(dto.getCron());
        String timezone = nextFire.normalizeTimezone(dto.getTimezone());
        String name = normalizeName(dto.getName(), prompt);
        Integer maxRuns = dto.getMaxRuns();
        if (maxRuns != null && maxRuns < 1) {
            throw invalid("maxRuns must be >= 1");
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime endAt = dto.getEndAt();
        validateEndAt(endAt, now);
        nextFire.validateCron(cron, timezone, settings.getMinIntervalSeconds());
        LocalDateTime firstFire = nextFire.next(cron, timezone, now);
        if (firstFire == null) {
            throw invalid("cron expression has no next fire time");
        }
        if (endAt != null && firstFire.isAfter(endAt)) {
            throw invalid("next fire time is after endAt");
        }
        Long tenantId = session.getTenantId() != null ? session.getTenantId() : TenantContext.get();
        requireQuota(sessionId, tenantId, username);

        AgentTaskAutomation automation = new AgentTaskAutomation();
        automation.setTenantId(tenantId == null ? 0L : tenantId);
        automation.setSessionId(sessionId);
        automation.setInstanceId(session.getAgentInstanceId());
        automation.setName(name);
        automation.setPrompt(prompt);
        automation.setCron(cron);
        automation.setTimezone(timezone);
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        automation.setMisfirePolicy(TaskAutomationConstants.MISFIRE_SKIP);
        automation.setBlockPolicy(TaskAutomationConstants.BLOCK_SKIP);
        automation.setMaxRuns(maxRuns);
        automation.setFireCount(0);
        automation.setEndAt(endAt);
        automation.setNextFireAt(firstFire);
        automation.setConsecutiveFailures(0);
        automation.setCreatedBy(username);
        automation.setUpdatedBy(username);
        automationMapper.insert(automation);
        return toVO(automation);
    }

    @Override
    public List<TaskAutomationVO> list(Long sessionId, String status) {
        String username = requireUsername();
        Long tenantId = TenantScopeHolder.currentTenantId();
        LambdaQueryWrapper<AgentTaskAutomation> query = new LambdaQueryWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getCreatedBy, username)
                .eq(tenantId != null, AgentTaskAutomation::getTenantId, tenantId)
                .orderByDesc(AgentTaskAutomation::getCreatedAt);
        if (sessionId != null) {
            query.eq(AgentTaskAutomation::getSessionId, sessionId);
        }
        if (StringUtils.hasText(status)) {
            query.eq(AgentTaskAutomation::getStatus, status.trim().toUpperCase());
        }
        return automationMapper.selectList(query).stream().map(this::toVO).toList();
    }

    @Override
    public PageResult<TaskAutomationVO> page(Long sessionId, String status, Long instanceId,
                                             String keyword, int page, int size) {
        String username = requireUsername();
        Long tenantId = TenantScopeHolder.currentTenantId();
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        LambdaQueryWrapper<AgentTaskAutomation> query = new LambdaQueryWrapper<AgentTaskAutomation>()
                .eq(AgentTaskAutomation::getCreatedBy, username)
                .eq(tenantId != null, AgentTaskAutomation::getTenantId, tenantId)
                .eq(sessionId != null, AgentTaskAutomation::getSessionId, sessionId)
                .eq(instanceId != null, AgentTaskAutomation::getInstanceId, instanceId)
                .eq(StringUtils.hasText(status), AgentTaskAutomation::getStatus,
                        StringUtils.hasText(status) ? status.trim().toUpperCase() : null)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(AgentTaskAutomation::getName, keyword)
                        .or()
                        .like(AgentTaskAutomation::getPrompt, keyword))
                .orderByDesc(AgentTaskAutomation::getCreatedAt)
                .orderByDesc(AgentTaskAutomation::getId);
        Page<AgentTaskAutomation> result = automationMapper.selectPage(
                new Page<>(safePage, safeSize), query);
        List<TaskAutomationVO> records = result.getRecords().stream().map(this::toVO).toList();
        return PageResult.of(records, result.getTotal(), safePage, safeSize);
    }

    @Override
    public TaskAutomationVO get(Long automationId) {
        return toVO(requireOwnedAutomation(automationId, null));
    }

    @Override
    @Transactional
    public TaskAutomationVO update(Long sessionId, Long automationId, UpdateTaskAutomationDTO dto) {
        if (dto == null) {
            throw invalid("automation body is required");
        }
        AgentTaskAutomation automation = requireOwnedAutomation(automationId, sessionId);
        if (!TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())
                && !TaskAutomationConstants.STATUS_PAUSED.equals(automation.getStatus())) {
            throw invalid("only ACTIVE or PAUSED automations can be edited");
        }
        if (dto.getName() != null) {
            if (!StringUtils.hasText(dto.getName())) {
                throw invalid("name can't be blank");
            }
            automation.setName(limit(dto.getName().trim(), TaskAutomationConstants.MAX_NAME_LENGTH));
        }
        if (dto.getPrompt() != null) {
            automation.setPrompt(normalizePrompt(dto.getPrompt()));
        }
        if (dto.getCron() != null) {
            automation.setCron(normalizeCron(dto.getCron()));
        }
        if (dto.getTimezone() != null) {
            automation.setTimezone(nextFire.normalizeTimezone(dto.getTimezone()));
        }
        if (Boolean.TRUE.equals(dto.getClearMaxRuns())) {
            automation.setMaxRuns(null);
        } else if (dto.getMaxRuns() != null) {
            if (dto.getMaxRuns() < 1) {
                throw invalid("maxRuns must be >= 1");
            }
            automation.setMaxRuns(dto.getMaxRuns());
        }
        if (Boolean.TRUE.equals(dto.getClearEndAt())) {
            automation.setEndAt(null);
        } else if (dto.getEndAt() != null) {
            automation.setEndAt(dto.getEndAt());
        }
        LocalDateTime now = LocalDateTime.now();
        validateEndAt(automation.getEndAt(), now);
        nextFire.validateCron(automation.getCron(), automation.getTimezone(),
                settings.getMinIntervalSeconds());
        if (TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
            LocalDateTime firstFire = nextFire.next(automation.getCron(), automation.getTimezone(), now);
            if (firstFire == null) {
                throw invalid("cron expression has no next fire time");
            }
            if (automation.getEndAt() != null && firstFire.isAfter(automation.getEndAt())) {
                throw invalid("next fire time is after endAt");
            }
            automation.setNextFireAt(firstFire);
        } else {
            automation.setNextFireAt(null);
        }
        automation.setUpdatedBy(requireUsername());
        automationMapper.updateById(automation);
        return toVO(automation);
    }

    @Override
    @Transactional
    public TaskAutomationVO pause(Long sessionId, Long automationId) {
        AgentTaskAutomation automation = requireOwnedAutomation(automationId, sessionId);
        if (TaskAutomationConstants.STATUS_PAUSED.equals(automation.getStatus())) {
            return toVO(automation);
        }
        if (!TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
            throw invalid("only ACTIVE automation can be paused");
        }
        automation.setStatus(TaskAutomationConstants.STATUS_PAUSED);
        automation.setNextFireAt(null);
        automation.setUpdatedBy(requireUsername());
        automationMapper.updateById(automation);
        return toVO(automation);
    }

    @Override
    @Transactional
    public TaskAutomationVO resume(Long sessionId, Long automationId) {
        AgentTaskAutomation automation = requireOwnedAutomation(automationId, sessionId);
        if (TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
            return toVO(automation);
        }
        if (!TaskAutomationConstants.STATUS_PAUSED.equals(automation.getStatus())) {
            throw invalid("only PAUSED automation can be resumed");
        }
        LocalDateTime now = LocalDateTime.now();
        validateEndAt(automation.getEndAt(), now);
        nextFire.validateCron(automation.getCron(), automation.getTimezone(),
                settings.getMinIntervalSeconds());
        LocalDateTime firstFire = nextFire.next(automation.getCron(), automation.getTimezone(), now);
        if (firstFire == null) {
            throw invalid("cron expression has no next fire time");
        }
        if (automation.getEndAt() != null && firstFire.isAfter(automation.getEndAt())) {
            throw invalid("next fire time is after endAt");
        }
        automation.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        automation.setNextFireAt(firstFire);
        automation.setConsecutiveFailures(0);
        automation.setLastError(null);
        automation.setUpdatedBy(requireUsername());
        automationMapper.updateById(automation);
        return toVO(automation);
    }

    @Override
    @Transactional
    public TaskAutomationVO cancel(Long sessionId, Long automationId) {
        AgentTaskAutomation automation = requireOwnedAutomation(automationId, sessionId);
        if (TaskAutomationConstants.STATUS_CANCELLED.equals(automation.getStatus())) {
            return toVO(automation);
        }
        if (TaskAutomationConstants.STATUS_COMPLETED.equals(automation.getStatus())) {
            throw invalid("completed automation cannot be cancelled");
        }
        automation.setStatus(TaskAutomationConstants.STATUS_CANCELLED);
        automation.setNextFireAt(null);
        automation.setUpdatedBy(requireUsername());
        automationMapper.updateById(automation);
        return toVO(automation);
    }

    @Override
    public List<TaskAutomationLogVO> listLogs(Long automationId, int limit) {
        AgentTaskAutomation automation = requireOwnedAutomation(automationId, null);
        int safeLimit = limit <= 0 ? settings.getLogLimit()
                : Math.min(limit, settings.getLogLimit());
        List<AgentTaskAutomationLog> logs = logMapper.selectList(
                new LambdaQueryWrapper<AgentTaskAutomationLog>()
                        .eq(AgentTaskAutomationLog::getAutomationId, automationId)
                        .orderByDesc(AgentTaskAutomationLog::getCreatedAt)
                        .last("LIMIT " + safeLimit));
        for (AgentTaskAutomationLog log : logs) {
            terminalLogWriter.reconcile(automation, log);
        }
        return logs.stream().map(this::toLogVO).toList();
    }

    @Override
    public List<LocalDateTime> previewNextFires(String cron, String timezone, int count) {
        String normalizedCron = normalizeCron(cron);
        String normalizedZone = nextFire.normalizeTimezone(timezone);
        nextFire.validateCron(normalizedCron, normalizedZone, settings.getMinIntervalSeconds());
        return nextFire.preview(normalizedCron, normalizedZone, LocalDateTime.now(), count);
    }

    private SessionVO requireWritableSession(Long sessionId) {
        if (sessionId == null) {
            throw invalid("sessionId is required");
        }
        String username = requireUsername();
        SessionVO session = sessionSpi.getSession(sessionId);
        if (session == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Session not found");
        }
        Long tenantId = TenantScopeHolder.currentTenantId();
        if (tenantId != null && session.getTenantId() != null
                && !Objects.equals(tenantId, session.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Session not found");
        }
        if (!SessionAccessPolicy.canWrite(session.getTenantId(), session.getCreatedBy(),
                session.getSessionType(), session.getParentSessionId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "You do not own this session");
        }
        if (!username.equals(session.getCreatedBy()) && !AuthContext.isSuperAdmin()) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "You do not own this session");
        }
        String type = session.getSessionType();
        if (type != null && !SessionTypeCodes.CONSOLE.equals(type)
                && !SessionTypeCodes.WIDGET.equals(type)) {
            throw invalid("automations are only supported in console or widget sessions");
        }
        if (session.getAgentInstanceId() == null) {
            throw invalid("session has no bound agent instance");
        }
        return session;
    }

    private AgentTaskAutomation requireOwnedAutomation(Long automationId, Long sessionId) {
        if (automationId == null) {
            throw invalid("automationId is required");
        }
        String username = requireUsername();
        AgentTaskAutomation automation = automationMapper.selectById(automationId);
        if (automation == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Automation not found");
        }
        Long tenantId = TenantScopeHolder.currentTenantId();
        if (tenantId != null && automation.getTenantId() != null
                && !Objects.equals(tenantId, automation.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Automation not found");
        }
        if (!AuthContext.isSuperAdmin() && !Objects.equals(username, automation.getCreatedBy())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "You do not own this automation");
        }
        if (sessionId != null && !Objects.equals(sessionId, automation.getSessionId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Automation does not belong to this session");
        }
        return automation;
    }

    private void requireQuota(Long sessionId, Long tenantId, String username) {
        long sessionCount = automationMapper.selectCount(
                new LambdaQueryWrapper<AgentTaskAutomation>()
                        .eq(AgentTaskAutomation::getSessionId, sessionId)
                        .in(AgentTaskAutomation::getStatus,
                                TaskAutomationConstants.STATUS_ACTIVE,
                                TaskAutomationConstants.STATUS_PAUSED));
        if (sessionCount >= settings.getMaxPerSession()) {
            throw invalid("automation limit reached for this session: "
                    + settings.getMaxPerSession());
        }
        LambdaQueryWrapper<AgentTaskAutomation> userQuery =
                new LambdaQueryWrapper<AgentTaskAutomation>()
                        .eq(AgentTaskAutomation::getCreatedBy, username)
                        .in(AgentTaskAutomation::getStatus,
                                TaskAutomationConstants.STATUS_ACTIVE,
                                TaskAutomationConstants.STATUS_PAUSED);
        if (tenantId != null) {
            userQuery.eq(AgentTaskAutomation::getTenantId, tenantId);
        }
        if (automationMapper.selectCount(userQuery) >= settings.getMaxPerUser()) {
            throw invalid("automation limit reached for this user: "
                    + settings.getMaxPerUser());
        }
    }

    private String normalizePrompt(String prompt) {
        if (!StringUtils.hasText(prompt)) {
            throw invalid("prompt can't be blank");
        }
        String trimmed = prompt.trim();
        if (trimmed.length() > settings.getMaxPromptLength()
                || trimmed.length() > TaskAutomationConstants.MAX_PROMPT_LENGTH) {
            throw invalid("prompt is too long: max "
                    + Math.min(settings.getMaxPromptLength(),
                    TaskAutomationConstants.MAX_PROMPT_LENGTH));
        }
        return trimmed;
    }

    private String normalizeCron(String cron) {
        if (!StringUtils.hasText(cron)) {
            throw invalid("cron can't be blank");
        }
        String trimmed = cron.trim();
        if (trimmed.length() > TaskAutomationConstants.MAX_CRON_LENGTH) {
            throw invalid("cron is too long");
        }
        return trimmed;
    }

    private String normalizeName(String name, String prompt) {
        if (StringUtils.hasText(name)) {
            return limit(name.trim(), TaskAutomationConstants.MAX_NAME_LENGTH);
        }
        String derived = prompt.replaceAll("\\s+", " ").trim();
        return limit(derived, TaskAutomationConstants.DEFAULT_NAME_MAX_LENGTH);
    }

    private static String limit(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static void validateEndAt(LocalDateTime endAt, LocalDateTime now) {
        if (endAt != null && !endAt.isAfter(now)) {
            throw invalid("endAt must be in the future");
        }
    }

    private static String requireUsername() {
        String username = AuthContext.getUsername();
        if (!StringUtils.hasText(username)) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return username;
    }

    private static BizException invalid(String message) {
        return new BizException(CommonErrorCode.PARAM_INVALID, message);
    }

    private TaskAutomationVO toVO(AgentTaskAutomation automation) {
        TaskAutomationVO vo = new TaskAutomationVO();
        vo.setId(automation.getId());
        vo.setTenantId(automation.getTenantId());
        vo.setSessionId(automation.getSessionId());
        vo.setInstanceId(automation.getInstanceId());
        vo.setName(automation.getName());
        vo.setPrompt(automation.getPrompt());
        vo.setCron(automation.getCron());
        vo.setTimezone(automation.getTimezone());
        vo.setStatus(automation.getStatus());
        vo.setMisfirePolicy(automation.getMisfirePolicy());
        vo.setBlockPolicy(automation.getBlockPolicy());
        vo.setMaxRuns(automation.getMaxRuns());
        vo.setFireCount(automation.getFireCount());
        vo.setEndAt(automation.getEndAt());
        vo.setNextFireAt(automation.getNextFireAt());
        vo.setLastFireAt(automation.getLastFireAt());
        vo.setLastRunId(automation.getLastRunId());
        vo.setLastError(automation.getLastError());
        vo.setConsecutiveFailures(automation.getConsecutiveFailures());
        vo.setRemark(automation.getRemark());
        vo.setCreatedBy(automation.getCreatedBy());
        vo.setUpdatedBy(automation.getUpdatedBy());
        vo.setCreatedAt(automation.getCreatedAt());
        vo.setUpdatedAt(automation.getUpdatedAt());
        try {
            if (TaskAutomationConstants.STATUS_ACTIVE.equals(automation.getStatus())) {
                vo.setNextFireTimes(new ArrayList<>(nextFire.previewFrom(
                        automation.getCron(), automation.getTimezone(),
                        automation.getNextFireAt(), TaskAutomationConstants.DEFAULT_PREVIEW_COUNT)));
            }
        } catch (Exception ignored) {
            vo.setNextFireTimes(new ArrayList<>());
        }
        return vo;
    }

    private TaskAutomationLogVO toLogVO(AgentTaskAutomationLog log) {
        TaskAutomationLogVO vo = new TaskAutomationLogVO();
        vo.setId(log.getId());
        vo.setAutomationId(log.getAutomationId());
        vo.setSessionId(log.getSessionId());
        vo.setScheduledFireAt(log.getScheduledFireAt());
        vo.setActualFireAt(log.getActualFireAt());
        vo.setStatus(log.getStatus());
        vo.setRunId(log.getRunId());
        vo.setErrorMessage(log.getErrorMessage());
        vo.setDurationMs(log.getDurationMs());
        vo.setInput(parseLogInput(log.getInputJson()));
        vo.setResultText(log.getResultText());
        vo.setCreatedAt(log.getCreatedAt());
        return vo;
    }

    private static TaskAutomationInputVO parseLogInput(String inputJson) {
        if (!StringUtils.hasText(inputJson)) {
            return null;
        }
        return JsonUtils.parse(inputJson, TaskAutomationInputVO.class);
    }
}
