package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.common.constant.ToolApprovalDecision;
import com.buukle.agent.common.constant.ToolApprovalScope;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.ToolApprovalGrantSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.runtime.kernel.contract.TurnToolCall;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.port.vo.ToolApprovalEvent;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import java.util.Map;
import java.util.UUID;

/**
 * L2 tool approval: bottom drawer + multi-tool tabs.
 *
 * <p>Approval no longer blocks the SessionRunner thread: after the approval record is created, the run enters AWAITING_USER and exits the loop;
 * once the user submits, RuntimeOrchestrator wakes the run again and SessionRunner directly executes the approved call.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ToolApprovalService {

    private final ToolApprovalSpi approvalSpi;
    private final ToolApprovalGrantSpi grantSpi;
    private final ApplicationEventPublisher eventPublisher;

    public record ApprovalCall(TurnToolCall call, RuntimeTool tool, boolean pending) {
        public ApprovalCall(TurnToolCall call, RuntimeTool tool) {
            this(call, tool, false);
        }
    }

    /** Creates a pending approval batch and returns its id. */
    public String createPending(Long sessionId, Long runId, List<ApprovalCall> calls) {
        if (calls == null || calls.isEmpty()) {
            return null;
        }
        String approvalId = UUID.randomUUID().toString().substring(0, 12);
        List<ApprovalToolCallDTO> toolCalls = calls.stream()
                .map(ToolApprovalService::toToolCall)
                .toList();
        approvalSpi.createPending(approvalId, sessionId, runId, toolCalls);
        eventPublisher.publishEvent(new RuntimeEventVO(
                ToolApprovalEvent.TOOL_APPROVAL_PENDING,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .approvalId(approvalId)
                        .toolCalls(toolCalls)
                        .prompt("Tool call requires confirmation").build()));
        return approvalId;
    }

    private static ApprovalToolCallDTO toToolCall(ApprovalCall call) {
        RuntimeTool tool = call.tool();
        return new ApprovalToolCallDTO(
                call.call().id(),
                tool.getToolRef(),
                tool.getLlmToolName(),
                tool.getDisplayName(),
                tool.getDisplayNameEn(),
                tool.getSecurityLevel(),
                action(call.call().arguments()),
                call.call().arguments(),
                ToolApprovalScope.from(tool.getApprovalScope()),
                call.pending());
    }

    /** Resolve from the bottom drawer. */
    public boolean resolve(Long sessionId, Long runId, String approvalId,
                           List<com.buukle.agent.common.approval.ApprovalDecisionDTO> decisions) {
        return resolve(sessionId, runId, approvalId, decisions, null);
    }

    /** Resolve and record who actually approved the batch. */
    public boolean resolve(Long sessionId, Long runId, String approvalId,
                           List<com.buukle.agent.common.approval.ApprovalDecisionDTO> decisions,
                           String approvedBy) {
        String approver = approvedBy == null || approvedBy.isBlank() ? "user" : approvedBy;
        ToolApprovalVO approval = approvalSpi.getByApprovalId(approvalId);
        if (approval == null || !ToolApprovalState.PENDING.equals(approval.getStatus())) {
            return false;
        }
        List<ApprovalToolCallDTO> toolCalls = approval.getToolCalls() == null
                ? List.of() : approval.getToolCalls();
        KeyedList<String, ToolApprovalDecision> resolved = parseDecisions(toolCalls, decisions);
        if (resolved == null) {
            return false;
        }
        if (!approvalSpi.resolve(approvalId, decisions, ToolApprovalState.APPROVED, approver)) {
            return false;
        }
        for (ApprovalToolCallDTO call : toolCalls) {
            if (!call.countsAsPending()) {
                continue;
            }
            String callId = call.callId();
            ToolApprovalDecision d = resolved.get(callId);
            if (d == null) { d = ToolApprovalDecision.DENY; }
            String toolRef = call.toolRef();
            String displayName = call.displayName();
            if (displayName == null || displayName.isBlank()) {
                displayName = toolRef;
            }
            String securityLevel = call.securityLevel();
            if (securityLevel == null || securityLevel.isBlank()) {
                securityLevel = "L2";
            }
            if (d == ToolApprovalDecision.DENY) {
                grantSpi.deny(sessionId, runId, toolRef, approver);
            } else if (d == ToolApprovalDecision.ALLOW_SESSION) {
                grantSpi.grant(sessionId, runId, toolRef, displayName, securityLevel,
                        ToolApprovalScope.SESSION.name(), approver);
            } else if (d == ToolApprovalDecision.ALLOW_RUN) {
                grantSpi.grant(sessionId, runId, toolRef, displayName, securityLevel,
                        ToolApprovalScope.RUN.name(), approver);
            }
        }
        eventPublisher.publishEvent(new RuntimeEventVO(
                ToolApprovalEvent.TOOL_APPROVAL_RESPONDED,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .approvalId(approvalId).build()));
        return true;
    }

    public ToolApprovalVO getPending(Long sessionId) {
        return approvalSpi.getPending(sessionId);
    }

    public ToolApprovalVO getByApprovalId(String approvalId) {
        return approvalSpi.getByApprovalId(approvalId);
    }

    public ToolApprovalVO findResumable(Long runId) {
        return approvalSpi.findResumableByRunId(runId);
    }

    public List<ApprovalCall> calls(ToolApprovalVO approval, List<RuntimeTool> tools) {
        List<ApprovalCall> out = new ArrayList<>();
        List<ApprovalToolCallDTO> toolCalls = approval.getToolCalls() == null
                ? List.of() : approval.getToolCalls();
        for (ApprovalToolCallDTO call : toolCalls) {
            RuntimeTool tool = tools.stream()
                    .filter(t -> call.toolName() != null
                            && call.toolName().equals(t.getLlmToolName()))
                    .findFirst().orElse(null);
            if (tool == null) {
                continue;
            }
            out.add(new ApprovalCall(
                    new TurnToolCall(call.callId(), call.toolName(),
                            call.arguments() == null ? "{}" : call.arguments()),
                    tool, call.countsAsPending()));
        }
        return out;
    }

    public KeyedList<String, ToolApprovalDecision> decisions(ToolApprovalVO approval) {
        Map<String, ToolApprovalDecision> out = new HashMap<>();
        if (approval == null || approval.getDecisions() == null) {
            return keyed(out);
        }
        for (var row : approval.getDecisions()) {
            out.put(row.callId(), row.decisionEnum());
        }
        return keyed(out);
    }

    private static KeyedList<String, ToolApprovalDecision> keyed(Map<String, ToolApprovalDecision> source) {
        List<KeyedValue<String, ToolApprovalDecision>> entries = new java.util.ArrayList<>();
        for (Map.Entry<String, ToolApprovalDecision> entry : source.entrySet()) {
            entries.add(new KeyedValue<>(entry.getKey(), entry.getValue()));
        }
        return KeyedList.fromEntries(entries);
    }

    public void consume(String approvalId) {
        approvalSpi.consume(approvalId);
    }

    public void cancelByRunId(Long runId) {
        if (runId == null) return;
        List<ToolApprovalVO> pending = approvalSpi.listPendingByRunId(runId);
        for (ToolApprovalVO approval : pending) {
            approvalSpi.resolve(approval.getApprovalId(), List.of(), ToolApprovalState.DISMISSED, "system");
            publishDismissed(approval.getSessionId(), runId, approval.getApprovalId());
        }
        approvalSpi.dismissByRunId(runId, ToolApprovalState.DISMISSED);
    }

    private static KeyedList<String, ToolApprovalDecision> parseDecisions(
            List<ApprovalToolCallDTO> calls,
            List<ApprovalDecisionDTO> decisions) {
        if (decisions == null || decisions.isEmpty()) return null;
        Map<String, ApprovalToolCallDTO> byId = new HashMap<>();
        for (ApprovalToolCallDTO call : calls) {
            if (call.callId() != null) {
                byId.putIfAbsent(call.callId(), call);
            }
        }
        Map<String, ToolApprovalDecision> out = new HashMap<>();
        for (ApprovalDecisionDTO decision : decisions) {
            String callId = decision.callId();
            if (callId == null || callId.isBlank()) return null;
            ApprovalToolCallDTO call = byId.get(callId);
            if (call == null) return null;
            // A decision for an already-allowed call is a harmless no-op; old clients may
            // still echo it. Only pending calls participate in validation/granting.
            if (!call.countsAsPending()) {
                continue;
            }
            ToolApprovalScope scope = call.approvalScope() == null
                    ? ToolApprovalScope.ONCE : call.approvalScope();
            if (!decision.decisionEnum().allowedFor(scope)) {
                return null;
            }
            out.put(callId, decision.decisionEnum());
        }
        for (ApprovalToolCallDTO call : calls) {
            if (call.countsAsPending() && !out.containsKey(call.callId())) {
                return null;
            }
        }
        return keyed(out);
    }

    private void publishDismissed(Long sessionId, Long runId, String approvalId) {
        eventPublisher.publishEvent(new RuntimeEventVO(
                ToolApprovalEvent.TOOL_APPROVAL_DISMISSED,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .approvalId(approvalId).build()));
    }

    private static String action(String args) {
        try {
            return JsonUtils.getMapper().readTree(args == null ? "{}" : args).path("action").asText("");
        } catch (Exception e) {
            return "";
        }
    }
}

