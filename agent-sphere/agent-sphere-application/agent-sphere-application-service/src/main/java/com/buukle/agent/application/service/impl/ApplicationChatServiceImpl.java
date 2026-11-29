package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.service.ApplicationChatService;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.ApplicationService;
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

    private final ApplicationService applicationService;
    private final ApplicationInstanceService applicationInstanceService;
    private final SessionSpi sessionSpi;

    @Override
    public Long createSession(Long sceneId) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        ApplicationVO app = applicationService.detail(scene.getApplicationId());
        ApplicationInstanceVO instance = applicationInstanceService.resolve(
                app.getId(), sceneId);
        if (instance == null || instance.instanceId() == null) {
            throw new IllegalArgumentException(
                    "chat agent instance is not configured for this scene");
        }

        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(instance.instanceId());
        dto.setTitle(title(app, scene));
        dto.setSessionType(SessionType.CONSOLE);
        dto.setContextData("{\"applicationId\":" + app.getId()
                + ",\"sceneId\":" + sceneId + "}");
        SessionVO session = sessionSpi.createSession(dto);
        return session.getId();
    }

    private static String title(ApplicationVO app, ApplicationSceneVO scene) {
        String appName = StringUtils.hasText(app.getName()) ? app.getName() : app.getAppKey();
        String sceneName = StringUtils.hasText(scene.getName())
                ? scene.getName() : scene.getSceneKey();
        String title = appName + " / " + sceneName;
        return title.length() <= MAX_TITLE ? title : title.substring(0, MAX_TITLE);
    }
}
