package com.buukle.agent.runtime.kernel.service;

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
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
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
        String callsJson = callsJson(calls);
        approvalSpi.createPending(approvalId, sessionId, runId, callsJson);
        eventPublisher.publishEvent(new RuntimeEventVO(
                ToolApprovalEvent.TOOL_APPROVAL_PENDING,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .approvalId(approvalId)
                        .toolCallsJson(callsJson)
                        .prompt("Tool call requires confirmation").build()));
        return approvalId;
    }

    /** Resolve from the bottom drawer. decisionsJson = [{callId, decision}]. */
    public boolean resolve(Long sessionId, Long runId, String approvalId, String decisionsJson) {
        return resolve(sessionId, runId, approvalId, decisionsJson, null);
    }

    /** Resolve and record who actually approved the batch. */
    public boolean resolve(Long sessionId, Long runId, String approvalId, String decisionsJson,
                           String approvedBy) {
        String approver = approvedBy == null || approvedBy.isBlank() ? "user" : approvedBy;
        ToolApprovalVO approval = approvalSpi.getByApprovalId(approvalId);
        if (approval == null || !ToolApprovalState.PENDING.equals(approval.getStatus())) {
            return false;
        }
        List<Map<String, Object>> rows = parseRows(approval.getToolCallsJson());
        KeyedList<String, ToolApprovalDecision> decisions = parseDecisions(rows, decisionsJson);
        if (decisions == null) {
            return false;
        }
        approvalSpi.resolve(approvalId, decisionsJson, ToolApprovalState.APPROVED, approver);
        for (Map<String, Object> row : rows) {
            if (!pending(row)) {
                continue;
            }
            String callId = String.valueOf(row.getOrDefault("callId", ""));
            ToolApprovalDecision d = decisions.get(callId);
            if (d == null) { d = ToolApprovalDecision.DENY; }
            String toolRef = String.valueOf(row.getOrDefault("toolRef", ""));
            String displayName = String.valueOf(row.getOrDefault("displayName", toolRef));
            if ("null".equals(displayName) || displayName.isBlank()) {
                displayName = toolRef;
            }
            String securityLevel = String.valueOf(row.getOrDefault("securityLevel", "L2"));
            if ("null".equals(securityLevel) || securityLevel.isBlank()) {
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
        for (Map<String, Object> row : parseRows(approval.getToolCallsJson())) {
            String callId = String.valueOf(row.getOrDefault("callId", ""));
            String toolName = String.valueOf(row.getOrDefault("toolName", ""));
            RuntimeTool tool = tools.stream()
                    .filter(t -> toolName.equals(t.getLlmToolName()))
                    .findFirst().orElse(null);
            if (tool == null) {
                continue;
            }
            out.add(new ApprovalCall(
                    new TurnToolCall(callId, toolName,
                            String.valueOf(row.getOrDefault("arguments", "{}"))),
                    tool, pending(row)));
        }
        return out;
    }

    public KeyedList<String, ToolApprovalDecision> decisions(ToolApprovalVO approval) {
        Map<String, ToolApprovalDecision> out = new HashMap<>();
        if (approval == null || approval.getDecisionsJson() == null) {
            return keyed(out);
        }
        try {
            List<Map<String, Object>> rows = JsonUtils.parse(approval.getDecisionsJson(),
                    new TypeReference<List<Map<String, Object>>>() {
                    });
            for (Map<String, Object> row : rows) {
                out.put(String.valueOf(row.getOrDefault("callId", "")),
                        ToolApprovalDecision.from(String.valueOf(row.getOrDefault("decision", "DENY"))));
            }
        } catch (Exception e) {
            log.warn("Failed to parse tool approval decisions: {}", e.getMessage());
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
            approvalSpi.resolve(approval.getApprovalId(), null, ToolApprovalState.DISMISSED, "system");
            publishDismissed(approval.getSessionId(), runId, approval.getApprovalId());
        }
        approvalSpi.dismissByRunId(runId, ToolApprovalState.DISMISSED);
    }

    private static KeyedList<String, ToolApprovalDecision> parseDecisions(
            List<Map<String, Object>> rows, String json) {
        if (json == null || json.isBlank()) return null;
        try {
            List<Map<String, Object>> decisionRows = JsonUtils.parse(json,
                    new TypeReference<List<Map<String, Object>>>() {
                    });
            Map<String, ToolApprovalDecision> out = new HashMap<>();
            for (Map<String, Object> row : decisionRows) {
                String callId = String.valueOf(row.getOrDefault("callId", ""));
                ToolApprovalDecision d = ToolApprovalDecision.from(
                        String.valueOf(row.getOrDefault("decision", "DENY")));
                Map<String, Object> call = rows.stream()
                        .filter(r -> pending(r)
                                && callId.equals(String.valueOf(r.getOrDefault("callId", ""))))
                        .findFirst().orElse(null);
                if (call == null) return null;
                if (!d.allowedFor(ToolApprovalScope.from(
                        String.valueOf(call.getOrDefault("approvalScope", "ONCE"))))) {
                    return null;
                }
                out.put(callId, d);
            }
            for (Map<String, Object> row : rows) {
                if (pending(row)
                        && !out.containsKey(String.valueOf(row.getOrDefault("callId", "")))) {
                    return null;
                }
            }
            return keyed(out);
        } catch (Exception e) {
            return null;
        }
    }

    private static List<Map<String, Object>> parseRows(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return JsonUtils.parse(json, new TypeReference<List<Map<String, Object>>>() {
            });
        } catch (Exception e) {
            return List.of();
        }
    }

    private static boolean pending(Map<String, Object> row) {
        Object value = row.get("pending");
        return value == null || Boolean.parseBoolean(String.valueOf(value));
    }

    private void publishDismissed(Long sessionId, Long runId, String approvalId) {
        eventPublisher.publishEvent(new RuntimeEventVO(
                ToolApprovalEvent.TOOL_APPROVAL_DISMISSED,
                RuntimeEventDataVO.builder()
                        .sessionId(sessionId)
                        .runId(runId)
                        .approvalId(approvalId).build()));
    }

    private static String callsJson(List<ApprovalCall> calls) {
        List<Map<String, Object>> rows = new ArrayList<>();
        for (ApprovalCall c : calls) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("callId", c.call().id());
            row.put("toolRef", c.tool().getToolRef());
            row.put("toolName", c.tool().getLlmToolName());
            row.put("displayName", c.tool().getDisplayName());
            row.put("displayNameEn", c.tool().getDisplayNameEn());
            row.put("securityLevel", c.tool().getSecurityLevel());
            row.put("action", action(c.call().arguments()));
            row.put("arguments", c.call().arguments());
            row.put("approvalScope", ToolApprovalScope.from(c.tool().getApprovalScope()).name());
            row.put("pending", c.pending());
            rows.add(row);
        }
        return JsonUtils.toJson(rows);
    }

    private static String action(String args) {
        try {
            return JsonUtils.getMapper().readTree(args == null ? "{}" : args).path("action").asText("");
        } catch (Exception e) {
            return "";
        }
    }
}
