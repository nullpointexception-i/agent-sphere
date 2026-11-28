package com.buukle.agent.application.service.validation;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.dtvo.ApplicationSceneValidationVO;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.superagent.spi.EntityAgentDirectorySpi;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Validates scene configs before an administrator enables a scene. */
@Component
@RequiredArgsConstructor
public class SceneConfigValidator {

    public static final String TYPE_CHAT = "CHAT";
    public static final String TYPE_QA = "QA";
    public static final String TYPE_PAGE = "PAGE";
    public static final String TYPE_PERIODIC = "PERIODIC";
    public static final String TYPE_ACTION = "ACTION";
    public static final Set<String> TYPES =
            Set.of(TYPE_CHAT, TYPE_QA, TYPE_PAGE, TYPE_PERIODIC, TYPE_ACTION);

    private static final String STATUS_ENABLED = "ENABLED";
    private static final String ENTITY_APPLICATION = "APPLICATION";
    private static final String ENTITY_APPLICATION_SCENE = "APPLICATION_SCENE";
    private static final String CFG_CHAT = "chat";
    private static final String CFG_AGENT_INSTANCE_ID = "agentInstanceId";
    private static final String CFG_SCHEMA = "schema";
    private static final String CFG_ENABLED = "enabled";
    private static final String CFG_CRON = "cron";
    private static final String CFG_TIMEZONE = "timezone";
    private static final String CFG_RUN_AS_USER_ID = "runAsUserId";

    private final InstanceSpi instanceSpi;
    private final UserSpi userSpi;
    private final EntityAgentDirectorySpi entityAgentDirectorySpi;

    public ApplicationSceneValidationVO validate(BizApplication app, Long sceneId,
                                                 String sceneType, String config) {
        ApplicationSceneValidationVO result = new ApplicationSceneValidationVO();
        String type = StringUtils.hasText(sceneType) ? sceneType.trim().toUpperCase() : "";
        if (!TYPES.contains(type)) {
            result.getErrors().add("unsupported scene type: " + sceneType);
            result.setValid(false);
            return result;
        }
        JsonNode root;
        try {
            root = StringUtils.hasText(config)
                    ? JsonUtils.getMapper().readTree(config) : JsonUtils.getMapper().createObjectNode();
        } catch (Exception e) {
            result.getErrors().add("config is not valid JSON");
            result.setValid(false);
            return result;
        }
        switch (type) {
            case TYPE_CHAT -> validateChat(root, app, result);
            case TYPE_QA, TYPE_ACTION -> validateAgentBinding(app, sceneId, result);
            case TYPE_PAGE -> validatePage(root, result);
            case TYPE_PERIODIC -> validatePeriodic(root, result);
            default -> result.getErrors().add("unsupported scene type: " + sceneType);
        }
        result.setValid(result.getErrors().isEmpty());
        return result;
    }

    private void validateChat(JsonNode root, BizApplication app,
                              ApplicationSceneValidationVO result) {
        long instanceId = root.path(CFG_CHAT).path(CFG_AGENT_INSTANCE_ID).asLong(0);
        if (instanceId <= 0) {
            instanceId = root.path(CFG_AGENT_INSTANCE_ID).asLong(0);
        }
        if (instanceId <= 0) {
            result.getErrors().add("chat.agentInstanceId is required");
            return;
        }
        InstanceVO instance = null;
        try {
            instance = instanceSpi.getInstanceShared(instanceId);
        } catch (Exception e) {
            result.getErrors().add("agent instance not found: " + instanceId);
            return;
        }
        if (instance == null) {
            result.getErrors().add("agent instance not found: " + instanceId);
            return;
        }
        if (!STATUS_ENABLED.equalsIgnoreCase(instance.getStatus())) {
            result.getErrors().add("agent instance is not enabled: " + instanceId);
        }
        if (instance.getTenantId() != null && app.getTenantId() != null
                && app.getTenantId() != 0L
                && !instance.getTenantId().equals(app.getTenantId())
                && instance.getTenantId() != 0L) {
            result.getErrors().add("agent instance belongs to another tenant");
        }
        if (instance.getModelRouteId() == null) {
            result.getWarnings().add("agent instance has no model route");
        }
        result.getResolved().put("agentInstanceId", instance.getId());
        result.getResolved().put("agentInstanceName", instance.getName());
        result.getResolved().put("modelRouteId", instance.getModelRouteId());
        result.getResolved().put("agentInstanceStatus", instance.getStatus());
    }

    private void validateAgentBinding(BizApplication app, Long sceneId,
                                      ApplicationSceneValidationVO result) {
        Long userId = AuthContext.getUserId();
        List<Long> agents = sceneId == null ? List.of()
                : entityAgentDirectorySpi.listBoundAgentIds(
                        ENTITY_APPLICATION_SCENE, sceneId, userId);
        if (agents.isEmpty()) {
            agents = entityAgentDirectorySpi.listBoundAgentIds(
                    ENTITY_APPLICATION, app.getId(), userId);
        }
        if (agents.isEmpty()) {
            result.getErrors().add("no agent is bound to this scene or application");
            return;
        }
        result.getResolved().put("boundAgentIds", agents);
    }

    private void validatePage(JsonNode root, ApplicationSceneValidationVO result) {
        JsonNode schema = root.path(CFG_SCHEMA);
        if (schema.isMissingNode() || !schema.isObject()) {
            schema = root;
        }
        if (!schema.isObject()) {
            result.getErrors().add("page schema must be a JSON object");
            return;
        }
        if (!schema.has("components") && !schema.has("type")) {
            result.getWarnings().add("page schema has no components/type; renderer may show an empty page");
        }
        result.getResolved().put("schema", schema);
    }

    private void validatePeriodic(JsonNode root, ApplicationSceneValidationVO result) {
        boolean enabled = root.path(CFG_ENABLED).asBoolean(false);
        result.getResolved().put("enabled", enabled);
        if (!enabled) {
            return;
        }
        String cron = root.path(CFG_CRON).asText("");
        if (!StringUtils.hasText(cron)) {
            result.getErrors().add("periodic.cron is required when enabled");
        } else {
            try {
                LocalDateTime next = org.springframework.scheduling.support.CronExpression
                        .parse(cron).next(LocalDateTime.now());
                result.getResolved().put("nextRunAt", next);
            } catch (IllegalArgumentException e) {
                result.getErrors().add("periodic.cron is invalid: " + cron);
            }
        }
        String timezone = root.path(CFG_TIMEZONE).asText("");
        if (StringUtils.hasText(timezone)) {
            try {
                ZoneId.of(timezone);
            } catch (Exception e) {
                result.getErrors().add("periodic.timezone is invalid: " + timezone);
            }
        }
        if (!root.path(CFG_RUN_AS_USER_ID).canConvertToLong()
                || root.path(CFG_RUN_AS_USER_ID).asLong(0) <= 0) {
            result.getErrors().add("periodic.runAsUserId is required");
            return;
        }
        long runAsUserId = root.path(CFG_RUN_AS_USER_ID).asLong();
        Map<Long, UserIdentityVO> identities = userSpi.identityMap(List.of(runAsUserId));
        if (!identities.containsKey(runAsUserId)) {
            result.getErrors().add("periodic.runAsUserId does not exist: " + runAsUserId);
        } else {
            result.getResolved().put("runAsUserName", identities.get(runAsUserId).getDisplayName());
        }
    }
}
