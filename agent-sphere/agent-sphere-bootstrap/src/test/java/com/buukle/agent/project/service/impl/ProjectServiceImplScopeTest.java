package com.buukle.agent.project.service.impl;

import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.project.domain.PmProject;
import com.buukle.agent.project.domain.PmProjectMember;
import com.buukle.agent.project.dtvo.CreateProjectDTO;
import com.buukle.agent.project.repository.PmProjectMapper;
import com.buukle.agent.project.repository.PmProjectMemberMapper;
import com.buukle.agent.project.repository.PmRequirementActivityMapper;
import com.buukle.agent.project.repository.PmRequirementCommentMapper;
import com.buukle.agent.project.repository.PmRequirementMapper;
import com.buukle.agent.project.service.ProjectContextEventService;
import com.buukle.agent.project.service.RequirementCommentService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ProjectServiceImplScopeTest {

    @Mock
    private PmProjectMapper projectMapper;
    @Mock
    private PmProjectMemberMapper memberMapper;
    @Mock
    private PmRequirementMapper requirementMapper;
    @Mock
    private PmRequirementActivityMapper activityMapper;
    @Mock
    private PmRequirementCommentMapper commentMapper;
    @Mock
    private ProjectKeyGenerator projectKeyGenerator;
    @Mock
    private UserSpi userSpi;
    @Mock
    private ProjectContextEventService contextEventService;
    @Mock
    private RequirementCommentService commentService;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private TenantScopeSpi tenantScopeSpi;

    private ProjectServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new ProjectServiceImpl(projectMapper, memberMapper, requirementMapper,
                activityMapper, commentMapper, projectKeyGenerator, userSpi,
                contextEventService, commentService, eventPublisher, tenantScopeSpi);
        AuthContext.setUserId(1L);
        AuthContext.setUsername("org-admin");
        AuthContext.setDisplayName("Org Admin");
        TenantContext.set(10L);
        TenantScopeHolder.start(new TenantScope(
                1L, "org-admin", 10L, Set.of(10L), false, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2));
        given(projectKeyGenerator.next(10L)).willReturn("PRJ-260101-ABCD-1");
        given(projectMapper.selectCount(any())).willReturn(0L);
        lenient().doAnswer(invocation -> {
            PmProject project = invocation.getArgument(0);
            project.setId(77L);
            return 1;
        }).when(projectMapper).insert(any(PmProject.class));
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void orgAdminCreatesOrganizationSharedProject() {
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        CreateProjectDTO dto = new CreateProjectDTO();
        dto.setName("Org Project");
        dto.setVisibility("TENANT");
        dto.setOwnerScope("ORGANIZATION");

        Long id = service.create(dto);

        assertEquals(77L, id);
        ArgumentCaptor<PmProject> captor = ArgumentCaptor.forClass(PmProject.class);
        verify(projectMapper).insert(captor.capture());
        assertEquals("ORGANIZATION", captor.getValue().getOwnerScope());
        assertEquals(10L, captor.getValue().getTenantId());
        verify(memberMapper).insert(any(PmProjectMember.class));
    }

    @Test
    void ordinaryMemberCreatesPrivateProjectWithUserScope() {
        CreateProjectDTO dto = new CreateProjectDTO();
        dto.setName("Private Project");

        service.create(dto);

        ArgumentCaptor<PmProject> captor = ArgumentCaptor.forClass(PmProject.class);
        verify(projectMapper).insert(captor.capture());
        assertEquals("USER", captor.getValue().getOwnerScope());
        assertEquals("PRIVATE", captor.getValue().getVisibility());
    }

    @Test
    void ordinaryMemberCannotCreateSharedProject() {
        CreateProjectDTO dto = new CreateProjectDTO();
        dto.setName("Shared Project");
        dto.setVisibility("TENANT");
        dto.setOwnerScope("ORGANIZATION");

        assertThrows(BizException.class, () -> service.create(dto));
    }
}
