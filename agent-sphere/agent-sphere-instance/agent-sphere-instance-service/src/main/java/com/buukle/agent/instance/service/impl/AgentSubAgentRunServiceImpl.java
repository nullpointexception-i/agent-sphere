package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.instance.domain.AgentLlmInteractionRecord;
import com.buukle.agent.instance.domain.AgentSubAgentRun;
import com.buukle.agent.instance.domain.AgentSubAgentRunMessage;
import com.buukle.agent.instance.domain.AgentToolCallRecord;
import com.buukle.agent.instance.dtvo.dto.SubAgentMessageDTO;
import com.buukle.agent.instance.dtvo.enums.SubRunStatus;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.dtvo.vo.SubAgentTimelineItemVO;
import com.buukle.agent.instance.repository.AgentLlmInteractionRecordMapper;
import com.buukle.agent.instance.repository.AgentSubAgentRunMapper;
import com.buukle.agent.instance.repository.AgentSubAgentRunMessageMapper;
import com.buukle.agent.instance.repository.AgentToolCallRecordMapper;
import com.buukle.agent.instance.service.util.ScreenshotRefParser;
import com.buukle.agent.instance.spi.AgentSubAgentRunSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AgentSubAgentRunServiceImpl implements AgentSubAgentRunSpi {

    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    /** Default agent_type value (callers normally pass it explicitly). */
    private static final String DEFAULT_AGENT_TYPE = "AGENT";
    /** Defensive limits aligned with the agent_sub_agent_run column widths. */
    private static final int DISPLAY_NAME_MAX = 200;
    private static final int AGENT_REF_MAX = 100;
    private static final int PARENT_TOOL_CALL_ID_MAX = 100;
    private static final int GROUP_ID_MAX = 64;
    private static final int TASK_KEY_MAX = 100;
    private static final String MESSAGE_STATUS_ACTIVE = "ACTIVE";
    private static final String TRUNCATED_SUFFIX = "...";

    private final AgentSubAgentRunMapper mapper;
    private final AgentSubAgentRunMessageMapper messageMapper;
    private final AgentLlmInteractionRecordMapper interactionMapper;
    private final AgentToolCallRecordMapper toolCallMapper;

    private static String singleLine(String value) {
        return value == null ? "" : value.replaceAll("\\s+", " ").trim();
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return "";
        }
        return value.length() > max ? value.substring(0, max) : value;
    }

    private static AgentSubAgentRunVO toVO(AgentSubAgentRun r) {
        AgentSubAgentRunVO vo = new AgentSubAgentRunVO();
        vo.setId(r.getId());
        vo.setSessionId(r.getSessionId());
        vo.setRunId(r.getRunId());
        vo.setParentRunId(r.getParentRunId());
        vo.setParentToolCallId(r.getParentToolCallId());
        vo.setGroupId(r.getGroupId());
        vo.setTaskKey(r.getTaskKey());
        vo.setAgentType(r.getAgentType());
        vo.setAgentRef(r.getAgentRef());
        vo.setDisplayName(r.getDisplayName());
        vo.setStatus(r.getStatus());
        vo.setResultText(r.getResultText());
        vo.setErrorCategory(r.getErrorCategory());
        vo.setErrorMessage(r.getErrorMessage());
        vo.setDurationMs(r.getDurationMs());
        vo.setTruncated(r.getTruncated());
        if (r.getStartedAt() != null) vo.setStartedAt(r.getStartedAt().format(DTF));
        if (r.getFinishedAt() != null) vo.setFinishedAt(r.getFinishedAt().format(DTF));
        if (r.getCreatedAt() != null) vo.setCreatedAt(r.getCreatedAt().format(DTF));
        return vo;
    }

    @Override
    public AgentSubAgentRunVO start(Long sessionId, Long runId, Long parentRunId, String parentToolCallId,
                                    String agentType, String agentRef, String displayName) {
        return start(sessionId, runId, parentRunId, parentToolCallId, agentType, agentRef, displayName,
                null, null);
    }

    @Override
    public AgentSubAgentRunVO start(Long sessionId, Long runId, Long parentRunId, String parentToolCallId,
                                    String agentType, String agentRef, String displayName,
                                    String groupId, String taskKey) {
        AgentSubAgentRun r = new AgentSubAgentRun();
        r.setSessionId(sessionId);
        r.setRunId(runId);
        r.setParentRunId(parentRunId);
        r.setParentToolCallId(truncate(parentToolCallId, PARENT_TOOL_CALL_ID_MAX));
        r.setGroupId(groupId == null ? null : truncate(groupId, GROUP_ID_MAX));
        r.setTaskKey(taskKey == null ? null : truncate(taskKey, TASK_KEY_MAX));
        r.setAgentType(agentType != null ? agentType : DEFAULT_AGENT_TYPE);
        r.setAgentRef(truncate(agentRef, AGENT_REF_MAX));
        r.setDisplayName(truncate(singleLine(displayName), DISPLAY_NAME_MAX));
        r.setStatus(SubRunStatus.RUNNING.name());
        r.setStartedAt(LocalDateTime.now());
        r.setTruncated(false);
        mapper.insert(r);
        return toVO(r);
    }

    @Override
    public void finish(Long id, String status) {
        finishResult(id, status, null, null, null, null);
    }

    @Override
    public void finishResult(Long id, String status, String resultText, String errorCategory,
                             String errorMessage, Long durationMs) {
        if (id == null) {
            return;
        }
        AgentSubAgentRun update = new AgentSubAgentRun();
        update.setStatus(status);
        update.setFinishedAt(LocalDateTime.now());
        update.setResultText(resultText);
        update.setErrorCategory(errorCategory);
        update.setErrorMessage(errorMessage);
        update.setDurationMs(durationMs);
        update.setTruncated(false);
        mapper.update(update, new LambdaUpdateWrapper<AgentSubAgentRun>()
                .eq(AgentSubAgentRun::getId, id));
    }

    @Override
    public void markRunning(Long id) {
        if (id == null) {
            return;
        }
        mapper.update(null, new LambdaUpdateWrapper<AgentSubAgentRun>()
                .eq(AgentSubAgentRun::getId, id)
                .set(AgentSubAgentRun::getStatus, SubRunStatus.RUNNING.name())
                .set(AgentSubAgentRun::getStartedAt, LocalDateTime.now())
                .set(AgentSubAgentRun::getFinishedAt, null)
                .set(AgentSubAgentRun::getErrorCategory, null)
                .set(AgentSubAgentRun::getErrorMessage, null));
    }

    @Override
    @Transactional
    public void replaceMessages(Long subAgentRunId, List<SubAgentMessageDTO> messages) {
        if (subAgentRunId == null) {
            return;
        }
        messageMapper.delete(new LambdaQueryWrapper<AgentSubAgentRunMessage>()
                .eq(AgentSubAgentRunMessage::getSubAgentRunId, subAgentRunId));
        if (messages == null || messages.isEmpty()) {
            return;
        }
        int seq = 1;
        for (SubAgentMessageDTO message : messages) {
            AgentSubAgentRunMessage row = new AgentSubAgentRunMessage();
            row.setSubAgentRunId(subAgentRunId);
            row.setSeq(seq++);
            row.setRole(message.getRole());
            row.setContent(message.getContent());
            row.setToolCallsPayload(message.getToolCallsPayload());
            row.setToolCallId(message.getToolCallId());
            row.setReasoningContent(message.getReasoningContent());
            row.setStatus(MESSAGE_STATUS_ACTIVE);
            messageMapper.insert(row);
        }
    }

    @Override
    public List<SubAgentMessageDTO> listMessages(Long subAgentRunId) {
        if (subAgentRunId == null) {
            return List.of();
        }
        List<AgentSubAgentRunMessage> rows = messageMapper.selectList(
                new LambdaQueryWrapper<AgentSubAgentRunMessage>()
                        .eq(AgentSubAgentRunMessage::getSubAgentRunId, subAgentRunId)
                        .orderByAsc(AgentSubAgentRunMessage::getSeq));
        List<SubAgentMessageDTO> out = new ArrayList<>(rows.size());
        for (AgentSubAgentRunMessage row : rows) {
            SubAgentMessageDTO dto = new SubAgentMessageDTO();
            dto.setRole(row.getRole());
            dto.setContent(row.getContent());
            dto.setToolCallsPayload(row.getToolCallsPayload());
            dto.setToolCallId(row.getToolCallId());
            dto.setReasoningContent(row.getReasoningContent());
            out.add(dto);
        }
        return out;
    }

    @Override
    public AgentSubAgentRunVO getById(Long id) {
        AgentSubAgentRun r = mapper.selectById(id);
        return r == null ? null : toVO(r);
    }

    @Override
    public List<AgentSubAgentRunVO> listBySession(Long sessionId) {
        return mapper.selectList(new LambdaQueryWrapper<AgentSubAgentRun>()
                        .eq(AgentSubAgentRun::getSessionId, sessionId)
                        .orderByAsc(AgentSubAgentRun::getId))
                .stream().map(AgentSubAgentRunServiceImpl::toVO).toList();
    }

    @Override
    public List<AgentSubAgentRunVO> listByRun(Long runId) {
        return mapper.selectList(new LambdaQueryWrapper<AgentSubAgentRun>()
                        .eq(AgentSubAgentRun::getRunId, runId)
                        .orderByAsc(AgentSubAgentRun::getId))
                .stream().map(AgentSubAgentRunServiceImpl::toVO).toList();
    }

    @Override
    public List<AgentSubAgentRunVO> listByGroup(String groupId) {
        if (groupId == null || groupId.isBlank()) {
            return List.of();
        }
        return mapper.selectList(new LambdaQueryWrapper<AgentSubAgentRun>()
                        .eq(AgentSubAgentRun::getGroupId, groupId)
                        .orderByAsc(AgentSubAgentRun::getId))
                .stream().map(AgentSubAgentRunServiceImpl::toVO).toList();
    }

    @Override
    public List<AgentSubAgentRunVO> listRunningBySession(Long sessionId) {
        return mapper.selectList(new LambdaQueryWrapper<AgentSubAgentRun>()
                        .eq(AgentSubAgentRun::getSessionId, sessionId)
                        .eq(AgentSubAgentRun::getStatus, SubRunStatus.RUNNING.name())
                        .orderByAsc(AgentSubAgentRun::getId))
                .stream().map(AgentSubAgentRunServiceImpl::toVO).toList();
    }

    @Override
    public List<SubAgentTimelineItemVO> timeline(Long subAgentRunId) {
        List<AgentLlmInteractionRecord> interactions = interactionMapper.selectList(
                new LambdaQueryWrapper<AgentLlmInteractionRecord>()
                        .eq(AgentLlmInteractionRecord::getSubAgentRunId, subAgentRunId));
        List<AgentToolCallRecord> toolCalls = toolCallMapper.selectList(
                new LambdaQueryWrapper<AgentToolCallRecord>()
                        .eq(AgentToolCallRecord::getSubAgentRunId, subAgentRunId));

        List<SubAgentTimelineItemVO> items = new ArrayList<>();
        for (AgentLlmInteractionRecord i : interactions) {
            SubAgentTimelineItemVO item = new SubAgentTimelineItemVO();
            item.setActivityType("llm_interaction");
            item.setInteractionId(i.getId());
            item.setInteractionType(i.getInteractionType());
            item.setModelName(i.getModelName());
            item.setReasoning(i.getReasoning());
            item.setReply(i.getReplyContent() != null ? i.getReplyContent() : i.getResponseBody());
            item.setSuccess(i.getSuccess());
            item.setCreatedAt(i.getCreatedAt() != null ? i.getCreatedAt().format(DTF) : null);
            items.add(item);
        }
        for (AgentToolCallRecord t : toolCalls) {
            SubAgentTimelineItemVO item = new SubAgentTimelineItemVO();
            item.setActivityType("tool_call");
            item.setStepId(t.getStepId());
            item.setToolName(t.getToolName());
            item.setDisplayNameCn(t.getDisplayNameCn());
            item.setDisplayNameEn(t.getDisplayNameEn());
            item.setArgumentsJson(t.getArgumentsJson());
            item.setArtifact(t.getArtifact());
            item.setImages(ScreenshotRefParser.extractScreenshotImages(t.getArtifact()));
            item.setToolStatus(t.getStatus());
            item.setToolErrorMessage(t.getErrorMessage());
            item.setCreatedAt(t.getCreatedAt() != null ? t.getCreatedAt().format(DTF) : null);
            items.add(item);
        }
        items.sort(Comparator.comparing(SubAgentTimelineItemVO::getCreatedAt,
                Comparator.nullsLast(Comparator.naturalOrder())));
        return items;
    }
}
