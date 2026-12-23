package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationTrainingChatVO;
import com.buukle.agent.application.dtvo.ApplicationTrainingMessageDTO;
import com.buukle.agent.application.dtvo.ApplicationTrainingSessionVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.ApplicationService;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SceneTrainingChatResult;
import com.buukle.agent.instance.spi.SceneTrainingPort;
import com.buukle.agent.instance.spi.SceneTrainingSessionCommand;
import com.buukle.agent.instance.spi.SceneTrainingSessionInfo;
import com.buukle.agent.instance.spi.SessionSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ApplicationSceneTrainingServiceImplTest {

    private static final Long APP_ID = 1L;
    private static final Long SCENE_ID = 5L;
    private static final Long INSTANCE_ID = 88L;
    private static final Long TENANT_ID = 2L;
    private static final Long OWNER_ID = 7L;
    private static final String OWNER = "owner";
    private static final String STRANGER = "stranger";

    @Mock
    private ApplicationService applicationService;
    @Mock
    private ApplicationInstanceService applicationInstanceService;
    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationMemberMapper memberMapper;
    @Mock
    private SessionSpi sessionSpi;
    @Mock
    private ObjectProvider<SceneTrainingPort> trainingPortProvider;
    @Mock
    private SceneTrainingPort trainingPort;

    @InjectMocks
    private ApplicationSceneTrainingServiceImpl service;

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void nonOwnerMemberCannotTrainScene() {
        login(99L, STRANGER);
        stubSceneAndApp();
        when(memberMapper.selectCount(any())).thenReturn(0L);

        BizException error = assertThrows(BizException.class,
                () -> service.ensureSession(SCENE_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(trainingPort, never()).ensureSceneSession(any());
    }

    @Test
    void ownerCanEnsureSceneTrainingSession() {
        login(OWNER_ID, OWNER);
        stubSceneAndApp();
        when(applicationInstanceService.resolve(APP_ID, SCENE_ID)).thenReturn(
                new ApplicationInstanceVO(20L, APP_ID, SCENE_ID,
                        ResourceScope.USER, OWNER_ID, INSTANCE_ID,
                        "Scene agent", "ENABLED", 12L, "model", "provider",
                        "ACTIVE", null, null, null, null));
        when(trainingPortProvider.getIfAvailable()).thenReturn(trainingPort);
        when(trainingPort.ensureSceneSession(any()))
                .thenReturn(new SceneTrainingSessionInfo(500L, "ACTIVE"));

        ApplicationTrainingSessionVO result = service.ensureSession(SCENE_ID);

        assertEquals(500L, result.sessionId());
        assertEquals(SCENE_ID, result.sceneId());
        assertEquals(INSTANCE_ID, result.instanceId());
        assertEquals(12L, result.modelRouteId());
        ArgumentCaptor<SceneTrainingSessionCommand> captor =
                ArgumentCaptor.forClass(SceneTrainingSessionCommand.class);
        verify(trainingPort).ensureSceneSession(captor.capture());
        SceneTrainingSessionCommand command = captor.getValue();
        assertEquals(SCENE_ID, command.sceneId());
        assertEquals(APP_ID, command.applicationId());
        assertEquals(INSTANCE_ID, command.instanceId());
        assertEquals(OWNER, command.ownerUsername());
    }

    @Test
    void sendRejectsAnotherUsersTrainingSession() {
        login(OWNER_ID, OWNER);
        stubSceneAndApp();
        when(applicationInstanceService.resolve(APP_ID, SCENE_ID)).thenReturn(
                new ApplicationInstanceVO(20L, APP_ID, SCENE_ID,
                        ResourceScope.USER, OWNER_ID, INSTANCE_ID,
                        "Scene agent", "ENABLED", 12L, "model", "provider",
                        "ACTIVE", null, null, null, null));
        SessionVO foreign = new SessionVO();
        foreign.setId(501L);
        foreign.setSceneId(SCENE_ID);
        foreign.setSessionType(SessionType.TRAINING);
        foreign.setCreatedBy("other-user");
        foreign.setAgentInstanceId(INSTANCE_ID);
        when(sessionSpi.getSession(501L)).thenReturn(foreign);
        ApplicationTrainingMessageDTO dto = new ApplicationTrainingMessageDTO();
        dto.setMessage("hello");

        BizException error = assertThrows(BizException.class,
                () -> service.send(SCENE_ID, 501L, dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(trainingPort, never()).send(any(), any());
    }

    @Test
    void ownerSendDelegatesToSceneTrainingPort() {
        login(OWNER_ID, OWNER);
        stubSceneAndApp();
        when(applicationInstanceService.resolve(APP_ID, SCENE_ID)).thenReturn(
                new ApplicationInstanceVO(20L, APP_ID, SCENE_ID,
                        ResourceScope.USER, OWNER_ID, INSTANCE_ID,
                        "Scene agent", "ENABLED", 12L, "model", "provider",
                        "ACTIVE", null, null, null, null));
        SessionVO session = new SessionVO();
        session.setId(502L);
        session.setSceneId(SCENE_ID);
        session.setSessionType(SessionType.TRAINING);
        session.setCreatedBy(OWNER);
        session.setAgentInstanceId(INSTANCE_ID);
        when(sessionSpi.getSession(502L)).thenReturn(session);
        when(trainingPortProvider.getIfAvailable()).thenReturn(trainingPort);
        when(trainingPort.send(any(), any()))
                .thenReturn(new SceneTrainingChatResult(900L, "RUNNING"));
        ApplicationTrainingMessageDTO dto = new ApplicationTrainingMessageDTO();
        dto.setMessage("hello");

        ApplicationTrainingChatVO result = service.send(SCENE_ID, 502L, dto);

        assertEquals(900L, result.runId());
        assertEquals("RUNNING", result.status());
        verify(trainingPort).send(any(), any());
    }

    private void stubSceneAndApp() {
        ApplicationSceneVO scene = new ApplicationSceneVO();
        scene.setId(SCENE_ID);
        scene.setApplicationId(APP_ID);
        scene.setSceneKey("chat");
        scene.setName("Chat scene");
        scene.setSceneType("CHAT");
        scene.setStatus("ACTIVE");
        when(applicationService.scene(SCENE_ID)).thenReturn(scene);
        ApplicationVO vo = new ApplicationVO();
        vo.setId(APP_ID);
        vo.setStatus("ACTIVE");
        when(applicationService.detail(APP_ID)).thenReturn(vo);
        BizApplication app = new BizApplication();
        app.setId(APP_ID);
        app.setTenantId(TENANT_ID);
        app.setOwnerScope(ResourceScope.USER);
        app.setOwnerUserId(OWNER_ID);
        app.setCreatedBy(OWNER);
        app.setStatus("ACTIVE");
        when(applicationMapper.selectById(APP_ID)).thenReturn(app);
    }

    private static void login(Long userId, String username) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        TenantContext.set(TENANT_ID);
        TenantScopeHolder.start(new TenantScope(userId, username, TENANT_ID,
                Set.of(TENANT_ID), false, Set.of(TENANT_ID), true,
                TenantKind.ENTERPRISE, TENANT_ID, "/1/" + TENANT_ID + "/", 1));
    }
}
