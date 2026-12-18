package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.common.constant.LlmRoles;
import com.buukle.agent.instance.dtvo.vo.SessionContextVO;
import com.buukle.agent.instance.spi.SessionContextSpi;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessageDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatMessagePartDTO;
import com.buukle.agent.model.dtvo.dto.complete.ToolCallDTO;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Single session-wide model context: one rolling summary plus the recent uncompressed work messages.
 * Runs only append to and compact this context; it is not keyed by run.
 */
@Slf4j
@Component
public class SessionContextService {

    private static final TypeReference<List<ChatMessageDTO>> MESSAGE_LIST_TYPE = new TypeReference<>() {
    };
    private static final int MESSAGE_MAX_CHARS = 16_000;
    private static final int HARD_TRUNCATE_CHARS = 2_000;
    private static final int TAIL_MAX_CHARS = 512_000;
    private static final String IMAGE_OMITTED = "[image omitted from session tail]";
    private static final String MISSING_TOOL_RESULT = "{\"error\":\"tool result unavailable after recovery\"}";

    @Autowired(required = false)
    private SessionContextSpi spi;

    public SessionContextService() {
    }

    public SessionContextService(SessionContextSpi spi) {
        this.spi = spi;
    }

    public void setSpi(SessionContextSpi spi) {
        this.spi = spi;
    }

    public boolean isAvailable() {
        return spi != null;
    }

    public record Snapshot(String summary, List<ChatMessageDTO> tail,
                           int anchorIndex, Long anchorRunId, long version) {
    }

    public Snapshot load(Long sessionId) {
        if (!isAvailable() || sessionId == null) {
            return null;
        }
        SessionContextVO vo = spi.get(sessionId);
        if (vo == null) {
            return null;
        }
        List<ChatMessageDTO> tail = new ArrayList<>();
        if (vo.getTailJson() != null && !vo.getTailJson().isBlank()) {
            try {
                List<ChatMessageDTO> parsed = JsonUtils.parse(vo.getTailJson(), MESSAGE_LIST_TYPE);
                if (parsed != null) {
                    tail.addAll(parsed);
                }
            } catch (Exception e) {
                log.warn("Session context tail unreadable for session {}: {}", sessionId, e.getMessage());
                return null;
            }
        }
        int anchor = vo.getAnchorIndex() == null ? 0 : vo.getAnchorIndex();
        if (!tail.isEmpty()) {
            anchor = Math.max(0, Math.min(anchor, tail.size() - 1));
        } else {
            anchor = 0;
        }
        return new Snapshot(vo.getSummary(), tail, anchor, vo.getAnchorRunId(),
                vo.getVersion() == null ? 0L : vo.getVersion());
    }

    /** Reads the rolling summary shown and used as the session's model context. */
    public String loadSummary(Long sessionId) {
        if (!isAvailable() || sessionId == null) {
            return null;
        }
        SessionContextVO vo = spi.get(sessionId);
        return vo == null ? null : vo.getSummary();
    }

    /**
     * Updates only the rolling summary; the uncompressed tail and anchor stay untouched.
     * Uses CAS against the current version and retries on concurrent updates.
     */
    public boolean updateSummary(Long sessionId, String summary) {
        if (!isAvailable() || sessionId == null || summary == null) {
            return false;
        }
        for (int attempt = 0; attempt < 3; attempt++) {
            SessionContextVO current = spi.get(sessionId);
            if (current == null) {
                current = spi.createIfAbsent(sessionId);
            }
            if (current == null) {
                continue;
            }
            long version = current.getVersion() == null ? 0L : current.getVersion();
            int anchorIndex = current.getAnchorIndex() == null ? 0 : current.getAnchorIndex();
            if (spi.update(sessionId, summary, current.getTailJson(), anchorIndex,
                    current.getAnchorRunId(), version)) {
                return true;
            }
        }
        log.warn("Session context summary CAS update failed for session {} after retries", sessionId);
        return false;
    }

    /** Persists the current uncompressed work conversation (everything after leading system messages). */
    public boolean updateTail(Long sessionId, Long runId, List<ChatMessageDTO> messages,
                              int currentRunStart, String finalAssistantReply) {
        if (!isAvailable() || sessionId == null || runId == null || messages == null || messages.isEmpty()) {
            return false;
        }
        List<ChatMessageDTO> work = new ArrayList<>();
        int anchor = -1;
        for (int i = 0; i < messages.size(); i++) {
            ChatMessageDTO m = messages.get(i);
            if (m == null || LlmRoles.SYSTEM.equals(m.getRole())) {
                continue;
            }
            if (i == currentRunStart) {
                anchor = work.size();
            }
            work.add(m);
        }
        if (work.isEmpty()) {
            return false;
        }
        if (finalAssistantReply != null && !finalAssistantReply.isBlank()) {
            ChatMessageDTO last = work.get(work.size() - 1);
            boolean same = LlmRoles.ASSISTANT.equals(last.getRole())
                    && last.getToolCalls() == null
                    && Objects.equals(last.getContent(), finalAssistantReply);
            if (!same) {
                work.add(new ChatMessageDTO().setRole(LlmRoles.ASSISTANT).setContent(finalAssistantReply));
            }
        }
        if (anchor < 0 || anchor >= work.size()) {
            anchor = Math.max(0, work.size() - 1);
        }
        PreparedTail prepared = prepareTail(work, anchor);
        return casUpdate(sessionId, null, prepared.json(), prepared.anchorIndex(), runId);
    }

    /** Persists a completed compaction (summary + new tail) as the session context. */
    public boolean commitCompaction(Long sessionId, Long runId, String summary,
                                    List<ChatMessageDTO> tail, int anchorIndex) {
        if (!isAvailable() || sessionId == null || tail == null || tail.isEmpty()) {
            return false;
        }
        int anchor = Math.max(0, Math.min(anchorIndex, tail.size() - 1));
        PreparedTail prepared = prepareTail(tail, anchor);
        return casUpdate(sessionId, summary, prepared.json(), prepared.anchorIndex(), runId);
    }

    public String serializeTail(List<ChatMessageDTO> tail, int anchorIndex) {
        if (tail == null || tail.isEmpty()) {
            return "[]";
        }
        int anchor = Math.max(0, Math.min(anchorIndex, tail.size() - 1));
        return prepareTail(tail, anchor).json();
    }

    private record PreparedTail(String json, int anchorIndex) {
    }

    private boolean casUpdate(Long sessionId, String summaryOverride, String tailJson,
                              int anchorIndex, Long runId) {
        for (int attempt = 0; attempt < 3; attempt++) {
            SessionContextVO current = spi.get(sessionId);
            if (current == null) {
                current = spi.createIfAbsent(sessionId);
            }
            if (current == null) {
                continue;
            }
            String summary = summaryOverride != null ? summaryOverride : current.getSummary();
            long version = current.getVersion() == null ? 0L : current.getVersion();
            if (spi.update(sessionId, summary, tailJson, anchorIndex, runId, version)) {
                return true;
            }
        }
        log.warn("Session context CAS update failed for session {} after retries", sessionId);
        return false;
    }

    /** Sanitizes, repairs dangling tool calls and bounds the tail size. */
    private PreparedTail prepareTail(List<ChatMessageDTO> source, int anchorIndex) {
        List<ChatMessageDTO> copy = sanitizedCopy(source);
        copy = normalizeToolPairing(copy);
        int anchor = Math.max(0, Math.min(anchorIndex, copy.size() - 1));
        String json = JsonUtils.toJson(copy);
        if (json == null) {
            json = "[]";
        }
        if (json.length() > TAIL_MAX_CHARS) {
            for (ChatMessageDTO m : copy) {
                if (m.getContent() instanceof String s && s.length() > HARD_TRUNCATE_CHARS) {
                    m.setContent(s.substring(0, HARD_TRUNCATE_CHARS));
                }
            }
            json = JsonUtils.toJson(copy);
        }
        while (json != null && json.length() > TAIL_MAX_CHARS && copy.size() > 1) {
            int removeStart = anchor > 0 ? 0 : 1;
            int removeEnd = groupEnd(copy, removeStart);
            if (removeEnd <= removeStart) {
                break;
            }
            copy.subList(removeStart, removeEnd).clear();
            if (removeStart < anchor) {
                anchor -= (removeEnd - removeStart);
            } else if (anchor >= removeEnd - (removeEnd - removeStart)) {
                anchor = Math.max(0, anchor - (removeEnd - removeStart));
            }
            anchor = Math.max(0, Math.min(anchor, copy.size() - 1));
            json = JsonUtils.toJson(copy);
        }
        if (json == null) {
            json = "[]";
        }
        return new PreparedTail(json, anchor);
    }

    private static int groupEnd(List<ChatMessageDTO> messages, int start) {
        if (start < 0 || start >= messages.size()) {
            return start;
        }
        int end = start + 1;
        ChatMessageDTO first = messages.get(start);
        if (LlmRoles.ASSISTANT.equals(first.getRole())
                && first.getToolCalls() != null && !first.getToolCalls().isEmpty()) {
            while (end < messages.size() && LlmRoles.TOOL.equals(messages.get(end).getRole())) {
                end++;
            }
        }
        return end;
    }

    private static List<ChatMessageDTO> normalizeToolPairing(List<ChatMessageDTO> input) {
        List<ChatMessageDTO> out = new ArrayList<>();
        for (int i = 0; i < input.size(); i++) {
            ChatMessageDTO m = input.get(i);
            out.add(m);
            if (!LlmRoles.ASSISTANT.equals(m.getRole()) || m.getToolCalls() == null || m.getToolCalls().isEmpty()) {
                continue;
            }
            Set<String> expected = new HashSet<>();
            for (ToolCallDTO tc : m.getToolCalls()) {
                if (tc.getId() != null) {
                    expected.add(tc.getId());
                }
            }
            Set<String> found = new HashSet<>();
            int j = i + 1;
            while (j < input.size() && LlmRoles.TOOL.equals(input.get(j).getRole())) {
                ChatMessageDTO tool = input.get(j);
                out.add(tool);
                if (tool.getToolCallId() != null) {
                    found.add(tool.getToolCallId());
                }
                j++;
            }
            for (String id : expected) {
                if (!found.contains(id)) {
                    out.add(new ChatMessageDTO()
                            .setRole(LlmRoles.TOOL)
                            .setToolCallId(id)
                            .setContent(MISSING_TOOL_RESULT));
                }
            }
            i = j - 1;
        }
        return out;
    }

    private static List<ChatMessageDTO> sanitizedCopy(List<ChatMessageDTO> source) {
        List<ChatMessageDTO> copy;
        try {
            copy = JsonUtils.parse(JsonUtils.toJson(source), MESSAGE_LIST_TYPE);
        } catch (Exception e) {
            copy = null;
        }
        if (copy == null) {
            copy = new ArrayList<>();
            for (ChatMessageDTO m : source) {
                copy.add(new ChatMessageDTO()
                        .setRole(m.getRole())
                        .setContent(m.getContent())
                        .setToolCallId(m.getToolCallId())
                        .setToolCalls(m.getToolCalls())
                        .setReasoningContent(m.getReasoningContent()));
            }
        }
        for (ChatMessageDTO m : copy) {
            Object content = m.getContent();
            if (content instanceof List<?> parts) {
                List<ChatMessagePartDTO> sanitized = new ArrayList<>();
                for (Object p : parts) {
                    if (p instanceof ChatMessagePartDTO part
                            && ChatMessagePartDTO.TYPE_IMAGE_URL.equals(part.getType())) {
                        ChatMessagePartDTO replacement = new ChatMessagePartDTO();
                        replacement.setType(ChatMessagePartDTO.TYPE_TEXT);
                        replacement.setText(IMAGE_OMITTED);
                        sanitized.add(replacement);
                    } else if (p instanceof Map<?, ?> map
                            && (ChatMessagePartDTO.TYPE_IMAGE_URL.equals(map.get("type")) || map.containsKey("image_url"))) {
                        ChatMessagePartDTO replacement = new ChatMessagePartDTO();
                        replacement.setType(ChatMessagePartDTO.TYPE_TEXT);
                        replacement.setText(IMAGE_OMITTED);
                        sanitized.add(replacement);
                    } else if (p instanceof ChatMessagePartDTO part) {
                        sanitized.add(part);
                    } else if (p instanceof Map<?, ?> map) {
                        ChatMessagePartDTO part = new ChatMessagePartDTO();
                        part.setType(map.get("type") == null ? null : String.valueOf(map.get("type")));
                        part.setText(map.get("text") == null ? null : String.valueOf(map.get("text")));
                        sanitized.add(part);
                    }
                }
                m.setContent(sanitized);
            } else if (content instanceof String s && s.length() > MESSAGE_MAX_CHARS) {
                m.setContent(s.substring(0, MESSAGE_MAX_CHARS));
            }
        }
        return copy;
    }
}
