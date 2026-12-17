package com.buukle.agent.instance.service.converter;


import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.common.constant.RunMode;
import com.buukle.agent.instance.domain.AgentRun;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.util.json.JsonUtils;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class RunConverter {
    public RunVO toVO(AgentRun run) {
        if (run == null) return null;
        RunVO vo = new RunVO();
        vo.setId(run.getId());
        vo.setSessionId(run.getSessionId());
        vo.setThreadId(run.getThreadId());
        vo.setFinishStatus(run.getFinishStatus());
        vo.setType(run.getType());
        vo.setUserMessage(run.getUserMessage());
        vo.setAssistantReply(run.getAssistantReply());
        vo.setReasoning(run.getReasoning());
        vo.setIntentClassification(run.getIntentClassification());
        vo.setAttachments(parseAttachments(run.getAttachments()));
        vo.setStatus(run.getStatus());
        vo.setRunMode(run.getRunMode());
        vo.setCompletionProtocol(run.getCompletionProtocol());
        vo.setNoClarification(run.getNoClarification());
        vo.setLoopCapped(run.getLoopCapped());
        vo.setLoopCount(run.getLoopCount());
        vo.setLoopLimit(run.getLoopLimit());
        vo.setErrorMessage(run.getErrorMessage());
        vo.setWaitKind(run.getWaitKind());
        vo.setRetryAttempt(run.getRetryAttempt());
        vo.setModelRouteId(run.getModelRouteId());
        vo.setReasoningEffort(run.getReasoningEffort());
        vo.setReasoningBudgetTokens(run.getReasoningBudgetTokens());
        vo.setExecutionPhase(run.getExecutionPhase());
        vo.setExecutionFence(run.getExecutionFence());
        vo.setPromptSource(run.getPromptSource());
        vo.setTenantId(run.getTenantId());
        vo.setCreatedBy(run.getCreatedBy());
        vo.setCreatedAt(run.getCreatedAt() != null ? run.getCreatedAt().toString() : null);
        return vo;
    }

    public AgentRun toDO(CreateRunDTO dto) {
        AgentRun run = new AgentRun();
        run.setSessionId(dto.getSessionId());
        run.setThreadId(dto.getThreadId());
        run.setType(dto.getType());
        run.setUserMessage(dto.getUserMessage());
        run.setAttachments(dto.getAttachments() != null && !dto.getAttachments().isEmpty()
                ? JsonUtils.toJson(dto.getAttachments()) : null);
        run.setStatus(RunStatus.Codes.PENDING);
        run.setRunMode(dto.getRunMode() != null ? dto.getRunMode() : RunMode.WRITE.name());
        // Column is NOT NULL: normalize an absent DTO value to false at creation time.
        run.setNoClarification(Boolean.TRUE.equals(dto.getNoClarification()));
        run.setReasoningEffort(dto.getReasoningEffort());
        run.setPromptSource(dto.getPromptSource() != null && !dto.getPromptSource().isBlank()
                ? dto.getPromptSource() : "USER");
        return run;
    }

    public AgentRun toDO(RunVO vo) {
        AgentRun run = new AgentRun();
        run.setId(vo.getId());
        run.setSessionId(vo.getSessionId());
        run.setThreadId(vo.getThreadId());
        run.setFinishStatus(vo.getFinishStatus());
        run.setType(vo.getType());
        run.setUserMessage(vo.getUserMessage());
        run.setAssistantReply(vo.getAssistantReply());
        run.setReasoning(vo.getReasoning());
        run.setIntentClassification(vo.getIntentClassification());
        run.setAttachments(vo.getAttachments() != null && !vo.getAttachments().isEmpty()
                ? JsonUtils.toJson(vo.getAttachments()) : null);
        run.setStatus(vo.getStatus());
        run.setRunMode(vo.getRunMode());
        run.setCompletionProtocol(vo.getCompletionProtocol());
        // null is intentionally preserved: MyBatis-Plus skips null fields on update,
        // so an older VO cannot silently clear a persisted true.
        run.setNoClarification(vo.getNoClarification());
        run.setLoopCapped(vo.getLoopCapped());
        run.setLoopCount(vo.getLoopCount());
        run.setLoopLimit(vo.getLoopLimit());
        run.setErrorMessage(vo.getErrorMessage());
        run.setWaitKind(vo.getWaitKind());
        run.setRetryAttempt(vo.getRetryAttempt());
        run.setModelRouteId(vo.getModelRouteId());
        run.setReasoningEffort(vo.getReasoningEffort());
        run.setReasoningBudgetTokens(vo.getReasoningBudgetTokens());
        run.setExecutionPhase(vo.getExecutionPhase());
        run.setExecutionFence(vo.getExecutionFence());
        run.setPromptSource(vo.getPromptSource());
        return run;
    }

    private static List<RunAttachment> parseAttachments(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        return JsonUtils.parse(json, new com.fasterxml.jackson.core.type.TypeReference<List<RunAttachment>>() {
        });
    }
}
