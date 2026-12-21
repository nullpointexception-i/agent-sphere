package com.buukle.agent.project.service;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.project.domain.PmProject;
import com.buukle.agent.project.repository.PmProjectAnalysisBatchMapper;
import com.buukle.agent.project.repository.PmProjectContextEventMapper;
import com.buukle.agent.project.repository.PmProjectMapper;
import com.buukle.agent.project.spi.ProjectAssistantRunPort;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProjectBackgroundScopeTest {

    @Mock
    private PmProjectContextEventMapper eventMapper;
    @Mock
    private PmProjectAnalysisBatchMapper batchMapper;
    @Mock
    private PmProjectMapper projectMapper;
    @Mock
    private ProjectAssistantConfigService configService;
    @Mock
    private ProjectAssistantService assistantService;
    @Mock
    private ProjectAssistantRunPort runPort;
    @Mock
    private RunSpi runSpi;
    @Mock
    private UserSpi userSpi;
    @Mock
    private RedissonClient redissonClient;

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void backgroundBaselineBindsToProjectOrganizationTenant() {
        ProjectBaselineService service = new ProjectBaselineService(
                eventMapper, batchMapper, projectMapper, configService, assistantService,
                runPort, runSpi, userSpi, redissonClient);
        PmProject project = new PmProject();
        project.setId(55L);
        project.setTenantId(10L);
        project.setOwnerUserId(7L);
        UserIdentityVO identity = new UserIdentityVO();
        identity.setId(7L);
        identity.setUsername("project-owner");
        when(userSpi.identity(7L)).thenReturn(identity);

        ReflectionTestUtils.invokeMethod(service, "bind", project);

        assertEquals(10L, TenantContext.get());
        TenantScope scope = TenantScopeHolder.get();
        assertEquals(10L, scope.currentTenantId());
        assertFalse(scope.selfOnly());
        assertTrue(scope.visibleTenantIds().contains(10L));
        assertEquals(1, scope.visibleTenantIds().size());
        assertEquals("project-owner", AuthContext.getUsername());
        assertEquals(7L, AuthContext.getUserId());
    }
}
