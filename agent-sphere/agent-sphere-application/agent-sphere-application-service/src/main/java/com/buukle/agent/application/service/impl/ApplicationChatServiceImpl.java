package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.dtvo.ApplicationSceneSessionVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.service.ApplicationChatService;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.ApplicationService;
import com.buukle.agent.application.service.support.ApplicationAccessPolicy;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class ApplicationChatServiceImpl implements ApplicationChatService {

    private static final int MAX_TITLE = 255;
    private static final String SCENE_TYPE_CHAT = "CHAT";
    private static final String STATUS_ACTIVE = ApplicationAccessPolicy.STATUS_ACTIVE;

    private final ApplicationService applicationService;
    private final ApplicationInstanceService applicationInstanceService;
    private final SessionSpi sessionSpi;

    @Override
    public Long createSession(Long sceneId) {
        SceneContext context = requireActiveChatScene(sceneId);
        ApplicationSceneVO scene = context.scene();
        ApplicationVO app = context.app();
        ApplicationInstanceVO instance = applicationInstanceService.resolve(
                app.getId(), sceneId);
        if (instance == null || instance.instanceId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "chat agent instance is not configured for this scene");
        }

        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(instance.instanceId());
        dto.setTitle(title(app, scene));
        dto.setSessionType(SessionType.CONSOLE);
        dto.setSceneId(sceneId);
        dto.setContextData("{\"applicationId\":" + app.getId()
                + ",\"sceneId\":" + sceneId + "}");
        SessionVO session = sessionSpi.createSession(dto);
        return session.getId();
    }

    @Override
    public ApplicationInstanceVO sceneInstance(Long sceneId) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        if (!SCENE_TYPE_CHAT.equalsIgnoreCase(scene.getSceneType())) {
            return null;
        }
        return applicationInstanceService.current(scene.getApplicationId(), sceneId);
    }

    @Override
    public PageResult<ApplicationSceneSessionVO> sessions(Long sceneId, String keyword,
                                                          int page, int pageSize) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        String username = ApplicationAccessPolicy.currentUsername();
        PageResult<SessionVO> result = sessionSpi.pageSceneSessions(
                scene.getId(), username, keyword, page, pageSize);
        return PageResult.of(
                result.getRecords().stream().map(ApplicationChatServiceImpl::toSceneSessionVO).toList(),
                result.getTotal(), result.getPage(), result.getPageSize());
    }

    private SceneContext requireActiveChatScene(Long sceneId) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        if (!STATUS_ACTIVE.equalsIgnoreCase(scene.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application scene is not active");
        }
        if (!SCENE_TYPE_CHAT.equalsIgnoreCase(scene.getSceneType())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "only chat scenes support scene chat sessions");
        }
        ApplicationVO app = applicationService.detail(scene.getApplicationId());
        if (!STATUS_ACTIVE.equalsIgnoreCase(app.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application is not active");
        }
        return new SceneContext(scene, app);
    }

    private static ApplicationSceneSessionVO toSceneSessionVO(SessionVO session) {
        return new ApplicationSceneSessionVO(
                session.getId(),
                session.getTitle(),
                session.getSceneId(),
                session.getAgentInstanceId(),
                session.getAgentInstanceName(),
                session.getSessionType(),
                session.getStatus(),
                session.getSummary(),
                session.getCreatedAt(),
                session.getUpdatedAt(),
                session.getReadOnly());
    }

    private static String title(ApplicationVO app, ApplicationSceneVO scene) {
        String appName = StringUtils.hasText(app.getName()) ? app.getName() : app.getAppKey();
        String sceneName = StringUtils.hasText(scene.getName())
                ? scene.getName() : scene.getSceneKey();
        String title = appName + " / " + sceneName;
        return title.length() <= MAX_TITLE ? title : title.substring(0, MAX_TITLE);
    }

    private record SceneContext(ApplicationSceneVO scene, ApplicationVO app) {
    }
}
