package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.service.ApplicationChatService;
import com.buukle.agent.application.service.ApplicationService;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class ApplicationChatServiceImpl implements ApplicationChatService {

    private static final String CFG_CHAT = "chat";
    private static final String CFG_AGENT_INSTANCE_ID = "agentInstanceId";
    private static final int MAX_TITLE = 255;

    private final ApplicationService applicationService;
    private final SessionSpi sessionSpi;

    @Override
    public Long createSession(Long sceneId) {
        ApplicationSceneVO scene = applicationService.scene(sceneId);
        ApplicationVO app = applicationService.detail(scene.getApplicationId());
        Long instanceId = chatInstanceId(scene.getConfig());
        if (instanceId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "chat agent instance is not configured for this scene");
        }

        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(instanceId);
        dto.setTitle(title(app, scene));
        dto.setSessionType(SessionType.CONSOLE);
        dto.setContextData("{\"applicationId\":" + app.getId()
                + ",\"sceneId\":" + sceneId + "}");
        SessionVO session = sessionSpi.createSession(dto);
        return session.getId();
    }

    private static Long chatInstanceId(String config) {
        if (!StringUtils.hasText(config)) {
            return null;
        }
        try {
            JsonNode root = JsonUtils.getMapper().readTree(config);
            long id = root.path(CFG_CHAT).path(CFG_AGENT_INSTANCE_ID).asLong(0);
            if (id <= 0) {
                id = root.path(CFG_AGENT_INSTANCE_ID).asLong(0);
            }
            return id > 0 ? id : null;
        } catch (Exception e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid scene config");
        }
    }

    private static String title(ApplicationVO app, ApplicationSceneVO scene) {
        String appName = StringUtils.hasText(app.getName()) ? app.getName() : app.getAppKey();
        String sceneName = StringUtils.hasText(scene.getName())
                ? scene.getName() : scene.getSceneKey();
        String title = appName + " / " + sceneName;
        return title.length() <= MAX_TITLE ? title : title.substring(0, MAX_TITLE);
    }
}
