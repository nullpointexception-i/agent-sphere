package com.buukle.agent.application.service.validation;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.dtvo.ApplicationSceneValidationVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.superagent.spi.EntityAgentDirectorySpi;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SceneConfigValidatorTest {

    private final InstanceSpi instanceSpi = mock(InstanceSpi.class);
    private final UserSpi userSpi = mock(UserSpi.class);
    private final EntityAgentDirectorySpi directorySpi = mock(EntityAgentDirectorySpi.class);
    private final SceneConfigValidator validator =
            new SceneConfigValidator(instanceSpi, userSpi, directorySpi);

    @Test
    void acceptsEnabledChatInstance() {
        InstanceVO instance = new InstanceVO();
        instance.setId(3L);
        instance.setName("Insight Assistant");
        instance.setStatus("ENABLED");
        instance.setTenantId(1L);
        instance.setModelRouteId(2L);
        when(instanceSpi.getInstanceShared(3L)).thenReturn(instance);

        ApplicationSceneValidationVO result = validator.validate(app(1L), null,
                "CHAT", "{\"chat\":{\"agentInstanceId\":3}}");

        assertTrue(result.isValid());
        assertTrue(result.getErrors().isEmpty());
    }

    @Test
    void rejectsDisabledChatInstance() {
        InstanceVO instance = new InstanceVO();
        instance.setId(3L);
        instance.setStatus("DISABLED");
        instance.setTenantId(1L);
        when(instanceSpi.getInstanceShared(3L)).thenReturn(instance);

        ApplicationSceneValidationVO result = validator.validate(app(1L), null,
                "CHAT", "{\"chat\":{\"agentInstanceId\":3}}");

        assertFalse(result.isValid());
        assertTrue(result.getErrors().stream().anyMatch(e -> e.contains("not enabled")));
    }

    @Test
    void rejectsInvalidPeriodicCron() {
        ApplicationSceneValidationVO result = validator.validate(app(1L), 5L,
                "PERIODIC", "{\"enabled\":true,\"cron\":\"not-a-cron\","
                        + "\"runAsUserId\":1,\"timezone\":\"Asia/Shanghai\"}");

        assertFalse(result.isValid());
        assertTrue(result.getErrors().stream().anyMatch(e -> e.contains("cron")));
    }

    @Test
    void acceptsPeriodicConfigWithExistingUser() {
        UserIdentityVO identity = new UserIdentityVO();
        identity.setId(1L);
        identity.setDisplayName("Administrator");
        when(userSpi.identityMap(List.of(1L))).thenReturn(Map.of(1L, identity));

        ApplicationSceneValidationVO result = validator.validate(app(1L), 5L,
                "PERIODIC", "{\"enabled\":true,\"cron\":\"0 0 9 * * MON-FRI\","
                        + "\"runAsUserId\":1,\"timezone\":\"Asia/Shanghai\"}");

        assertTrue(result.isValid());
        assertTrue(result.getWarnings().isEmpty());
    }

    private static BizApplication app(Long tenantId) {
        BizApplication app = new BizApplication();
        app.setId(2L);
        app.setTenantId(tenantId);
        app.setAppKey("insight");
        return app;
    }
}
