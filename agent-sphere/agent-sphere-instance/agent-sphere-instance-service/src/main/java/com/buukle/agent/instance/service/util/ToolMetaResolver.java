package com.buukle.agent.instance.service.util;

import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.instance.domain.AgentToolCallRecord;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.enums.ToolCallRecordStatus;
import com.buukle.agent.instance.dtvo.vo.ToolMetaVO;
import com.buukle.agent.util.json.JsonUtils;
import com.buukle.agent.util.json.ToolCallReason;
import com.fasterxml.jackson.databind.JsonNode;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Standardized metadata for the tool timeline.
 *
 * <p>The frontend should not parse the full args/artifact for every tool; the server extracts the
 * fields needed for display once and ships them as {@code content.meta}. Missing fields are simply
 * omitted, and the frontend can still fall back to parsing the raw JSON.
 */
public final class ToolMetaResolver {

    private static final Pattern MCP_TOOL = Pattern.compile(
            "^" + InstanceCapabilityEnum.LLM_PREFIX_MCP + "(\\d+)_\\d+$");
    private static final String CLI_PREFIX = "cli_";
    private static final String LOCAL_PREFIX = "local_";
    private static final String LOCAL_SHELL = "shell";
    private static final String LOCAL_SHELL_BACKGROUND = "shell_background";
    private static final String LOCAL_COMPUTER = "computer";
    private static final int FIRST_LINE_MAX = 160;
    private static final int TARGET_TEXT_MAX = 160;

    private ToolMetaResolver() {
    }

    public static ToolMetaVO build(AgentToolCallRecord record, CapabilityMcpSpi mcpSpi) {
        ToolMetaVO meta = new ToolMetaVO();
        if (record == null) {
            return meta;
        }
        JsonNode args = parse(record.getArgumentsJson());
        JsonNode artifact = parse(record.getArtifact());
        String tool = record.getToolName() == null ? "" : record.getToolName();

        setText(meta::setStatus, record.getStatus());
        setText(meta::setReason, ToolCallReason.extract(record.getArgumentsJson()));
        Long durationMs = durationMs(record);
        if (durationMs != null) {
            meta.setDurationMs(durationMs);
        }
        setText(meta::setError, firstText(record.getErrorMessage(),
                text(artifact, "error"), text(artifact, "errorMessage")));
        if (artifact != null && artifact.path("success").isBoolean()
                && !artifact.path("success").asBoolean()) {
            meta.setFailed(true);
        }

        switch (tool) {
            case "builtin_2", "builtin_4" -> webMeta(meta, args, artifact);
            case "builtin_11" -> textContainsMeta(meta, args, artifact);
            case "builtin_13" -> currentTimeMeta(meta, artifact);
            case "builtin_16" -> progressMeta(meta, args, artifact);
            case "builtin_10" -> waitMeta(meta, args, artifact, record);
            case "builtin_8", "builtin_9" -> skillMeta(meta, args, artifact);
            case "builtin_28" -> toolLibraryMeta(meta, args, artifact);
            case "builtin_14" -> readToolResultMeta(meta, artifact);
            case "builtin_5" -> browserMeta(meta, args, artifact);
            case "builtin_6", "builtin_15" -> docMeta(meta, args, artifact);
            default -> {
                Matcher mcp = MCP_TOOL.matcher(tool);
                if (mcp.matches()) {
                    mcpMeta(meta, mcp.group(1), mcpSpi);
                } else if (tool.startsWith(CLI_PREFIX)) {
                    cliMeta(meta, artifact);
                } else if (tool.startsWith(LOCAL_PREFIX)) {
                    localMeta(meta, tool.substring(LOCAL_PREFIX.length()), args, artifact);
                }
            }
        }
        if (meta.getAction() == null) {
            setText(meta::setAction, firstText(text(args, "action"), text(artifact, "action")));
        }
        if (meta.getTitle() == null) {
            setText(meta::setTitle, firstText(text(artifact, "title"),
                    text(artifact == null ? null : artifact.path("data"), "title")));
        }
        return meta;
    }

    private static void webMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        String body = firstText(text(artifact, "markdown"), text(artifact, "content"));
        setText(meta::setUrl, text(args, "url"));
        setText(meta::setHost, host(text(args, "url")));
        setText(meta::setQuery, text(args, "query"));
        setText(meta::setTitle, text(artifact, "title"));
        setInt(meta::setStatusCode, artifact, "statusCode");
        if (body != null) {
            meta.setChars(body.length());
        }
        if (artifact != null && artifact.path("truncated").isBoolean()) {
            meta.setTruncated(artifact.path("truncated").asBoolean());
        }
    }

    private static void textContainsMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        setText(meta::setNeedle, text(args, "needle"));
        setText(meta::setMode, text(args, "mode"));
        String haystack = text(args, "haystack");
        if (haystack != null) {
            meta.setHaystackChars(haystack.length());
        }
        if (artifact != null && artifact.path("contains").isBoolean()) {
            meta.setHit(artifact.path("contains").asBoolean());
        }
    }

    private static void progressMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        setText(meta::setSummary, firstText(text(args, "summary"), text(artifact, "summary")));
        setText(meta::setNextAction, text(args, "nextAction"));
        if (args != null && args.path("percent").isNumber()) {
            meta.setPercent(Math.max(0, Math.min(100, args.path("percent").asInt())));
        }
    }

    /**
     * The wait tool's real elapsed time is not in created_at/updated_at (the tool returns
     * immediately, so the difference is milliseconds) but in artifact.elapsed_ms. Here the request
     * duration, actual wait and start/resume times are extracted together, with the actual wait
     * overriding durationMs so the frontend does not show 0s/2ms.
     */
    private static void waitMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact,
                                 AgentToolCallRecord record) {
        setLong(meta::setWaitMs, args, "ms");
        setLong(meta::setElapsedMs, artifact, "elapsed_ms");
        setLong(meta::setResumedAtMs, artifact, "resumed_at_ms");
        setText(meta::setResumedAt, text(artifact, "resumed_at"));
        if (record.getCreatedAt() != null) {
            meta.setStartedAtMs(record.getCreatedAt()
                    .atZone(java.time.ZoneId.systemDefault())
                    .toInstant()
                    .toEpochMilli());
        }
        Long elapsed = meta.getElapsedMs();
        if (elapsed != null && elapsed > 0) {
            meta.setDurationMs(elapsed);
        }
    }

    private static void skillMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        setText(meta::setAction, firstText(text(args, "action"), text(artifact, "action")));
        setText(meta::setName, firstText(text(args, "name"), text(artifact, "name")));
        setInt(meta::setTotal, artifact, "total");
        String preview = text(artifact, "preview");
        if (preview != null) {
            meta.setPreviewChars(preview.length());
        }
        List<String> names = new ArrayList<>();
        JsonNode skills = artifact == null ? null : artifact.path("skills");
        if (skills != null && skills.isArray()) {
            for (JsonNode skill : skills) {
                String name = text(skill, "name");
                if (name != null) {
                    names.add(name);
                }
                if (names.size() >= 3) {
                    break;
                }
            }
        }
        if (!names.isEmpty()) {
            meta.setNames(names);
        }
    }

    /** Compact summary for tool_lib: action, query/group and loaded/total counts, never full schemas. */
    private static void toolLibraryMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        setText(meta::setAction, firstText(text(args, "action"), text(artifact, "action")));
        setText(meta::setQuery, text(args, "query"));
        setText(meta::setGroup, text(args, "group"));
        JsonNode toolIds = args == null ? null : args.path("toolIds");
        if (toolIds != null && toolIds.isArray()) {
            meta.setRequested(toolIds.size());
        }
        setInt(meta::setTotal, artifact, "total");
        JsonNode loaded = artifact == null ? null : artifact.path("loaded");
        if (loaded != null && loaded.isArray()) {
            meta.setLoaded(loaded.size());
        }
        setInt(meta::setRemoved, artifact, "removed");
        setText(meta::setError, text(artifact, "error"));
        setText(meta::setMessage, text(artifact, "message"));
    }

    private static void readToolResultMeta(ToolMetaVO meta, JsonNode artifact) {
        setText(meta::setCallId, text(artifact, "callId"));
        setText(meta::setToolName, text(artifact, "toolName"));
        setLong(meta::setTotalChars, artifact, "totalChars");
        setLong(meta::setOffset, artifact, "offset");
        setLong(meta::setNextOffset, artifact, "nextOffset");
        if (artifact != null && artifact.path("truncated").isBoolean()) {
            meta.setTruncated(artifact.path("truncated").asBoolean());
        }
    }

    private static void browserMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        JsonNode data = artifact == null ? null : artifact.path("data");
        setText(meta::setAction, firstText(text(args, "action"), text(artifact, "action")));
        String url = firstText(text(args, "url"), text(data, "url"), text(artifact, "url"));
        setText(meta::setUrl, url);
        setText(meta::setHost, host(url));
        setText(meta::setTitle, firstText(text(data, "title"), text(artifact, "title")));
        setLong(meta::setTabId, args, "tabId");
        setText(meta::setSelector, text(args, "selector"));
        setClipped(meta::setText, text(args, "text"), TARGET_TEXT_MAX);
        setClipped(meta::setCode, text(args, "code"), TARGET_TEXT_MAX);
        setText(meta::setKey, firstText(text(args, "key"), text(args, "keyCombo")));
        setText(meta::setDirection, text(args, "direction"));
        setText(meta::setMode, text(args, "mode"));
        setText(meta::setFileName, text(args, "fileName"));
        setLong(meta::setRef, args, "ref");
        setLong(meta::setX, args, "x");
        setLong(meta::setY, args, "y");
        setText(meta::setErrorCategory, text(artifact, "errorCategory"));
        setText(meta::setMethod, text(artifact, "method"));
        setText(meta::setResultType, text(artifact, "resultType"));
        setText(meta::setWarning, text(artifact, "warning"));
    }

    private static void currentTimeMeta(ToolMetaVO meta, JsonNode artifact) {
        JsonNode source = artifact == null ? null : artifact.path("data");
        if (source == null || source.isMissingNode() || source.isNull()) {
            source = artifact;
        }
        setText(meta::setTime, text(source, "time"));
        setText(meta::setTimezone, text(source, "timezone"));
        setText(meta::setWeekday, text(source, "weekday"));
    }

    private static void localMeta(ToolMetaVO meta, String toolKey, JsonNode args, JsonNode artifact) {
        JsonNode payload = localPayload(artifact);
        if (LOCAL_SHELL.equals(toolKey) || LOCAL_SHELL_BACKGROUND.equals(toolKey)) {
            JsonNode argv = args == null ? null : args.path("argv");
            String command = null;
            if (argv != null && argv.isArray()) {
                List<String> parts = new ArrayList<>();
                for (JsonNode item : argv) {
                    if (item.isTextual() && !item.asText().isBlank()) {
                        parts.add(item.asText());
                    }
                }
                if (!parts.isEmpty()) {
                    command = String.join(" ", parts);
                }
            }
            setClipped(meta::setCommand,
                    firstText(command, text(args, "command"), text(args, "cmd")),
                    TARGET_TEXT_MAX);
            setClipped(meta::setCwd, text(args, "cwd"), FIRST_LINE_MAX);
            shellResultMeta(meta, payload);
            return;
        }
        if (LOCAL_COMPUTER.equals(toolKey)) {
            setText(meta::setAction, firstText(text(args, "action"), text(payload, "action")));
            setClipped(meta::setText, text(args, "text"), TARGET_TEXT_MAX);
            setText(meta::setKeys, text(args, "keys"));
            setText(meta::setApp, text(args, "app"));
            setText(meta::setWindowTitle, text(args, "title"));
            setText(meta::setButton, text(args, "button"));
            setLong(meta::setX, args, "x");
            setLong(meta::setY, args, "y");
            setLong(meta::setDy, args, "dy");
            JsonNode screenshot = artifact == null ? null : artifact.path("data").path("screenshot");
            if (screenshot != null && screenshot.isObject()) {
                meta.setScreenshot(true);
            }
            return;
        }
        setText(meta::setAction, firstText(text(args, "action"), text(payload, "action")));
    }

    private static JsonNode localPayload(JsonNode artifact) {
        if (artifact == null) {
            return null;
        }
        JsonNode resultJson = artifact.path("resultJson");
        if (resultJson.isTextual()) {
            JsonNode parsed = parse(resultJson.asText());
            if (parsed != null) {
                return parsed;
            }
        }
        JsonNode payloadJson = artifact.path("payloadJson");
        if (payloadJson.isTextual()) {
            JsonNode parsed = parse(payloadJson.asText());
            if (parsed != null) {
                return parsed;
            }
        }
        return artifact;
    }

    private static void shellResultMeta(ToolMetaVO meta, JsonNode payload) {
        if (payload == null) {
            return;
        }
        setInt(meta::setExitCode, payload, "exitCode");
        String stdout = text(payload, "stdout");
        String stderr = text(payload, "stderr");
        if (stdout != null) {
            meta.setStdoutChars(stdout.length());
        }
        if (stderr != null) {
            meta.setStderrChars(stderr.length());
        }
        String output = firstText(stderr, stdout);
        if (output != null) {
            String firstLine = output.split("\n", 2)[0].trim();
            if (!firstLine.isEmpty()) {
                setClipped(meta::setFirstLine, firstLine, FIRST_LINE_MAX);
            }
        }
        if (payload.path("truncated").isBoolean()) {
            meta.setTruncated(payload.path("truncated").asBoolean());
        }
        setText(meta::setSummary, firstText(text(payload, "summary"), text(payload, "error")));
    }

    private static void docMeta(ToolMetaVO meta, JsonNode args, JsonNode artifact) {
        setText(meta::setAction, firstText(text(args, "action"), text(artifact, "action")));
        setText(meta::setTitle, text(artifact, "title"));
        setLong(meta::setDocumentId, artifact, "documentId");
        setLong(meta::setVersion, artifact, "version");
        setLong(meta::setTotalLines, artifact, "totalLines");
        String body = firstText(text(artifact, "content"), text(args, "content"));
        if (body != null) {
            meta.setChars(body.length());
        }
    }

    private static void cliMeta(ToolMetaVO meta, JsonNode artifact) {
        setInt(meta::setExitCode, artifact, "exitCode");
        String stdout = text(artifact, "stdout");
        String stderr = text(artifact, "stderr");
        if (stdout != null) {
            meta.setStdoutChars(stdout.length());
        }
        if (stderr != null) {
            meta.setStderrChars(stderr.length());
        }
        String output = firstText(stderr, stdout);
        if (output != null) {
            String firstLine = output.split("\n", 2)[0].trim();
            if (!firstLine.isEmpty()) {
                setClipped(meta::setFirstLine, firstLine, FIRST_LINE_MAX);
            }
        }
    }

    private static void mcpMeta(ToolMetaVO meta, String id, CapabilityMcpSpi mcpSpi) {
        if (id == null || id.isBlank()) {
            return;
        }
        long mcpId;
        try {
            mcpId = Long.parseLong(id);
        } catch (NumberFormatException e) {
            return;
        }
        meta.setServerId(mcpId);
        if (mcpSpi == null) {
            return;
        }
        try {
            var mcp = mcpSpi.getMcp(mcpId);
            if (mcp != null && mcp.getName() != null) {
                setText(meta::setServer, mcp.getName());
            }
        } catch (Exception ignored) {
            // display meta is best-effort; never break timeline loading
        }
    }

    private static Long durationMs(AgentToolCallRecord record) {
        if (ToolCallRecordStatus.PENDING.name().equals(record.getStatus())) {
            return null;
        }
        if (record.getCreatedAt() == null || record.getUpdatedAt() == null) {
            return null;
        }
        long ms = Duration.between(record.getCreatedAt(), record.getUpdatedAt()).toMillis();
        return ms >= 0 ? ms : null;
    }

    private static String host(String url) {
        if (url == null || url.isBlank()) {
            return null;
        }
        try {
            String host = URI.create(url).getHost();
            return host != null && !host.isBlank() ? host : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static JsonNode parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return JsonUtils.getMapper().readTree(raw);
        } catch (Exception e) {
            return null;
        }
    }

    private static String text(JsonNode node, String field) {
        if (node == null) {
            return null;
        }
        JsonNode value = node.path(field);
        if (value.isTextual() && !value.asText().isBlank()) {
            return value.asText();
        }
        return null;
    }

    private static String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    private static void setInt(Consumer<Integer> setter, JsonNode node, String field) {
        if (node != null && node.path(field).isNumber()) {
            setter.accept(node.path(field).asInt());
        }
    }

    private static void setLong(Consumer<Long> setter, JsonNode node, String field) {
        if (node != null && node.path(field).isNumber()) {
            setter.accept(node.path(field).asLong());
        }
    }

    private static void setText(Consumer<String> setter, String value) {
        if (value != null && !value.isBlank()) {
            setter.accept(value);
        }
    }

    private static void setClipped(Consumer<String> setter, String value, int maxLength) {
        if (value == null) {
            return;
        }
        String normalized = value.replaceAll("\\s+", " ").trim();
        if (normalized.isEmpty()) {
            return;
        }
        setter.accept(normalized.length() > maxLength ? normalized.substring(0, maxLength) : normalized);
    }
}
