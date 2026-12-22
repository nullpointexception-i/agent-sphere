package com.buukle.agent.project.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.vo.SessionTimelinePageVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.ClarificationSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.project.domain.PmProject;
import com.buukle.agent.project.domain.PmProjectAssistantSession;
import com.buukle.agent.project.domain.PmProjectMember;
import com.buukle.agent.project.dtvo.ProjectAssistantSessionVO;
import com.buukle.agent.project.repository.PmProjectMapper;
import com.buukle.agent.project.repository.PmProjectMemberMapper;
import com.buukle.agent.project.spi.ProjectAssistantRunPort;
import com.buukle.agent.superagent.spi.ProjectThreadSpi;
import com.buukle.agent.superagent.spi.SuperAgentDirectorySpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ProjectAssistantBaselineReadOnlyTest {

    private static final Long TENANT_ID = 10L;
    private static final Long PROJECT_ID = 55L;
    private static final Long OWNER_USER_ID = 7L;
    private static final Long CANONICAL_SESSION_ID = 99L;
    private static final Long THREAD_ID = 44L;
    private static final Long INSTANCE_ID = 2L;

    @Mock
    PmProjectMapper projectMapper;
    @Mock
    PmProjectMemberMapper memberMapper;
    @Mock
    ProjectService projectService;
    @Mock
    ProjectContextEventService contextEventService;
    @Mock
    ProjectAssistantSessionRegistry sessionRegistry;
    @Mock
    ProjectAssistantConfigService configService;
    @Mock
    InstanceSpi instanceSpi;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    AgentTimelineSpi agentTimelineSpi;
    @Mock
    ProjectThreadSpi projectThreadSpi;
    @Mock
    ClarificationSpi clarificationSpi;
    @Mock
    ProjectAssistantRunPort runPort;
    @Mock
    SuperAgentDirectorySpi directorySpi;
    @Mock
    UserSpi userSpi;

    private ProjectAssistantService service;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                PmProjectMember.class);
    }

    @BeforeEach
    void setUp() {
        service = new ProjectAssistantService(
                projectMapper, memberMapper, projectService, contextEventService,
                sessionRegistry, configService, instanceSpi, sessionSpi, agentTimelineSpi,
                projectThreadSpi, clarificationSpi, runPort, directorySpi, userSpi);
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void ownerReadsCanonicalBaselineSessionWithoutCreatingFork() {
        login(OWNER_USER_ID);
        stubProject();
        stubCanonical();

        ProjectAssistantSessionVO result = service.baselineSession(PROJECT_ID);

        assertEquals(CANONICAL_SESSION_ID, result.getCanonicalSessionId());
        assertEquals(CANONICAL_SESSION_ID, result.getSessionId());
        assertEquals(THREAD_ID, result.getThreadId());
        assertEquals(INSTANCE_ID, result.getInstanceId());
        verify(sessionSpi).getSessionShared(CANONICAL_SESSION_ID);
        verify(sessionSpi, never()).createSession(any());
        verify(sessionSpi, never()).findProjectForkSession(any(), any(), any());
        verify(sessionRegistry, never()).register(any(), any(), any(), any(), any(), any());
    }

    @Test
    void managerReadsBaselineTimelineWithoutSelfOnlyFiltering() {
        login(8L);
        stubProject();
        stubMember("MANAGER");
        stubCanonical();
        SessionTimelinePageVO page = new SessionTimelinePageVO();
        page.setRows(List.of());
        given(agentTimelineSpi.page(CANONICAL_SESSION_ID, 5L, null, 50))
                .willAnswer(invocation -> {
                    TenantScope active = TenantScopeHolder.currentOrFallback();
                    assertFalse(active.selfOnly());
                    assertEquals(TENANT_ID, active.currentTenantId());
                    assertNull(TenantScopeHolder.get());
                    return page;
                });
        TenantScopeHolder.start(new TenantScope(
                OWNER_USER_ID, "owner", TENANT_ID, Set.of(TENANT_ID), true, Set.of(TENANT_ID)));

        SessionTimelinePageVO result =
                service.baselineTimeline(PROJECT_ID, 5L, null, 50);

        assertTrue(result == page);
    }

    @Test
    void ordinaryMemberCannotReadBaseline() {
        login(8L);
        stubProject();
        stubMember("MEMBER");

        BizException error = assertThrows(BizException.class,
                () -> service.baselineSession(PROJECT_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(sessionRegistry, never()).findCanonical(any());
        verify(sessionSpi, never()).getSessionShared(any());
        verify(agentTimelineSpi, never()).page(any(), any(), any(), anyInt());
    }

    @Test
    void tenantAdminReadsBaselineWithoutProjectMembership() {
        login(9L);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        stubProject();
        stubCanonical();

        ProjectAssistantSessionVO result = service.baselineSession(PROJECT_ID);

        assertEquals(CANONICAL_SESSION_ID, result.getCanonicalSessionId());
        verify(memberMapper, never()).selectOne(any());
        verify(sessionSpi, never()).createSession(any());
    }

    @Test
    void crossTenantProjectIsRejected() {
        login(OWNER_USER_ID);
        TenantContext.set(TENANT_ID + 1);
        stubProject();

        BizException error = assertThrows(BizException.class,
                () -> service.baselineSession(PROJECT_ID));

        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
        verify(sessionRegistry, never()).findCanonical(any());
    }

    @Test
    void missingCanonicalSessionReturnsEmptyTimeline() {
        login(OWNER_USER_ID);
        stubProject();
        given(sessionRegistry.findCanonical(PROJECT_ID)).willReturn(null);

        SessionTimelinePageVO result =
                service.baselineTimeline(PROJECT_ID, null, null, 50);

        assertEquals(List.of(), result.getRows());
        verify(sessionSpi, never()).getSessionShared(any());
        verify(agentTimelineSpi, never()).page(any(), any(), any(), anyInt());
    }

    private void login(Long userId) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername("user-" + userId);
    }

    private void stubProject() {
        PmProject project = new PmProject();
        project.setId(PROJECT_ID);
        project.setTenantId(TENANT_ID);
        project.setOwnerUserId(OWNER_USER_ID);
        given(projectMapper.selectById(PROJECT_ID)).willReturn(project);
    }

    private void stubMember(String role) {
        PmProjectMember member = new PmProjectMember();
        member.setProjectId(PROJECT_ID);
        member.setUserId(AuthContext.getUserId());
        member.setMemberRole(role);
        given(memberMapper.selectOne(any())).willReturn(member);
    }

    private void stubCanonical() {
        PmProjectAssistantSession link = new PmProjectAssistantSession();
        link.setProjectId(PROJECT_ID);
        link.setSessionId(CANONICAL_SESSION_ID);
        link.setSessionRole(PmProjectAssistantSession.ROLE_CANONICAL);
        given(sessionRegistry.findCanonical(PROJECT_ID)).willReturn(link);
        SessionVO canonical = new SessionVO();
        canonical.setId(CANONICAL_SESSION_ID);
        canonical.setThreadId(THREAD_ID);
        canonical.setAgentInstanceId(INSTANCE_ID);
        given(sessionSpi.getSessionShared(CANONICAL_SESSION_ID)).willReturn(canonical);
    }
}
