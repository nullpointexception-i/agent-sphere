package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.dtvo.ApplicationInstanceCandidateVO;
import com.buukle.agent.application.repository.BizApplicationInstanceMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Candidate filtering for the scene rebind selector. */
@ExtendWith(MockitoExtension.class)
class ApplicationInstanceServiceImplTest {

    private static final Long APP_ID = 1L;
    private static final Long SCENE_ID = 5L;

    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationSceneMapper sceneMapper;
    @Mock
    private BizApplicationInstanceMapper bindingMapper;
    @Mock
    private InstanceSpi instanceSpi;
    @Mock
    private InstanceCapabilitySpi instanceCapabilitySpi;
    @Mock
    private CapabilityMcpSpi mcpSpi;
    @Mock
    private RouteSpi routeSpi;
    @Mock
    private UserSpi userSpi;

    @InjectMocks
    private ApplicationInstanceServiceImpl service;

    @Test
    void tenantApplicationListsTenantChatInstances() {
        stubScene();
        BizApplication app = new BizApplication();
        app.setId(APP_ID);
        app.setVisibility("TENANT");
        when(applicationMapper.selectById(APP_ID)).thenReturn(app);

        InstanceVO instance = instance(101L, "Tenant chat", "TENANT", 131L);
        when(instanceSpi.listChatInstances("TENANT", null)).thenReturn(List.of(instance));
        ModelRouteVO route = new ModelRouteVO();
        route.setModelName("deepseek-flash");
        route.setProviderName("Tenant Provider");
        when(routeSpi.getRoute(131L)).thenReturn(route);

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(1, candidates.size());
        ApplicationInstanceCandidateVO candidate = candidates.getFirst();
        assertEquals(101L, candidate.id());
        assertEquals("TENANT", candidate.ownerScope());
        assertEquals("deepseek-flash", candidate.modelName());
        assertEquals("Tenant Provider", candidate.providerName());
    }

    @Test
    void privateApplicationListsOwnerInstances() {
        stubScene();
        BizApplication app = new BizApplication();
        app.setId(APP_ID);
        app.setVisibility("PRIVATE");
        app.setCreatedBy("owner");
        when(applicationMapper.selectById(APP_ID)).thenReturn(app);
        InstanceVO instance = instance(55L, "My chat", "USER", 12L);
        when(instanceSpi.listChatInstances("USER", "owner")).thenReturn(List.of(instance));

        service.candidates(APP_ID, SCENE_ID);

        verify(instanceSpi).listChatInstances("USER", "owner");
    }

    private void stubScene() {
        BizApplicationScene scene = new BizApplicationScene();
        scene.setId(SCENE_ID);
        scene.setApplicationId(APP_ID);
        scene.setSceneType("CHAT");
        when(sceneMapper.selectById(SCENE_ID)).thenReturn(scene);
    }

    private static InstanceVO instance(Long id, String name, String scope, Long routeId) {
        InstanceVO instance = new InstanceVO();
        instance.setId(id);
        instance.setName(name);
        instance.setOwnerScope(scope);
        instance.setModelRouteId(routeId);
        instance.setStatus("ENABLED");
        return instance;
    }
}
