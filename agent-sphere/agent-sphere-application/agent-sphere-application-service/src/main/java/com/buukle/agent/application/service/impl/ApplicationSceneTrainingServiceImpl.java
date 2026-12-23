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
import com.buukle.agent.application.service.ApplicationSceneTrainingService;
import com.buukle.agent.application.service.ApplicationService;
import com.buukle.agent.application.service.support.ApplicationAccessPolicy;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SceneTrainingChatResult;
import com.buukle.agent.instance.spi.SceneTrainingMessageCommand;
import com.buukle.agent.instance.spi.SceneTrainingPort;
import com.buukle.agent.instance.spi.SceneTrainingSessionCommand;
import com.buukle.agent.instance.spi.SceneTrainingSessionInfo;
import com.buukle.agent.instance.spi.SessionSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.Objects;

@Service
@RequiredArgsConstructor
public class ApplicationSceneTrainingServiceImpl implements ApplicationSceneTrainingService {

    private static final String SCENE_TYPE_CHAT = "CHAT";
    private static final String STATUS_ACTIVE = ApplicationAccessPolicy.STATUS_ACTIVE;

    private final ApplicationService applicationService;
    private final ApplicationInstanceService applicationInstanceService;
    private final BizApplicationMapper applicationMapper;
    private final BizApplicationMemberMapper memberMapper;
    private final SessionSpi sessionSpi;
    private final ObjectProvider<SceneTrainingPort> trainingPortProvider;

    @Override
    public ApplicationTrainingSessionVO ensureSession(Long sceneId) {
        SceneContext context = requireTrainableContext(sceneId);
        ApplicationInstanceVO instance = applicationInstanceService.resolve(
                context.app().getId(), sceneId);
        if (instance == null || instance.instanceId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "chat agent instance is not configured for this scene");
        }
        SceneTrainingSessionInfo info = requirePort().ensureSceneSession(
                new SceneTrainingSessionCommand(
                        sceneId,
                        context.app().getId(),
                        instance.instanceId(),
                        context.app().getTenantId(),
                        ApplicationAccessPolicy.currentUserId(),
                        ApplicationAccessPolicy.currentUsername(),
                        sceneName(context.scene())));
        return new ApplicationTrainingSessionVO(
                info.sessionId(), sceneId, instance.instanceId(),
                instance.modelRouteId(), info.status());
    }

    @Override
    public ApplicationTrainingChatVO send(Long sceneId, Long sessionId,
                                          ApplicationTrainingMessageDTO dto) {
        if (dto == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "training message is required");
        }
        SceneContext context = requireTrainableContext(sceneId);
        Long instanceId = resolveInstanceId(context);
        requireOwnedTrainingSession(sceneId, sessionId, instanceId);
        SceneTrainingChatResult result = requirePort().send(sessionId,
                new SceneTrainingMessageCommand(dto.getMessage(), dto.getRunMode(),
                        dto.getModelRouteId(), dto.getReasoningEffort()));
        return new ApplicationTrainingChatVO(
                result == null ? null : result.runId(),
                result == null ? null : result.status());
    }

    @Override
    public void reset(Long sceneId, Long sessionId) {
        SceneContext context = requireTrainableContext(sceneId);
        Long instanceId = resolveInstanceId(context);
        requireOwnedTrainingSession(sceneId, sessionId, instanceId);
        requirePort().reset(sessionId);
    }

    private SceneContext requireTrainableContext(Long sceneId) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        if (!STATUS_ACTIVE.equalsIgnoreCase(scene.getStatus())
                || !SCENE_TYPE_CHAT.equalsIgnoreCase(scene.getSceneType())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "only active chat scenes support training");
        }
        ApplicationVO vo = applicationService.detail(scene.getApplicationId());
        if (!STATUS_ACTIVE.equalsIgnoreCase(vo.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application is not active");
        }
        BizApplication app = vo.getId() == null ? null : applicationMapper.selectById(vo.getId());
        if (app == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        ApplicationAccessPolicy.assertCanManage(app, memberMapper);
        return new SceneContext(scene, app);
    }

    private Long resolveInstanceId(SceneContext context) {
        ApplicationInstanceVO instance = applicationInstanceService.resolve(
                context.app().getId(), context.scene().getId());
        if (instance == null || instance.instanceId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "chat agent instance is not configured for this scene");
        }
        return instance.instanceId();
    }

    private void requireOwnedTrainingSession(Long sceneId, Long sessionId, Long instanceId) {
        if (sessionId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sessionId is required");
        }
        SessionVO session = sessionSpi.getSession(sessionId);
        String username = ApplicationAccessPolicy.currentUsername();
        if (session == null
                || !Objects.equals(sceneId, session.getSceneId())
                || !SessionType.TRAINING.equals(session.getSessionType())
                || !Objects.equals(username, session.getCreatedBy())
                || !Objects.equals(instanceId, session.getAgentInstanceId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "training session is not available for this scene");
        }
    }

    private SceneTrainingPort requirePort() {
        SceneTrainingPort port = trainingPortProvider.getIfAvailable();
        if (port == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "scene training runtime is unavailable");
        }
        return port;
    }

    private static String sceneName(ApplicationSceneVO scene) {
        if (StringUtils.hasText(scene.getName())) {
            return scene.getName();
        }
        return scene.getSceneKey();
    }

    private record SceneContext(ApplicationSceneVO scene, BizApplication app) {
    }
}
