package com.buukle.agent.runtime.orchestration.pipeline;

import com.buukle.agent.capability.builtin.dtvo.vo.BuiltinToolVO;
import com.buukle.agent.capability.builtin.spi.CapabilityBuiltinSpi;
import com.buukle.agent.capability.cli.spi.CapabilityCliSpi;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.capability.mcp.spi.McpHubSpi;
import com.buukle.agent.capability.skill.spi.CapabilitySkillSpi;
import com.buukle.agent.capability.skill.spi.SkillHubSpi;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.ToolLoadingProperties;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.LoadedToolRecordVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.instance.spi.SessionToolStateSpi;
import com.buukle.agent.runtime.kernel.contract.TurnToolCall;
import com.buukle.agent.runtime.kernel.port.KernelContext;
import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.runner.sub.DelegateService;
import com.buukle.agent.runtime.kernel.runner.support.RunContextStore;
import com.buukle.agent.runtime.kernel.service.CliExecutorService;
import com.buukle.agent.runtime.kernel.service.ToolResultReadService;
import com.buukle.agent.runtime.kernel.tool.ToolExecutor;
import com.buukle.agent.runtime.kernel.tool.catalog.ToolDescriptor;
import com.buukle.agent.runtime.kernel.tool.catalog.ToolLibraryConstants;
import com.buukle.agent.runtime.kernel.tool.catalog.ToolLibraryRuntime;
import com.buukle.agent.common.mcp.SessionUserTokenStore;
import com.buukle.agent.common.mcp.TaskMcpCredentialStore;
import com.buukle.agent.instance.spi.ClarificationSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.SessionTodoSpi;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ToolLoadingContextPreparerTest {

    private static final String TOOL_LIB = ToolLibraryConstants.LLM_TOOL_NAME;

    @Test
    void smallCatalogLoadsEverythingEagerlyWithoutToolLibrary() {
        ToolLoadingProperties props = new ToolLoadingProperties();
        FakeState state = new FakeState();
        ContextPreparer preparer = preparer(tools(3), props, state);

        KernelContext ctx = prepare(preparer, 1L, 10L, 100L, null);

        assertFalse(ctx.getTools().stream().anyMatch(t -> TOOL_LIB.equals(t.getLlmToolName())));
        assertNull(ctx.getToolCatalog().getByLlmToolName(TOOL_LIB));
        assertEquals(ctx.getToolCatalog().size(), ctx.getTools().size());
        assertTrue(state.records.isEmpty());
    }

    @Test
    void raisingThresholdRestoresEagerLoadingWithoutAnySwitch() {
        ToolLoadingProperties props = new ToolLoadingProperties();
        props.setEagerToolLimit(1000);
        ContextPreparer preparer = preparer(tools(45), props, new FakeState());

        KernelContext ctx = prepare(preparer, 1L, 10L, 100L, null);

        assertNull(ctx.getToolCatalog().getByLlmToolName(TOOL_LIB));
        assertEquals(ctx.getToolCatalog().size(), ctx.getTools().size());
    }

    @Test
    void tokenBudgetAloneCanTriggerDeferredMode() {
        ToolLoadingProperties props = new ToolLoadingProperties();
        props.setEagerToolLimit(1000);
        props.setEagerSchemaTokenBudget(1);
        ContextPreparer preparer = preparer(tools(3), props, new FakeState());

        KernelContext ctx = prepare(preparer, 1L, 10L, 100L, null);

        assertNotNull(ctx.getToolCatalog().getByLlmToolName(TOOL_LIB));
        assertTrue(ctx.getTools().stream().anyMatch(t -> TOOL_LIB.equals(t.getLlmToolName())));
    }

    @Test
    void largeCatalogDefersToolsAndLoadsOnlyRequiredHotAndLibrary() {
        ToolLoadingProperties props = new ToolLoadingProperties();
        props.setHotToolNames(List.of("hot_tool"));
        ContextPreparer preparer = preparer(toolsWithNamed(40, "hot_tool"), props, new FakeState());

        KernelContext ctx = prepare(preparer, 1L, 10L, 100L, null);

        List<String> activeNames = ctx.getTools().stream().map(RuntimeTool::getLlmToolName).toList();
        assertTrue(activeNames.contains(TOOL_LIB));
        assertTrue(activeNames.contains("builtin_500"), "hot tool must be active");
        assertFalse(activeNames.contains("builtin_501"), "deferred tool must not be active");
        assertTrue(ctx.getToolCatalog().size() > ctx.getTools().size());
        ToolDescriptor hot = ctx.getToolCatalog().findByName("hot_tool");
        assertNotNull(hot);
        assertTrue(hot.isHot());
        ToolDescriptor library = ctx.getToolCatalog().getByLlmToolName(TOOL_LIB);
        assertNotNull(library);
        assertTrue(library.isSystemRequired());
    }

    @Test
    void libraryActionsSearchLoadUnloadAndGuardBoundaries() throws Exception {
        ToolLoadingProperties props = new ToolLoadingProperties();
        FakeState state = new FakeState();
        ContextPreparer preparer = preparer(toolsWithNamed(40, "hot_tool"), props, state);
        KernelContext ctx = prepare(preparer, 7L, 10L, 100L, null);
        List<List<String>> savedActiveToolNames = new ArrayList<>();
        RunContextStore contextStore = mock(RunContextStore.class);
        doAnswer(invocation -> {
            KernelContext saved = invocation.getArgument(1);
            savedActiveToolNames.add(saved.getTools().stream()
                    .map(RuntimeTool::getLlmToolName).toList());
            return null;
        }).when(contextStore).registerContext(eq(7L), any(KernelContext.class));
        ToolExecutor executor = executor(state, contextStore);
        SubRunExecutionContext exec = SubRunExecutionContext.root(7L, 100L, ctx);
        ToolDescriptor found = ctx.getToolCatalog().findByName("file_read_extra");
        if (found == null) {
            found = ctx.getToolCatalog().findByName("tool_501");
        }
        final ToolDescriptor target = found;
        assertNotNull(target);
        assertFalse(ctx.getTools().stream().anyMatch(t -> target.getLlmToolName().equals(t.getLlmToolName())));

        // Search returns compact summaries, never full schemas or source-kind labels.
        String search = executor.execute(new TurnToolCall("c1", TOOL_LIB,
                "{\"action\":\"search\",\"query\":\"file\"}"), exec, ctx.getTools());
        assertTrue(search.contains("\"action\":\"search\""), search);
        assertTrue(search.contains(target.getToolId()), search);
        assertFalse(search.contains("parametersSchemaJson"), search);
        assertFalse(search.contains("inputSchema"), search);
        assertFalse(search.contains("sourceType"), search);
        assertFalse(search.contains("groupKind"), search);
        assertFalse(search.contains("\"mcp\""), search);
        assertFalse(search.contains("\"cli\""), search);

        String groups = executor.execute(new TurnToolCall("c2", TOOL_LIB,
                "{\"action\":\"groups\"}"), exec, ctx.getTools());
        assertTrue(groups.contains("\"groups\""), groups);

        // Unknown-deferred tool call gets tool_not_loaded rather than generic unknown tool.
        String deferredCall = executor.execute(new TurnToolCall("c3", target.getLlmToolName(),
                "{}"), exec, ctx.getTools());
        assertTrue(deferredCall.contains("\"error\":\"tool_not_loaded\""), deferredCall);
        assertTrue(deferredCall.contains(target.getToolId()), deferredCall);

        // Load activates the tool on KernelContext for the next turn and persists the activation.
        String loaded = executor.execute(new TurnToolCall("c4", TOOL_LIB,
                "{\"action\":\"load\",\"toolIds\":[\"" + target.getToolId() + "\"]}"),
                exec, ctx.getTools());
        assertTrue(loaded.contains("\"toolId\":\"" + target.getToolId() + "\""), loaded);
        assertTrue(ctx.getTools().stream().anyMatch(t -> target.getLlmToolName().equals(t.getLlmToolName())), "next turn must see the loaded tool");
        assertTrue(savedActiveToolNames.stream()
                        .anyMatch(names -> names.contains(target.getLlmToolName())),
                "updated KernelContext must be written back for the next loop");
        assertEquals(1, state.records.size());
        LoadedToolRecordVO saved = state.records.values().iterator().next();
        assertEquals(target.getToolId(), saved.getToolId());
        assertEquals(7L, saved.getSessionId());
        assertEquals(10L, saved.getTenantId());

        // System-required tools cannot be unloaded.
        String unloadSystem = executor.execute(new TurnToolCall("c5", TOOL_LIB,
                "{\"action\":\"unload\",\"toolIds\":[\"" + ctx.getToolCatalog().getByLlmToolName(TOOL_LIB).getToolId() + "\"]}"),
                exec, ctx.getTools());
        assertTrue(unloadSystem.contains("\"error\":\"system_tool_cannot_unload\""), unloadSystem);

        // Unload removes the dynamic tool from active tools and persistence.
        String unloaded = executor.execute(new TurnToolCall("c6", TOOL_LIB,
                "{\"action\":\"unload\",\"toolIds\":[\"" + target.getToolId() + "\"]}"),
                exec, ctx.getTools());
        assertTrue(unloaded.contains("\"removed\":1"), unloaded);
        assertFalse(ctx.getTools().stream().anyMatch(t -> target.getLlmToolName().equals(t.getLlmToolName())));
        assertTrue(state.records.isEmpty());
        assertEquals(false, savedActiveToolNames.get(savedActiveToolNames.size() - 1)
                .contains(target.getLlmToolName()), "unloaded tool must be absent from the saved context");
    }

    @Test
    void loadedStateRestoresOnNextRunAndRespectsTenantBoundary() {
        ToolLoadingProperties props = new ToolLoadingProperties();
        FakeState state = new FakeState();
        ContextPreparer preparer = preparer(toolsWithNamed(40, "hot_tool"), props, state);

        KernelContext first = prepare(preparer, 9L, 21L, 100L, null);
        ToolDescriptor target = first.getToolCatalog().findByName("tool_520");
        assertNotNull(target);
        ToolLibraryRuntime runtime = toolLibraryRuntime(state, mock(RunContextStore.class));
        String loadResult = runtime.execute(SubRunExecutionContext.root(9L, 100L, first),
                "{\"action\":\"load\",\"toolIds\":[\"" + target.getToolId() + "\"]}");
        assertTrue(loadResult.contains("\"toolId\":\"" + target.getToolId() + "\""), loadResult);
        assertEquals(1, state.records.size());

        // Simulated new Run / restart on the same session restores the dynamic tool.
        KernelContext second = prepare(preparer, 9L, 21L, 101L, null);
        assertTrue(second.getTools().stream().anyMatch(t -> target.getLlmToolName().equals(t.getLlmToolName())));

        // Another tenant cannot see the session state.
        KernelContext otherTenant = prepare(preparer, 9L, 22L, 102L, null);
        assertFalse(otherTenant.getTools().stream().anyMatch(t -> target.getLlmToolName().equals(t.getLlmToolName())));
    }

    @Test
    void loadLimitsAndUnknownIdsAreEnforcedInsideCatalogOnly() throws Exception {
        ToolLoadingProperties props = new ToolLoadingProperties();
        props.setMaxLoadedTools(1);
        props.setLoadBatchMax(2);
        FakeState state = new FakeState();
        ContextPreparer preparer = preparer(tools(40), props, state);
        KernelContext ctx = prepare(preparer, 3L, 5L, 100L, null);
        ToolExecutor executor = executor(state, mock(RunContextStore.class));
        SubRunExecutionContext exec = SubRunExecutionContext.root(3L, 100L, ctx);
        List<ToolDescriptor> deferred = ctx.getToolCatalog().all().stream()
                .filter(d -> !ctx.getToolCatalog().getByLlmToolName(TOOL_LIB).getToolId().equals(d.getToolId()))
                .filter(d -> ctx.getTools().stream().noneMatch(t -> t.getLlmToolName().equals(d.getLlmToolName())))
                .limit(2).toList();

        String first = executor.execute(new TurnToolCall("c1", TOOL_LIB,
                "{\"action\":\"load\",\"toolIds\":[\"" + deferred.get(0).getToolId() + "\"]}"),
                exec, ctx.getTools());
        assertTrue(first.contains("\"loaded\":[{\"toolId\":\"" + deferred.get(0).getToolId() + "\""), first);
        assertEquals(1, state.records.size());

        // Per-session dynamic loaded limit is enforced before any state mutation.
        String limit = executor.execute(new TurnToolCall("c2", TOOL_LIB,
                "{\"action\":\"load\",\"toolIds\":[\"" + deferred.get(1).getToolId() + "\"]}"),
                exec, ctx.getTools());
        assertTrue(limit.contains("loaded_tool_limit_exceeded"), limit);
        assertEquals(1, state.records.size());

        String batch = executor.execute(new TurnToolCall("c3", TOOL_LIB,
                "{\"action\":\"load\",\"toolIds\":[\"" + deferred.get(1).getToolId() + "\",\""
                        + deferred.get(1).getToolId() + "\",\"x\"]}"), exec, ctx.getTools());
        assertTrue(batch.contains("load_batch_exceeded"), batch);

        String unknown = executor.execute(new TurnToolCall("c4", TOOL_LIB,
                "{\"action\":\"load\",\"toolIds\":[\"not_a_tool_id\"]}"), exec, ctx.getTools());
        assertTrue(unknown.contains("tool_not_found"), unknown);
        assertEquals(1, state.records.size());
    }

    @Test
    void readOnlyFilterRemovesWriteToolsBeforeCatalogSoTheyCannotBeLoaded() {
        List<BuiltinToolVO> tools = new ArrayList<>(tools(40));
        BuiltinToolVO write = builtin(900L, "write_secret_tool");
        write.setAccessMode("WRITE");
        tools.add(write);
        ContextPreparer preparer = preparer(tools, new ToolLoadingProperties(), new FakeState());

        KernelContext ctx = prepare(preparer, 1L, 2L, 3L, "READ_ONLY");

        assertNull(ctx.getToolCatalog().findByName("write_secret_tool"));
        String writeToolId = com.buukle.agent.runtime.kernel.tool.catalog.RuntimeToolCatalog
                .stableToolId(RuntimeTool.builder().capabilityType("builtin").capabilityId(900L)
                        .llmToolName("builtin_900").toolRef("builtin:write_secret_tool").build());
        assertNull(ctx.getToolCatalog().getByToolId(writeToolId));
    }

    private static ToolLibraryRuntime toolLibraryRuntime(SessionToolStateSpi state, RunContextStore store) {
        ToolLibraryRuntime runtime = new ToolLibraryRuntime();
        ReflectionTestUtils.setField(runtime, "stateSpi", state);
        ReflectionTestUtils.setField(runtime, "runContextStore", store);
        return runtime;
    }

    private static ToolExecutor executor(SessionToolStateSpi state, RunContextStore store) {
        ToolExecutor executor = new ToolExecutor(mock(List.class), mock(CapabilityBuiltinSpi.class),
                mock(CliExecutorService.class), mock(SessionTodoSpi.class),
                mock(ApplicationEventPublisher.class), mock(ClarificationSpi.class),
                mock(PendingWaitSpi.class), mock(DelegateService.class),
                mock(ToolResultReadService.class), mock(TaskMcpCredentialStore.class),
                mock(SessionUserTokenStore.class));
        ReflectionTestUtils.setField(executor, "toolLibraryRuntime", toolLibraryRuntime(state, store));
        return executor;
    }

    private static ContextPreparer preparer(List<BuiltinToolVO> builtins,
                                            ToolLoadingProperties props,
                                            SessionToolStateSpi state) {
        InstanceCapabilitySpi capabilitySpi = mock(InstanceCapabilitySpi.class);
        when(capabilitySpi.getCapabilitiesByInstance(anyLong())).thenReturn(List.of());
        CapabilityBuiltinSpi builtinSpi = mock(CapabilityBuiltinSpi.class);
        when(builtinSpi.listAutoIncludeBuiltinTools()).thenReturn(builtins);
        when(builtinSpi.listBuiltinTools()).thenReturn(List.of());
        SessionUserTokenStore tokenStore = mock(SessionUserTokenStore.class);
        when(tokenStore.get(anyLong())).thenReturn(null);
        ContextPreparer preparer = new ContextPreparer(capabilitySpi,
                mock(CapabilityMcpSpi.class), mock(McpHubSpi.class),
                mock(CapabilitySkillSpi.class), mock(SkillHubSpi.class),
                mock(CapabilityCliSpi.class), builtinSpi, new AgentRuntimeProperties(), tokenStore);
        ReflectionTestUtils.setField(preparer, "toolLoadingProperties", props);
        if (state != null) {
            ReflectionTestUtils.setField(preparer, "sessionToolStateSpi", state);
        }
        return preparer;
    }

    private static KernelContext prepare(ContextPreparer preparer, Long sessionId, Long tenantId,
                                         Long runId, String runMode) {
        RunVO run = new RunVO();
        run.setId(runId);
        run.setSessionId(sessionId);
        run.setTenantId(tenantId);
        run.setCompletionProtocol("IMPLICIT_TEXT");
        run.setRunMode(runMode);
        SessionVO session = new SessionVO();
        session.setId(sessionId);
        session.setTenantId(tenantId);
        session.setSessionType("CONSOLE");
        InstanceVO instance = new InstanceVO();
        instance.setId(1L);
        return preparer.prepare(run, ValidationResult.builder()
                .agentInstance(instance).session(session).build(), "hi");
    }

    private static List<BuiltinToolVO> tools(int count) {
        List<BuiltinToolVO> out = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            out.add(builtin(500L + i, "tool_" + (500 + i)));
        }
        return out;
    }

    private static List<BuiltinToolVO> toolsWithNamed(int count, String named) {
        List<BuiltinToolVO> out = tools(count);
        out.set(0, builtin(500L, named));
        out.set(1, builtin(501L, "file_read_extra"));
        return out;
    }

    private static BuiltinToolVO builtin(long id, String name) {
        BuiltinToolVO vo = new BuiltinToolVO();
        vo.setId(id);
        vo.setName(name);
        vo.setDescription("Description for " + name);
        vo.setParamSchema("{\"type\":\"object\",\"properties\":{\"arg\":{\"type\":\"string\"}}}");
        vo.setDisplayNameCn(name);
        vo.setDisplayNameEn(name);
        vo.setAccessMode("READ");
        vo.setSecurityLevel("L1");
        vo.setApprovalScope("SESSION");
        return vo;
    }

    /** In-memory SessionToolStateSpi with the same tenant/expiry semantics as the DB implementation. */
    private static final class FakeState implements SessionToolStateSpi {
        final Map<String, LoadedToolRecordVO> records = new LinkedHashMap<>();

        @Override
        public List<LoadedToolRecordVO> listActive(Long sessionId, Long tenantId, LocalDateTime now) {
            return records.values().stream()
                    .filter(r -> sessionId != null && sessionId.equals(r.getSessionId()))
                    .filter(r -> tenantId == null || tenantId.equals(r.getTenantId()))
                    .filter(r -> r.getExpiresAt() == null || r.getExpiresAt().isAfter(now))
                    .sorted(Comparator.comparing(LoadedToolRecordVO::getLoadedAt,
                            Comparator.nullsLast(Comparator.reverseOrder())))
                    .toList();
        }

        @Override
        public void load(Long sessionId, Long tenantId, Long runId, List<LoadedToolRecordVO> rows) {
            for (LoadedToolRecordVO row : rows) {
                records.put(row.getToolId(), row);
            }
        }

        @Override
        public void unload(Long sessionId, Long tenantId, List<String> toolIds) {
            for (String id : toolIds) {
                LoadedToolRecordVO r = records.get(id);
                if (r != null && sessionId != null && sessionId.equals(r.getSessionId())
                        && (tenantId == null || tenantId.equals(r.getTenantId()))) {
                    records.remove(id);
                }
            }
        }

        @Override
        public void deleteBySession(Long sessionId, Long tenantId) {
            records.values().removeIf(r -> sessionId != null && sessionId.equals(r.getSessionId())
                    && (tenantId == null || tenantId.equals(r.getTenantId())));
        }

        @Override
        public int cleanupExpired(LocalDateTime now, int limit) {
            int before = records.size();
            records.values().removeIf(r -> r.getExpiresAt() != null && !r.getExpiresAt().isAfter(now));
            return before - records.size();
        }
    }
}
