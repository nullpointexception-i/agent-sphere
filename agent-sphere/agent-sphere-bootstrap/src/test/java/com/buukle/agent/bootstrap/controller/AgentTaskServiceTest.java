package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.bootstrap.support.TestMaps;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.chrome.UserConnectionRegistry;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.SessionTypeCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.tasks.domain.AgentTask;
import com.buukle.agent.tasks.domain.AgentTaskArtifact;
import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.buukle.agent.tasks.dtvo.TaskVO;
import com.buukle.agent.tasks.repository.AgentTaskArtifactMapper;
import com.buukle.agent.tasks.repository.AgentTaskMapper;
import com.buukle.agent.tasks.repository.TaskSharedInstanceMapper;
import com.buukle.agent.tasks.repository.TaskTenantMetadata;
import com.buukle.agent.tasks.repository.TaskTenantMetadataMapper;
import com.buukle.agent.tasks.service.TaskCallbackService;
import com.buukle.agent.tasks.service.TaskContractValidator;
import com.buukle.agent.common.mcp.TaskMcpCredentialStore;
import com.buukle.agent.tasks.service.impl.AgentTaskServiceImpl;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class AgentTaskServiceTest {

    private static final CallerAuth AUTH = CallerAuth.of("bole", "elvin", "sourcing");
    private static final CallerAuth BROWSER_AUTH = CallerAuth.of("bole", "elvin", "task");
    private static final String PROVIDER_CODE = "bole";
    private static final String TENANT_CODE = "acme";
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 5L;
    private static final String ORGANIZATION_PATH = "/1/2/5/";
    private static final int ORGANIZATION_DEPTH = 2;

    @Mock
    AgentTaskMapper taskMapper;
    @Mock
    AgentTaskArtifactMapper artifactMapper;
    @Mock
    TaskMcpCredentialStore taskMcpCredentialStore;
    @Mock
    InstanceSpi instanceSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    RunSpi runSpi;
    @Mock
    ChatRuntimeService chatRuntimeService;
    @Mock
    TaskCallbackService taskCallbackService;
    @Mock
    SsoIdentitySpi ssoIdentitySpi;
    @Mock
    TaskContractValidator contractValidator;
    @Mock
    AgentRuntimeProperties runtimeProperties;
    @Mock
    SystemConfigSpi systemConfigSpi;
    @Mock
    UserConnectionRegistry userConnectionRegistry;
    @Mock
    ExternalTenantResolver externalTenantResolver;
    @Mock
    TaskSharedInstanceMapper sharedInstanceMapper;
    @Mock
    TaskTenantMetadataMapper tenantMetadataMapper;

    @InjectMocks
    AgentTaskServiceImpl taskService;

    @BeforeAll
    static void initMpTableInfo() {
        // Unit tests have no MyBatis-Plus context: LambdaWrapper needs the entity TableInfo
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentTask.class);
    }

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(taskService, "pollInterval", Duration.ofDays(1));
        lenient().when(runtimeProperties.getRunner()).thenReturn(new AgentRuntimeProperties.RunnerConfig());
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
        com.buukle.agent.common.context.TenantContext.clear();
        com.buukle.agent.common.context.AuthContext.clear();
    }

    private void stubIdentity() {
        given(ssoIdentitySpi.resolveByCodeSubject("bole", "elvin"))
                .willReturn(ResolvedIdentityVO.of(1L, "elvin", "Elvin"));
        lenient().when(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .thenReturn(new ExternalTenantContext(
                        ENTERPRISE_ID, TENANT_CODE, "Acme", "ENTERPRISE", ENTERPRISE_ID));
    }

    private void stubSharedInstance(Long instanceId) {
        given(sharedInstanceMapper.selectEnabledInstanceId(
                org.mockito.ArgumentMatchers.eq(ENTERPRISE_ID),
                any(),
                org.mockito.ArgumentMatchers.eq(ResourceScope.ENTERPRISE),
                org.mockito.ArgumentMatchers.eq(InstanceEnum.STATUS_ENABLED)))
                .willReturn(instanceId);
    }

    private InstanceVO instance(long id) {
        InstanceVO instance = new InstanceVO();
        instance.setId(id);
        instance.setStatus("ENABLED");
        instance.setBusinessType("sourcing");
        instance.setCreatedBy("elvin");
        instance.setTenantId(2L);
        return instance;
    }

    @Test
    void submit_shouldPersistResolveInstanceAndStartRun() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("整理月报");
        dto.setContext(json(TestMaps.map("month", "2026-04")));
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);

        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);

        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        TaskVO vo = taskService.submit(dto, AUTH);

        assertNotNull(vo);
        assertEquals("RUNNING", vo.getStatus());
        assertEquals(2L, vo.getInstanceId());
        assertEquals(11L, vo.getSessionId());
        assertEquals(22L, vo.getRunId());

        ArgumentCaptor<CreateSessionDTO> sessionCaptor = ArgumentCaptor.forClass(CreateSessionDTO.class);
        verify(sessionSpi).createSession(sessionCaptor.capture());
        assertEquals(SessionTypeCodes.TASK, sessionCaptor.getValue().getSessionType());
        verify(externalTenantResolver).resolveForCaller(PROVIDER_CODE, 1L);

        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskMapper).updateById(taskCaptor.capture());
        AgentTask saved = taskCaptor.getValue();
        assertEquals("RUNNING", saved.getStatus());
        assertEquals("{\"month\":\"2026-04\"}", saved.getContextJson());
        assertEquals("elvin", saved.getCreatedBy());
    }

    @Test
    void submit_shouldWriteTaskAndStartRunInsideInstanceTenant() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("整理月报");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);

        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);

        AtomicLong tenantAtInsert = new AtomicLong();
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            tenantAtInsert.set(TenantScopeHolder.currentTenantId());
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        taskService.submit(dto, AUTH);

        assertEquals(2L, tenantAtInsert.get());
        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskMapper).insert(taskCaptor.capture());
        assertEquals(2L, taskCaptor.getValue().getTenantId());
        // The scope must not leak into the next request on this thread.
        assertNull(TenantScopeHolder.get());
    }

    @Test
    void submit_withoutEnabledBusinessInstance_shouldThrow() {
        stubIdentity();
        given(sharedInstanceMapper.selectEnabledInstanceId(any(), any(), any(), any())).willReturn(null);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("写总结");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        assertThrows(BizException.class, () -> taskService.submit(dto, AUTH));
    }

    @Test
    void submit_invalidIdentity_shouldThrow() {
        given(ssoIdentitySpi.resolveByCodeSubject("bole", "elvin")).willReturn(null);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("写总结");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        assertThrows(BizException.class, () -> taskService.submit(dto, AUTH));
    }

    @Test
    void submit_extensionVersionTooLow_shouldRejectBeforeCreatingTask() {
        stubIdentity();
        given(systemConfigSpi.get(SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION)).willReturn("1.0.171");
        given(userConnectionRegistry.pick("elvin")).willReturn(selection("1.0.160"));

        assertThrows(BizException.class, () -> taskService.submit(browserDto(), BROWSER_AUTH));

        verify(taskMapper, never()).insert(any(AgentTask.class));
        verify(sharedInstanceMapper, never()).selectEnabledInstanceId(any(), any(), any(), any());
    }

    /** Old extensions do not report a version: with a minimum configured they must be rejected. */
    @Test
    void submit_extensionVersionUnknown_shouldRejectWhenMinimumConfigured() {
        stubIdentity();
        given(systemConfigSpi.get(SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION)).willReturn("1.0.171");
        given(userConnectionRegistry.pick("elvin")).willReturn(selection(null));

        assertThrows(BizException.class, () -> taskService.submit(browserDto(), BROWSER_AUTH));

        verify(taskMapper, never()).insert(any(AgentTask.class));
    }

    @Test
    void submit_extensionVersionMeetsMinimum_shouldProceed() {
        stubIdentity();
        given(systemConfigSpi.get(SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION)).willReturn("1.0.171");
        given(userConnectionRegistry.pick("elvin")).willReturn(selection("1.0.171"));
        stubSharedInstance(2L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        assertNotNull(taskService.submit(browserDto(), BROWSER_AUTH));

        verify(taskMapper).insert(any(AgentTask.class));
    }

    @Test
    void submit_desktopEmbeddedBrowser_skipsExtensionVersionGate() {
        stubIdentity();
        given(systemConfigSpi.get(SystemConfigKeys.PLUGIN_MIN_EXTENSION_VERSION)).willReturn("1.0.171");
        UserConnectionRegistry.ConnectionView view = new UserConnectionRegistry.ConnectionView(
                "desktop-1", "desktop:1", "Desktop", "DESKTOP_EMBEDDED", "1.0.10", 1000L,
                System.currentTimeMillis());
        given(userConnectionRegistry.pick("elvin")).willReturn(new UserConnectionRegistry.Selection(
                UserConnectionRegistry.SelectionState.OK, view, List.of(view), null));
        stubSharedInstance(2L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        assertNotNull(taskService.submit(browserDto(), BROWSER_AUTH));

        verify(taskMapper).insert(any(AgentTask.class));
    }

    @Test
    void submit_extensionVersionUnset_shouldSkipGate() {
        stubIdentity();
        stubSharedInstance(2L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        assertNotNull(taskService.submit(browserDto(), BROWSER_AUTH));
    }

    private static CreateTaskDTO browserDto() {
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("整理月报");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("task");
        return dto;
    }

    private static InstanceVO browserInstance(long id) {
        InstanceVO instance = new InstanceVO();
        instance.setId(id);
        instance.setStatus("ENABLED");
        instance.setBusinessType("task");
        instance.setCreatedBy("elvin");
        instance.setTenantId(2L);
        return instance;
    }

    private static UserConnectionRegistry.Selection selection(String extensionVersion) {
        UserConnectionRegistry.ConnectionView view = new UserConnectionRegistry.ConnectionView(
                "c1", "d1", "Chrome", "WIDGET", extensionVersion, 1000L, System.currentTimeMillis());
        return new UserConnectionRegistry.Selection(
                UserConnectionRegistry.SelectionState.OK, view, List.of(view), null);
    }

    @Test
    void stop_shouldCancelRunningTask() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(2L);
        task.setSessionId(11L);
        task.setRunId(22L);
        given(taskMapper.selectById(7L)).willReturn(task);
        given(instanceSpi.getInstanceShared(2L)).willReturn(instance(2L));
        given(taskMapper.update(isNull(), any())).willReturn(1);

        taskService.stop(7L, AUTH);

        ArgumentCaptor<AgentTask> captor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskCallbackService).notifyTerminal(captor.capture());
        assertEquals("CANCELLED", captor.getValue().getStatus());
        verify(chatRuntimeService).stopRun(11L, 22L);
    }

    @Test
    void stop_setsTaskOwnerContextForRunCancellation() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(2L);
        task.setSessionId(11L);
        task.setRunId(22L);
        given(taskMapper.selectById(7L)).willReturn(task);
        given(instanceSpi.getInstanceShared(2L)).willReturn(instance(2L));
        given(taskMapper.update(isNull(), any())).willReturn(1);

        java.util.concurrent.atomic.AtomicReference<String> ctxAtCall =
                new java.util.concurrent.atomic.AtomicReference<>("");
        doAnswer(inv -> {
            ctxAtCall.set(com.buukle.agent.common.context.AuthContext.getUsername());
            return null;
        }).when(chatRuntimeService).stopRun(eq(11L), eq(22L));

        taskService.stop(7L, AUTH);

        // Cancelling a run must execute as the task creator (otherwise assertSessionOwnership throws FORBIDDEN and it is swallowed)
        assertEquals("elvin", ctxAtCall.get());
        // Context has been cleared after the call
        assertNull(com.buukle.agent.common.context.AuthContext.getUsername());
        verify(chatRuntimeService).stopRun(11L, 22L);
    }

    @Test
    void stop_otherUsersTask_shouldThrow() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("someone-else");
        given(taskMapper.selectById(7L)).willReturn(task);

        assertThrows(BizException.class, () -> taskService.stop(7L, AUTH));
    }

    @Test
    void submit_shouldSendAutonomousMessageWithoutClarification() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("整理月报");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);

        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);

        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        taskService.submit(dto, AUTH);

        ArgumentCaptor<SendMessageDTO> messageCaptor = ArgumentCaptor.forClass(SendMessageDTO.class);
        verify(chatRuntimeService).chat(anyLong(), messageCaptor.capture());
        SendMessageDTO sent = messageCaptor.getValue();
        assertEquals(Boolean.TRUE, sent.getNoClarification());
        org.junit.jupiter.api.Assertions.assertTrue(sent.getMessage().contains("整理月报"));
        org.junit.jupiter.api.Assertions.assertTrue(sent.getMessage().contains("do NOT ask the user"));
    }

    /**
     * The [task config] section must render as Markdown subsections, not JSON.
     *
     * <p>config holds instructions for the model to execute; JSON quotes and braces make the model read it as data,
     * and long-sentence rules are harder to follow. This assertion directly guards against "regressing to JSON".
     */
    @Test
    void submit_shouldRenderTaskConfigAsMarkdownSections() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("寻访候选人");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");
        java.util.Map<String, Object> section = new java.util.LinkedHashMap<>();
        section.put("title", "硬性门槛（必要条件，任一不满足即不得收藏）");
        section.put("body", "学历符合其一：bachelor；期望薪资 ≥ 30K。");
        dto.setConfig(json(TestMaps.map("sections", java.util.List.of(section))));
        dto.setExpectedOutput(json(TestMaps.map(
                "type", "object",
                "properties", TestMaps.map("status", TestMaps.map("type", "string")))));

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        taskService.submit(dto, AUTH);

        ArgumentCaptor<SendMessageDTO> messageCaptor = ArgumentCaptor.forClass(SendMessageDTO.class);
        verify(chatRuntimeService).chat(anyLong(), messageCaptor.capture());
        String prompt = messageCaptor.getValue().getMessage();

        assertTrue(prompt.contains("### 硬性门槛（必要条件，任一不满足即不得收藏）"), prompt);
        assertTrue(prompt.contains("学历符合其一：bachelor"), prompt);
        // No JSON structure may remain (braces / the title field name)
        assertFalse(prompt.contains("{\"sections\""), prompt);
        assertFalse(prompt.contains("\"title\""), prompt);
        // The expected output is a JSON Schema and must stay verbatim (the model needs the literal schema to produce a compliant structure)
        assertTrue(prompt.contains("[EXPECTED OUTPUT]"), prompt);
        assertTrue(prompt.contains("\"type\":\"object\""), prompt);
    }

    @Test
    void submit_shouldPersistCallbackUrl() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("寻访任务");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");
        dto.setCallbackUrl("https://callback.example/api/v1/tasks/callback");

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);

        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);

        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });

        taskService.submit(dto, AUTH);

        ArgumentCaptor<AgentTask> insertCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskMapper).insert(insertCaptor.capture());
        AgentTask inserted = insertCaptor.getValue();
        assertEquals("elvin", inserted.getCreatedBy());
        assertEquals("https://callback.example/api/v1/tasks/callback", inserted.getCallbackUrl());
    }

    @Test
    void get_notFound_shouldThrow() {
        given(taskMapper.selectById(99L)).willReturn(null);

        assertThrows(BizException.class, () -> taskService.get(99L, null, null, AUTH));
    }

    @Test
    void get_notOwner_shouldThrow() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("someone-else");
        given(taskMapper.selectById(7L)).willReturn(task);

        assertThrows(BizException.class, () -> taskService.get(7L, null, null, AUTH));
    }

    @Test
    void submit_chatThrows_shouldMarkFailedAndRethrow() {
        stubIdentity();
        stubSharedInstance(2L);

        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("整理月报");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);

        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class)))
                .willThrow(new RuntimeException("boom"));

        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });
        AgentTask persisted = new AgentTask();
        persisted.setId(1L);
        persisted.setStatus("QUEUED");
        given(taskMapper.selectById(1L)).willReturn(persisted);
        given(taskMapper.update(isNull(), any())).willReturn(1);

        assertThrows(RuntimeException.class, () -> taskService.submit(dto, AUTH));

        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskCallbackService).notifyTerminal(taskCaptor.capture());
        AgentTask failed = taskCaptor.getValue();
        assertEquals("FAILED", failed.getStatus());
        org.junit.jupiter.api.Assertions.assertTrue(failed.getResultJson().contains("boom"));
    }

    // ---------- Two-phase "structured distillation" ----------

    private AgentTask taskWithContract(long id, long runId) {
        AgentTask task = new AgentTask();
        task.setId(id);
        task.setSessionId(11L);
        task.setRunId(runId);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setExpectedOutputJson("{\"type\":\"object\",\"required\":[\"status\",\"candidates\"],\"properties\":{\"status\":{\"type\":\"string\"},\"candidates\":{\"type\":\"array\"}}}");
        return task;
    }

    private com.buukle.agent.instance.dtvo.vo.RunVO run(long id, String status, String reply) {
        com.buukle.agent.instance.dtvo.vo.RunVO r = new com.buukle.agent.instance.dtvo.vo.RunVO();
        r.setId(id);
        r.setStatus(status);
        r.setAssistantReply(reply);
        return r;
    }

    @Test
    void extract_passesValidation_savesArtifactAndTerminates() {
        AgentTask task = taskWithContract(1L, 10L);
        given(taskMapper.selectById(1L)).willReturn(task);
        com.buukle.agent.instance.dtvo.vo.RunVO execute = run(10L, "COMPLETED", "执行完成");
        com.buukle.agent.instance.dtvo.vo.RunVO extract = run(20L, "COMPLETED", "{\"status\":\"SUCCESS\",\"candidates\":[]}");

        boolean executeDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase", task, "execute", 10L, execute);
        assertEquals(false, executeDone);
        verify(chatRuntimeService).chat(eq(11L), any(SendMessageDTO.class));

        AgentTask afterExtract = taskWithContract(1L, 20L);
        given(taskMapper.selectById(1L)).willReturn(afterExtract);
        given(contractValidator.validate(any(), eq("{\"status\":\"SUCCESS\",\"candidates\":[]}")))
                .willReturn(List.of());

        boolean extractDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase", afterExtract, "extract", 20L, extract);
        assertEquals(true, extractDone);

        ArgumentCaptor<AgentTaskArtifact> artifactCaptor = ArgumentCaptor.forClass(AgentTaskArtifact.class);
        verify(artifactMapper).insert(artifactCaptor.capture());
        assertEquals("{\"status\":\"SUCCESS\",\"candidates\":[]}", artifactCaptor.getValue().getContent());
        assertEquals("task_contract", artifactCaptor.getValue().getArtifactType());
    }

    @Test
    void extract_invalid_triggersRefine() {
        AgentTask task = taskWithContract(1L, 10L);
        given(taskMapper.selectById(1L)).willReturn(task);
        com.buukle.agent.instance.dtvo.vo.RunVO execute = run(10L, "COMPLETED", "执行完成");

        boolean executeDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase", task, "execute", 10L, execute);
        assertEquals(false, executeDone);
        verify(chatRuntimeService).chat(eq(11L), any(SendMessageDTO.class));

        AgentTask afterExtract = taskWithContract(1L, 20L);
        given(taskMapper.selectById(1L)).willReturn(afterExtract);
        given(contractValidator.validate(any(), eq("{\"status\":\"bad\"}")))
                .willReturn(List.of("required property 'candidates' not found"));

        boolean extractDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase",
                afterExtract, "extract", 20L, run(20L, "COMPLETED", "{\"status\":\"bad\"}"));
        assertEquals(false, extractDone);
        // Trigger a third correction run
        verify(chatRuntimeService, org.mockito.Mockito.times(2)).chat(eq(11L), any(SendMessageDTO.class));
    }

    @Test
    void refine_stillInvalid_fallsBackWithoutRetry() {
        AgentTask task = taskWithContract(1L, 30L);
        given(taskMapper.selectById(1L)).willReturn(task);
        given(contractValidator.validate(any(), eq("{\"status\":\"still-bad\"}")))
                .willReturn(List.of("still invalid"));
        given(taskMapper.update(isNull(), any())).willReturn(1);

        boolean refineDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase",
                task, "refine", 30L, run(30L, "COMPLETED", "{\"status\":\"still-bad\"}"));
        assertEquals(true, refineDone);
        verify(chatRuntimeService, never()).chat(anyLong(), any(SendMessageDTO.class));
        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskCallbackService).notifyTerminal(taskCaptor.capture());
        assertEquals("COMPLETED", taskCaptor.getValue().getStatus());
        org.junit.jupiter.api.Assertions.assertTrue(taskCaptor.getValue().getResultJson().contains("still-bad"));
    }

    @Test
    void execute_loopCapped_failsTaskWithoutExtraction() {
        AgentTask task = taskWithContract(1L, 10L);
        given(taskMapper.selectById(1L)).willReturn(task);
        given(taskMapper.update(isNull(), any())).willReturn(1);
        RunVO loopCapped = run(10L, "COMPLETED", "部分结果");
        loopCapped.setLoopCapped(true);

        boolean executeDone = ReflectionTestUtils.invokeMethod(taskService, "handleCompletedPhase",
                task, "execute", 10L, loopCapped);
        assertEquals(true, executeDone);
        verify(chatRuntimeService, never()).chat(anyLong(), any(SendMessageDTO.class));
        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskCallbackService).notifyTerminal(taskCaptor.capture());
        assertEquals("FAILED", taskCaptor.getValue().getStatus());
        // resultJson must carry the run's actual output instead of just an unrelated error string —
        // production tasks 360/362 received only {"error":"run loop limit reached"},
        // and the model's structured conclusion was dropped entirely. The failure reason now lives in remark.
        org.junit.jupiter.api.Assertions.assertTrue(taskCaptor.getValue().getResultJson().contains("部分结果"),
                "loop cap 失败也必须让业务方看到 run 产出");
        org.junit.jupiter.api.Assertions.assertNotNull(taskCaptor.getValue().getRemark(),
                "失败原因要写进 remark（此前线上全部为空串）");
    }

    @Test
    void submit_internalCallerWithoutTenantContext_shouldThrowForbidden() {
        com.buukle.agent.common.context.AuthContext.setUsername("admin");
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("write summary");
        dto.setBusinessType("sourcing");

        BizException ex = assertThrows(BizException.class,
                () -> taskService.submit(dto, CallerAuth.of(null, null, "sourcing")));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(externalTenantResolver, never()).resolveForCaller(any(), any());
        verify(taskMapper, never()).insert(any(AgentTask.class));
    }

    @Test
    void submit_internalCallerResolvesTenantFromCurrentScope() {
        com.buukle.agent.common.context.AuthContext.setUserId(9L);
        com.buukle.agent.common.context.AuthContext.setUsername("admin");
        com.buukle.agent.common.context.AuthContext.setDisplayName("Admin");
        com.buukle.agent.common.context.TenantContext.set(ENTERPRISE_ID);
        TenantScopeHolder.start(new TenantScope(
                9L, "admin", ENTERPRISE_ID, java.util.Set.of(ENTERPRISE_ID), false,
                java.util.Set.of(ENTERPRISE_ID), true, TenantKind.ENTERPRISE,
                ENTERPRISE_ID, "/1/2/", 1));
        stubSharedInstance(2L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willReturn(session);
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("internal task");
        dto.setBusinessType("sourcing");

        TaskVO vo = taskService.submit(dto, CallerAuth.of(null, null, "sourcing"));

        assertEquals(1L, vo.getId());
        assertEquals(2L, vo.getInstanceId());
        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskMapper).insert(taskCaptor.capture());
        assertEquals(ENTERPRISE_ID, taskCaptor.getValue().getTenantId());
        assertEquals("admin", taskCaptor.getValue().getCreatedBy());
        verify(externalTenantResolver, never()).resolveForCaller(any(), any());
        verify(ssoIdentitySpi, never()).resolveByCodeSubject(any(), any());
        assertNull(TenantScopeHolder.get());
        assertNull(com.buukle.agent.common.context.TenantContext.get());
        assertNull(com.buukle.agent.common.context.AuthContext.getUsername());
    }

    @Test
    void submit_unboundProvider_shouldThrowParamInvalid() {
        stubIdentity();
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willThrow(new BizException(CommonErrorCode.PARAM_INVALID,
                        "Identity provider is not found, disabled, or unbound to a tenant: bole"));
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("write summary");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        BizException ex = assertThrows(BizException.class, () -> taskService.submit(dto, AUTH));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(externalTenantResolver).resolveForCaller(PROVIDER_CODE, 1L);
        verify(taskMapper, never()).insert(any(AgentTask.class));
    }

    @Test
    void submit_nonMemberProviderTenant_shouldThrowForbidden() {
        stubIdentity();
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willThrow(new BizException(CommonErrorCode.FORBIDDEN,
                        "Caller is not an active member of tenant: acme"));
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("write summary");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        BizException ex = assertThrows(BizException.class, () -> taskService.submit(dto, AUTH));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).insert(any(AgentTask.class));
    }

    @Test
    void submit_orgTenant_shouldResolveRootInstanceAndUseExecutionTenantForTask() {
        stubIdentity();
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willReturn(new ExternalTenantContext(
                        ORGANIZATION_ID, "org-a", "Org A", "ORGANIZATION", ENTERPRISE_ID));
        TaskTenantMetadata metadata = new TaskTenantMetadata();
        metadata.setId(ORGANIZATION_ID);
        metadata.setTenantKind("ORGANIZATION");
        metadata.setRootEnterpriseId(ENTERPRISE_ID);
        metadata.setPath(ORGANIZATION_PATH);
        metadata.setDepth(ORGANIZATION_DEPTH);
        given(tenantMetadataMapper.selectById(ORGANIZATION_ID)).willReturn(metadata);
        given(sharedInstanceMapper.selectEnabledInstanceId(
                ENTERPRISE_ID, "sourcing", ResourceScope.ENTERPRISE,
                InstanceEnum.STATUS_ENABLED)).willReturn(33L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        AtomicReference<CreateSessionDTO> sessionDtoCaptor = new AtomicReference<>();
        given(sessionSpi.createSession(any(CreateSessionDTO.class))).willAnswer(inv -> {
            sessionDtoCaptor.set(inv.getArgument(0));
            return session;
        });
        ChatMessageResponseVO chatResp = new ChatMessageResponseVO();
        chatResp.setRunId(22L);
        given(chatRuntimeService.chat(anyLong(), any(SendMessageDTO.class))).willReturn(chatResp);
        AtomicReference<TenantScope> scopeAtInsert = new AtomicReference<>();
        AtomicReference<Long> tenantContextAtInsert = new AtomicReference<>();
        given(taskMapper.insert(any(AgentTask.class))).willAnswer(inv -> {
            scopeAtInsert.set(TenantScopeHolder.get());
            tenantContextAtInsert.set(com.buukle.agent.common.context.TenantContext.get());
            inv.<AgentTask>getArgument(0).setId(1L);
            return 1;
        });
        CreateTaskDTO dto = new CreateTaskDTO();
        dto.setGoal("monthly report");
        dto.setCode("bole");
        dto.setSubject("elvin");
        dto.setBusinessType("sourcing");

        TaskVO vo = taskService.submit(dto, AUTH);

        assertEquals(33L, vo.getInstanceId());
        ArgumentCaptor<AgentTask> taskCaptor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskMapper).insert(taskCaptor.capture());
        AgentTask inserted = taskCaptor.getValue();
        assertEquals(ORGANIZATION_ID, inserted.getTenantId());
        assertEquals(33L, inserted.getInstanceId());
        assertEquals("elvin", inserted.getCreatedBy());
        assertEquals(33L, sessionDtoCaptor.get().getAgentInstanceId());
        assertEquals(SessionTypeCodes.TASK, sessionDtoCaptor.get().getSessionType());
        TenantScope scope = scopeAtInsert.get();
        assertNotNull(scope);
        assertEquals(ORGANIZATION_ID, scope.currentTenantId());
        assertEquals("ORGANIZATION", scope.tenantKind());
        assertEquals(ENTERPRISE_ID, scope.rootEnterpriseId());
        assertEquals(ORGANIZATION_PATH, scope.path());
        assertEquals(ORGANIZATION_DEPTH, scope.depth());
        assertEquals(ORGANIZATION_ID, tenantContextAtInsert.get());
        verify(sharedInstanceMapper).selectEnabledInstanceId(
                ENTERPRISE_ID, "sourcing", ResourceScope.ENTERPRISE,
                InstanceEnum.STATUS_ENABLED);
    }

    @Test
    void get_blankCallerWithoutInternalContext_shouldThrowUnauthorized() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.get(7L, null, null, CallerAuth.of(" ", " ", "sourcing")));

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
    }

    @Test
    void get_unresolvedProviderTenant_shouldThrowParamInvalid() {
        stubIdentity();
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willThrow(new BizException(CommonErrorCode.PARAM_INVALID,
                        "Identity provider is not found, disabled, or unbound to a tenant: bole"));
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.get(7L, null, null, AUTH));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(instanceSpi, never()).getInstanceShared(any());
    }

    @Test
    void get_wrongTenant_shouldThrowForbidden() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ORGANIZATION_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.get(7L, null, null, AUTH));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(instanceSpi, never()).getInstanceShared(any());
    }

    @Test
    void get_shouldValidateTenantAndReturnTask() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(2L);
        task.setStatus("COMPLETED");
        given(taskMapper.selectById(7L)).willReturn(task);
        given(instanceSpi.getInstanceShared(2L)).willReturn(instance(2L));

        TaskVO vo = taskService.get(7L, null, null, AUTH);

        assertEquals(7L, vo.getId());
        assertEquals("COMPLETED", vo.getStatus());
        verify(externalTenantResolver).resolveForCaller(PROVIDER_CODE, 1L);
        verify(instanceSpi).getInstanceShared(2L);
    }

    @Test
    void stop_wrongTenant_shouldThrowForbidden() {
        stubIdentity();
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ORGANIZATION_ID);
        task.setInstanceId(2L);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.stop(7L, AUTH));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).update(isNull(), any());
        verify(chatRuntimeService, never()).stopRun(anyLong(), anyLong());
    }

    @Test
    void getMine_shouldReturnOwnedTaskWithinTenant() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(2L);
        task.setSessionId(11L);
        task.setStatus("COMPLETED");
        given(taskMapper.selectById(7L)).willReturn(task);

        TaskVO vo = taskService.getMine(7L, null, null, "elvin", ENTERPRISE_ID);

        assertEquals(7L, vo.getId());
        assertEquals("COMPLETED", vo.getStatus());
    }

    @Test
    void getMine_otherUsersTask_shouldThrowForbidden() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("someone-else");
        task.setTenantId(ENTERPRISE_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.getMine(7L, null, null, "elvin", ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void getMine_wrongTenant_shouldThrowForbidden() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setCreatedBy("elvin");
        task.setTenantId(ORGANIZATION_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.getMine(7L, null, null, "elvin", ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
    }

    @Test
    void getMine_blankUsername_shouldThrowUnauthorized() {
        BizException ex = assertThrows(BizException.class,
                () -> taskService.getMine(7L, null, null, " ", ENTERPRISE_ID));

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).selectById(any());
    }

    @Test
    void stopMine_shouldCancelOwnedTask() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(2L);
        task.setSessionId(11L);
        task.setRunId(22L);
        given(taskMapper.selectById(7L)).willReturn(task);
        given(taskMapper.update(isNull(), any())).willReturn(1);

        taskService.stopMine(7L, "elvin", ENTERPRISE_ID);

        ArgumentCaptor<AgentTask> captor = ArgumentCaptor.forClass(AgentTask.class);
        verify(taskCallbackService).notifyTerminal(captor.capture());
        assertEquals("CANCELLED", captor.getValue().getStatus());
        verify(chatRuntimeService).stopRun(11L, 22L);
    }

    @Test
    void stopMine_otherUsersTask_shouldThrowForbidden() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("someone-else");
        task.setTenantId(ENTERPRISE_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.stopMine(7L, "elvin", ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).update(isNull(), any());
    }

    @Test
    void stopMine_wrongTenant_shouldThrowForbidden() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ORGANIZATION_ID);
        given(taskMapper.selectById(7L)).willReturn(task);

        BizException ex = assertThrows(BizException.class,
                () -> taskService.stopMine(7L, "elvin", ENTERPRISE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).update(isNull(), any());
    }

    @Test
    void pageMine_filtersByOwnerTenantInstanceKeywordStatusAndClampsPage() {
        AgentTask task = new AgentTask();
        task.setId(7L);
        task.setGoal("Monthly report");
        task.setStatus("RUNNING");
        task.setCreatedBy("elvin");
        task.setTenantId(ENTERPRISE_ID);
        task.setInstanceId(5L);
        task.setSessionId(11L);
        Page<AgentTask> mpPage = new Page<>(1, 100, 1);
        mpPage.setRecords(List.of(task));
        given(taskMapper.selectPage(any(Page.class), any())).willReturn(mpPage);
        given(instanceSpi.instanceNames(any())).willReturn(KeyedList.fromEntries(
                List.of(new KeyedValue<>(5L, "Instance 5"))));
        given(sessionSpi.sessionTitles(any())).willReturn(KeyedList.fromEntries(
                List.of(new KeyedValue<>(11L, "Session 11"))));

        PageResult<TaskVO> result = taskService.pageMine(
                "report", "RUNNING", 5L, 0, 500, ENTERPRISE_ID, "elvin");

        assertEquals(1, result.getRecords().size());
        assertEquals(1L, result.getTotal());
        assertEquals(1L, result.getPage());
        assertEquals(100L, result.getPageSize());
        TaskVO vo = result.getRecords().get(0);
        assertEquals("Instance 5", vo.getInstanceName());
        assertEquals("Session 11", vo.getSessionTitle());

        ArgumentCaptor<Page<AgentTask>> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper<AgentTask>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(taskMapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("instance_id"));
        assertTrue(sql.contains("goal"));
        assertTrue(sql.contains("status"));
        assertTrue(params.contains("elvin"));
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(5L));
        assertTrue(params.contains("RUNNING"));
        assertTrue(params.contains("%report%"));
    }

    @Test
    void pageMine_blankUsername_shouldThrowUnauthorized() {
        BizException ex = assertThrows(BizException.class,
                () -> taskService.pageMine(null, null, null, 1, 20, ENTERPRISE_ID, " "));

        assertEquals(CommonErrorCode.UNAUTHORIZED.getCode(), ex.getErrorCode());
        verify(taskMapper, never()).selectPage(any(), any());
    }

    @Test
    void runAsTaskTenant_buildsCompleteTenantScopeForScheduler() {
        TaskTenantMetadata metadata = new TaskTenantMetadata();
        metadata.setId(ORGANIZATION_ID);
        metadata.setTenantKind("ORGANIZATION");
        metadata.setRootEnterpriseId(ENTERPRISE_ID);
        metadata.setPath(ORGANIZATION_PATH);
        metadata.setDepth(ORGANIZATION_DEPTH);
        given(tenantMetadataMapper.selectById(ORGANIZATION_ID)).willReturn(metadata);
        AgentTask task = new AgentTask();
        task.setId(9L);
        task.setTenantId(ORGANIZATION_ID);
        task.setCreatedBy("elvin");
        AtomicReference<TenantScope> capturedScope = new AtomicReference<>();
        AtomicReference<Long> capturedTenantContext = new AtomicReference<>();
        AtomicReference<String> capturedUsername = new AtomicReference<>();

        Runnable action = () -> {
            capturedScope.set(TenantScopeHolder.get());
            capturedTenantContext.set(com.buukle.agent.common.context.TenantContext.get());
            capturedUsername.set(com.buukle.agent.common.context.AuthContext.getUsername());
        };
        ReflectionTestUtils.invokeMethod(taskService, "runAsTaskTenant", task, action);

        TenantScope scope = capturedScope.get();
        assertNotNull(scope);
        assertEquals(ORGANIZATION_ID, scope.currentTenantId());
        assertEquals("ORGANIZATION", scope.tenantKind());
        assertEquals(ENTERPRISE_ID, scope.rootEnterpriseId());
        assertEquals(ORGANIZATION_PATH, scope.path());
        assertEquals(ORGANIZATION_DEPTH, scope.depth());
        assertEquals(ORGANIZATION_ID, capturedTenantContext.get());
        assertEquals("elvin", capturedUsername.get());
        assertNull(TenantScopeHolder.get());
        assertNull(com.buukle.agent.common.context.TenantContext.get());
        assertNull(com.buukle.agent.common.context.AuthContext.getUsername());
    }

    private static com.fasterxml.jackson.databind.JsonNode json(java.util.Map<String, Object> value) {
        return new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(value);
    }
}
