package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.instance.domain.AgentToolCallRecord;
import com.buukle.agent.instance.dtvo.vo.ToolMetaVO;
import com.buukle.agent.instance.service.util.ToolMetaResolver;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ToolMetaResolverTest {

    @Test
    void buildsWebMetaWithDurationAndBodyChars() {
        AgentToolCallRecord record = record("builtin_2",
                "{\"url\":\"https://example.com/a\",\"_reason\":\"Read page content\"}",
                "{\"title\":\"Example\",\"markdown\":\"hello\",\"statusCode\":200}");
        record.setCreatedAt(LocalDateTime.of(2026, 1, 1, 0, 0, 0));
        record.setUpdatedAt(record.getCreatedAt().plusNanos(1_200_000_000L));

        ToolMetaVO meta = ToolMetaResolver.build(record, null);

        assertEquals(1200L, meta.getDurationMs());
        assertEquals("Read page content", meta.getReason());
        assertEquals("https://example.com/a", meta.getUrl());
        assertEquals("example.com", meta.getHost());
        assertEquals("Example", meta.getTitle());
        assertEquals(200, meta.getStatusCode());
        assertEquals(5, meta.getChars());
    }

    @Test
    void buildsMcpServerName() {
        CapabilityMcpSpi mcpSpi = mock(CapabilityMcpSpi.class);
        McpVO mcp = new McpVO();
        mcp.setId(7L);
        mcp.setName("Search Server");
        when(mcpSpi.getMcp(7L)).thenReturn(mcp);

        ToolMetaVO meta = ToolMetaResolver.build(
                record("mcp_7_0", "{}", "{\"content\":[]}"), mcpSpi);

        assertEquals(7L, meta.getServerId());
        assertEquals("Search Server", meta.getServer());
    }

    @Test
    void buildsDocumentVersionAndChars() {
        ToolMetaVO meta = ToolMetaResolver.build(record("builtin_6", "{}",
                "{\"documentId\":9,\"version\":3,\"title\":\"Doc\",\"content\":\"abc\",\"totalLines\":1}"), null);

        assertEquals(9L, meta.getDocumentId());
        assertEquals(3L, meta.getVersion());
        assertEquals(3, meta.getChars());
        assertEquals(1L, meta.getTotalLines());
    }

    @Test
    void buildsCliExitCodeAndFirstLine() {
        ToolMetaVO meta = ToolMetaResolver.build(record("cli_1", "{}",
                "{\"exitCode\":0,\"stdout\":\"line1\\nline2\"}"), null);

        assertEquals(0, meta.getExitCode());
        assertEquals("line1", meta.getFirstLine());
        assertEquals(11, meta.getStdoutChars());
    }

    @Test
    void buildsWaitMetaWithActualElapsedAndStartedAt() {
        AgentToolCallRecord record = record("builtin_10", "{\"ms\":7000}",
                "{\"status\":\"waiting\",\"elapsed_ms\":7000,"
                        + "\"resumed_at\":\"2026-11-02T18:26:18.401955553\","
                        + "\"resumed_at_ms\":1760000000000}");
        record.setCreatedAt(LocalDateTime.of(2026, 11, 2, 18, 26, 11));
        record.setUpdatedAt(record.getCreatedAt().plusNanos(2_000_000L));

        ToolMetaVO meta = ToolMetaResolver.build(record, null);

        assertEquals(7000L, meta.getWaitMs());
        assertEquals(7000L, meta.getElapsedMs());
        assertEquals(7000L, meta.getDurationMs());
        assertEquals(1760000000000L, meta.getResumedAtMs());
        assertEquals("2026-11-02T18:26:18.401955553", meta.getResumedAt());
        assertTrue(meta.getStartedAtMs() instanceof Long);
    }

    @Test
    void buildsToolLibraryMetaForSearchSummary() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("builtin_28", "{\"action\":\"search\",\"query\":\"file\",\"_reason\":\"Find file tool\"}",
                        "{\"action\":\"search\",\"total\":3,\"hasMore\":false,\"tools\":[{\"toolId\":\"t1\"}]}"),
                null);

        assertEquals("search", meta.getAction());
        assertEquals("file", meta.getQuery());
        assertEquals("Find file tool", meta.getReason());
        assertEquals(3, meta.getTotal());
    }

    @Test
    void buildsToolLibraryMetaForLoadResult() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("builtin_28", "{\"action\":\"load\",\"toolIds\":[\"t1\",\"t2\"]}",
                        "{\"action\":\"load\",\"loaded\":[{\"toolId\":\"t1\"}],\"failed\":[]}"),
                null);

        assertEquals("load", meta.getAction());
        assertEquals(2, meta.getRequested());
        assertEquals(1, meta.getLoaded());
    }

    @Test
    void buildsBrowserActionTargetMeta() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("builtin_5",
                        "{\"action\":\"click\",\"selector\":\"#submit\",\"url\":\"https://example.com/form\"}",
                        "{\"success\":true,\"data\":{\"title\":\"Form\",\"url\":\"https://example.com/form\"},"
                                + "\"resultType\":\"ack\",\"method\":\"cdp\"}"),
                null);

        assertEquals("click", meta.getAction());
        assertEquals("#submit", meta.getSelector());
        assertEquals("https://example.com/form", meta.getUrl());
        assertEquals("example.com", meta.getHost());
        assertEquals("Form", meta.getTitle());
        assertEquals("ack", meta.getResultType());
        assertEquals("cdp", meta.getMethod());
    }

    @Test
    void buildsLocalShellMeta() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("local_shell",
                        "{\"argv\":[\"npm\",\"test\"],\"cwd\":\"web\"}",
                        "{\"exitCode\":0,\"stdout\":\"line1\\nline2\",\"stderr\":\"\",\"truncated\":true}"),
                null);

        assertEquals("npm test", meta.getCommand());
        assertEquals("web", meta.getCwd());
        assertEquals(0, meta.getExitCode());
        assertEquals("line1", meta.getFirstLine());
        assertEquals(11, meta.getStdoutChars());
        assertEquals(true, meta.getTruncated());
    }

    @Test
    void buildsLocalComputerMeta() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("local_computer",
                        "{\"action\":\"launchApp\",\"app\":\"notepad\"}",
                        "{\"ok\":true,\"app\":\"notepad\"}"),
                null);

        assertEquals("launchApp", meta.getAction());
        assertEquals("notepad", meta.getApp());
    }

    @Test
    void buildsCurrentTimeMeta() {
        ToolMetaVO meta = ToolMetaResolver.build(
                record("builtin_13", "{}",
                        "{\"time\":\"2026-11-02T18:26:18+08:00\",\"timezone\":\"Asia/Shanghai\","
                                + "\"weekday\":\"MONDAY\"}"),
                null);

        assertEquals("2026-11-02T18:26:18+08:00", meta.getTime());
        assertEquals("Asia/Shanghai", meta.getTimezone());
        assertEquals("MONDAY", meta.getWeekday());
    }

    private AgentToolCallRecord record(String toolName, String args, String artifact) {
        AgentToolCallRecord record = new AgentToolCallRecord();
        record.setToolName(toolName);
        record.setArgumentsJson(args);
        record.setArtifact(artifact);
        return record;
    }
}
