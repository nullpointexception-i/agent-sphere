package com.buukle.agent.project.service;

import com.buukle.agent.common.value.KeyedList;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ProjectAssistantConstants;
import com.buukle.agent.common.constant.RunMode;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.ClarificationVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.SessionTimelinePageVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.ClarificationSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.project.dtvo.ProjectAssistantAvatarVO;
import com.buukle.agent.project.dtvo.ProjectAssistantInboxVO;
import com.buukle.agent.project.dtvo.ProjectAssistantSessionVO;
import com.buukle.agent.project.dtvo.ProjectAssistantSettingsVO;
import com.buukle.agent.project.dtvo.ProjectContextEventVO;
import com.buukle.agent.project.dtvo.ProjectMemberVO;
import com.buukle.agent.project.dtvo.enums.ProjectMemberRole;
import com.buukle.agent.project.domain.PmProject;
import com.buukle.agent.project.domain.PmProjectAssistantSession;
import com.buukle.agent.project.domain.PmProjectMember;
import com.buukle.agent.project.repository.PmProjectMapper;
import com.buukle.agent.project.repository.PmProjectMemberMapper;
import com.buukle.agent.project.spi.ProjectAssistantRunCommand;
import com.buukle.agent.project.spi.ProjectAssistantRunPort;
import com.buukle.agent.project.spi.ProjectAssistantRunResult;
import com.buukle.agent.project.spi.ProjectClarificationAnswerCommand;
import com.buukle.agent.superagent.spi.ChatAgentIdentity;
import com.buukle.agent.superagent.spi.ProjectThreadSpi;
import com.buukle.agent.superagent.spi.SuperAgentDirectorySpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Project Assistant entry point.
 *
 * <p>Each project owns one canonical PROJECT_ROUTER session. A user conversation is a soft fork
 * of that session; both receive the shared project-context block, and every write appends to it.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProjectAssistantService {

    private static final String ROLE_MANAGER = ProjectMemberRole.MANAGER.value();
    private static final String CANONICAL_TITLE_PREFIX = "Project Assistant · ";
    private static final String FORK_KIND = "PROJECT_ASSISTANT";
    private static final String FORK_STATE_ACTIVE = "ACTIVE";
    private static final String MANUAL_ANALYZE_PROMPT = """
            Analyze the project in read-only mode:
            1. Use project_query to read the project overview, open/overdue/high-priority requirements, and recent comments.
            2. Identify concrete risks, blockers, priority conflicts, and next-step suggestions.
            3. Use project_comment to reply in the most relevant requirement threads. Create at most 3 comments for this analysis; only comment when the finding is actionable.
            4. Mention a member or avatar only when their action is required.
            5. Do not modify project data and do not ask humans any questions.
            """;

    private final PmProjectMapper projectMapper;
    private final PmProjectMemberMapper memberMapper;
    private final ProjectService projectService;
    private final ProjectContextEventService contextEventService;
    private final ProjectAssistantSessionRegistry sessionRegistry;
    private final ProjectAssistantConfigService configService;
    private final InstanceSpi instanceSpi;
    private final SessionSpi sessionSpi;
    private final AgentTimelineSpi agentTimelineSpi;
    private final ProjectThreadSpi projectThreadSpi;
    private final ClarificationSpi clarificationSpi;
    private final ProjectAssistantRunPort runPort;
    private final SuperAgentDirectorySpi directorySpi;
    private final UserSpi userSpi;

    // ------------------------------------------------------------------ session

    @Transactional
    public ProjectAssistantSessionVO ensureSession(Long projectId) {
        PmProject project = requireMember(projectId);
        Long tenantId = currentTenant();
        Canonical canonical = initCanonical(project, tenantId);
        String username = currentUsername();
        SessionVO fork = sessionSpi.findProjectForkSession(
                canonical.threadId(), username, canonical.session().getId());
        if (fork == null) {
            fork = sessionSpi.createSession(newSession(
                    tenantId, canonical.instanceId(), canonical.threadId(), username,
                    CANONICAL_TITLE_PREFIX + project.getName() + " · " + displayNameOf(currentUser()),
                    canonical.session().getId()));
        }
        sessionRegistry.register(tenantId, projectId, fork.getId(), canonical.session().getId(),
                currentUser(), PmProjectAssistantSession.ROLE_FORK);
        return sessionVO(projectId, fork.getId(), canonical.session().getId(),
                canonical.threadId(), canonical.instanceId());
    }

    /** Ensure the shared canonical session without a request identity (scheduler/baseline runs). */
    @Transactional
    public ProjectAssistantSessionVO ensureCanonicalSession(Long tenantId, PmProject project) {
        if (tenantId == null || project == null || project.getId() == null) {
            return null;
        }
        Canonical canonical = initCanonical(project, tenantId);
        return sessionVO(project.getId(), canonical.session().getId(),
                canonical.session().getId(), canonical.threadId(), canonical.instanceId());
    }

    /** Read-only lookup of the project's canonical baseline session (owner/manager/tenant admin). */
    public ProjectAssistantSessionVO baselineSession(Long projectId) {
        requireBaselineViewer(projectId);
        SessionVO canonical = findCanonicalSession(projectId);
        if (canonical == null) {
            return null;
        }
        return sessionVO(projectId, canonical.getId(), canonical.getId(),
                canonical.getThreadId(), canonical.getAgentInstanceId());
    }

    /** Read-only timeline of the project's canonical baseline session. */
    public SessionTimelinePageVO baselineTimeline(Long projectId, Long beforeSeq,
                                                  Long afterSeq, int limit) {
        requireBaselineViewer(projectId);
        SessionVO canonical = findCanonicalSession(projectId);
        if (canonical == null || canonical.getId() == null) {
            SessionTimelinePageVO empty = new SessionTimelinePageVO();
            empty.setRows(List.of());
            empty.setHasMore(false);
            return empty;
        }
        return TenantScopeHolder.withoutTenantScope(() ->
                agentTimelineSpi.page(canonical.getId(), beforeSeq, afterSeq, limit));
    }

    private SessionVO findCanonicalSession(Long projectId) {
        PmProjectAssistantSession canonicalLink = sessionRegistry.findCanonical(projectId);
        if (canonicalLink == null || canonicalLink.getSessionId() == null) {
            return null;
        }
        return safeSharedSession(canonicalLink.getSessionId());
    }

    private PmProject requireBaselineViewer(Long projectId) {
        PmProject project = projectMapper.selectById(projectId);
        if (project == null || !Objects.equals(currentTenant(), project.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "project not found");
        }
        if (AuthContext.isSuperAdmin()
                || AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT)) {
            return project;
        }
        Long userId = currentUser();
        if (Objects.equals(project.getOwnerUserId(), userId)) {
            return project;
        }
        PmProjectMember member = memberMapper.selectOne(new LambdaQueryWrapper<PmProjectMember>()
                .eq(PmProjectMember::getProjectId, projectId)
                .eq(PmProjectMember::getUserId, userId));
        if (member == null
                || ProjectMemberRole.rankOf(member.getMemberRole()) < ProjectMemberRole.rankOf(ROLE_MANAGER)) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "project baseline permission denied");
        }
        return project;
    }

    private Canonical initCanonical(PmProject project, Long tenantId) {
        InstanceVO instance = instanceSpi.ensureProjectRouter(tenantId);
        if (instance == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "project assistant is not configured: no model route for this tenant");
        }
        String ownerUsername = usernameOf(project.getOwnerUserId());
        Long threadId = projectThreadSpi.ensureProjectThread(
                tenantId, project.getId(), project.getName(), ownerUsername);
        if (threadId == null) {
            throw new BizException(CommonErrorCode.INTERNAL_ERROR, "project thread unavailable");
        }
        SessionVO canonical = null;
        PmProjectAssistantSession canonicalLink = sessionRegistry.findCanonical(project.getId());
        if (canonicalLink != null) {
            canonical = safeSharedSession(canonicalLink.getSessionId());
        }
        if (canonical == null) {
            canonical = sessionSpi.createSession(newSession(
                    tenantId, instance.getId(), threadId, ownerUsername,
                    CANONICAL_TITLE_PREFIX + project.getName(), null));
        }
        sessionRegistry.register(tenantId, project.getId(), canonical.getId(), null, null,
                PmProjectAssistantSession.ROLE_CANONICAL);
        return new Canonical(instance.getId(), threadId, canonical);
    }

    private ProjectAssistantSessionVO sessionVO(Long projectId, Long sessionId, Long canonicalId,
                                               Long threadId, Long instanceId) {
        ProjectAssistantSessionVO vo = new ProjectAssistantSessionVO();
        vo.setSessionId(sessionId);
        vo.setCanonicalSessionId(canonicalId);
        vo.setThreadId(threadId);
        vo.setInstanceId(instanceId);
        vo.setProjectId(projectId);
        return vo;
    }

    private record Canonical(Long instanceId, Long threadId, SessionVO session) {
    }

    public ProjectAssistantRunResult triggerAnalysis(Long projectId, Long requirementId) {
        ProjectAssistantSessionVO session = ensureSession(projectId);
        ProjectAssistantRunCommand command = new ProjectAssistantRunCommand(
                currentTenant(), projectId, currentUser(), currentUsername(), session.getSessionId(),
                requirementId, MANUAL_ANALYZE_PROMPT, RunMode.READ_ONLY.name(), true,
                ProjectAssistantConstants.SOURCE_MANUAL, null);
        return runPort.runFork(command);
    }

    // ------------------------------------------------------------------ inbox

    public List<ProjectAssistantInboxVO> inbox() {
        Long tenantId = currentTenant();
        Long userId = currentUser();
        List<ClarificationVO> pending = clarificationSpi.listPendingByTargetUser(tenantId, userId);
        if (pending.isEmpty()) {
            return List.of();
        }
        LocalDateTime now = LocalDateTime.now();
        List<ProjectAssistantInboxVO> result = new ArrayList<>();
        for (ClarificationVO clarification : pending) {
            if (isExpired(clarification, now)) {
                continue;
            }
            SessionVO session = safeSession(clarification.getSessionId());
            if (session == null) {
                continue;
            }
            PmProjectAssistantSession link = sessionRegistry.findBySessionId(session.getId());
            if (link == null) {
                continue;
            }
            Long projectId = link.getProjectId();
            PmProject project = projectMapper.selectById(projectId);
            if (project == null) {
                continue;
            }
            Long requesterId = link.getRequesterUserId();
            ProjectAssistantInboxVO vo = new ProjectAssistantInboxVO();
            vo.setClarificationId(clarification.getClarificationId());
            vo.setRunId(clarification.getRunId());
            vo.setSessionId(clarification.getSessionId());
            vo.setProjectId(projectId);
            vo.setProjectName(project.getName());
            vo.setTitle(clarification.getTitle());
            vo.setType(clarification.getType());
            vo.setMultiple(clarification.getMultiple());
            vo.setOptions(clarification.getOptions());
            vo.setDescription(clarification.getDescription());
            vo.setRequesterUserId(requesterId);
            vo.setRequesterName(requesterId == null ? null : displayNameOf(requesterId));
            vo.setExpiresAt(clarification.getExpiresAt());
            vo.setCreatedAt(clarification.getCreatedAt());
            result.add(vo);
        }
        return result;
    }

    public void answer(String clarificationId, String response) {
        ClarificationVO pending = clarificationSpi.findPendingByClarificationId(clarificationId);
        if (pending == null) {
            // Idempotent: another tab already answered, or the question expired.
            return;
        }
        if (!Objects.equals(currentUser(), pending.getTargetUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "this question is addressed to another project member");
        }
        runPort.answerClarification(new ProjectClarificationAnswerCommand(
                clarificationId, currentUser(), currentUsername(), response));
    }

    // ------------------------------------------------------------------ settings / context / avatars

    public ProjectAssistantSettingsVO settings(Long projectId) {
        PmProject project = requireMember(projectId);
        ProjectAssistantSettingsVO vo = new ProjectAssistantSettingsVO();
        vo.setProjectId(projectId);
        vo.setAutoAnalyze(configService.isAutoAnalyze(project.getId()));
        return vo;
    }

    @Transactional
    public void updateSettings(Long projectId, Boolean autoAnalyze) {
        PmProject project = requireManager(projectId);
        if (autoAnalyze == null) {
            return;
        }
        configService.setAutoAnalyze(currentTenant(), project.getId(), autoAnalyze);
    }

    public List<ProjectContextEventVO> context(Long projectId, int limit) {
        requireMember(projectId);
        return contextEventService.recent(projectId, limit);
    }

    public List<ProjectAssistantAvatarVO> avatars(Long projectId) {
        requireMember(projectId);
        Long userId = currentUser();
        Map<Long, ChatAgentIdentity> byId = new LinkedHashMap<>();
        for (ChatAgentIdentity identity : directorySpi.listActiveOwnedBy(userId)) {
            byId.put(identity.agentId(), identity);
        }
        List<Long> memberIds = projectService.members(projectId).stream()
                .map(ProjectMemberVO::getUserId)
                .filter(Objects::nonNull)
                .toList();
        for (ChatAgentIdentity identity : directorySpi.listPublicByOwners(memberIds)) {
            byId.putIfAbsent(identity.agentId(), identity);
        }
        KeyedList<Long, UserIdentityVO> identities = identities(byId.values().stream()
                .map(ChatAgentIdentity::ownerUserId)
                .collect(Collectors.toSet()));
        List<ProjectAssistantAvatarVO> result = new ArrayList<>(byId.size());
        for (ChatAgentIdentity identity : byId.values()) {
            ProjectAssistantAvatarVO vo = new ProjectAssistantAvatarVO();
            vo.setAgentId(identity.agentId());
            vo.setName(identity.name());
            vo.setOwnerUserId(identity.ownerUserId());
            vo.setOwnerName(displayName(identity.ownerUserId(), identities));
            var avatar = directorySpi.findAvatar(identity.agentId());
            vo.setPublicVisible(avatar != null && avatar.publicVisible());
            vo.setOwnedByRequester(Objects.equals(userId, identity.ownerUserId()));
            vo.setStatus(identity.status());
            vo.setAgentType(avatar == null ? null : avatar.agentType());
            vo.setDeviceConnectionId(avatar == null ? null : avatar.deviceConnectionId());
            result.add(vo);
        }
        return result;
    }

    // ------------------------------------------------------------------ helpers

    private CreateSessionDTO newSession(Long tenantId, Long instanceId,
                                        Long threadId, String createdBy, String title,
                                        Long parentSessionId) {
        CreateSessionDTO dto = new CreateSessionDTO();
        dto.setAgentInstanceId(instanceId);
        dto.setTitle(title);
        dto.setSessionType(SessionType.PROJECT_ROUTER);
        dto.setThreadId(threadId);
        dto.setCreatedBy(createdBy);
        dto.setParentSessionId(parentSessionId);
        if (parentSessionId != null) {
            dto.setForkKind(FORK_KIND);
            dto.setForkState(FORK_STATE_ACTIVE);
        }
        return dto;
    }

    private PmProject requireMember(Long projectId) {
        return requireRole(projectId, ProjectMemberRole.VIEWER.value());
    }

    private PmProject requireManager(Long projectId) {
        return requireRole(projectId, ROLE_MANAGER);
    }

    private PmProject requireRole(Long projectId, String minimumRole) {
        PmProject project = projectMapper.selectById(projectId);
        if (project == null || !currentTenant().equals(project.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "project not found");
        }
        Long userId = currentUser();
        if (Objects.equals(project.getOwnerUserId(), userId)) {
            return project;
        }
        PmProjectMember member = memberMapper.selectOne(new LambdaQueryWrapper<PmProjectMember>()
                .eq(PmProjectMember::getProjectId, projectId)
                .eq(PmProjectMember::getUserId, userId));
        if (member == null || ProjectMemberRole.rankOf(member.getMemberRole()) < roleRank(minimumRole)) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "project permission denied");
        }
        return project;
    }

    private static int roleRank(String role) {
        return ProjectMemberRole.rankOf(role);
    }

    private SessionVO safeSession(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        try {
            return sessionSpi.getSessionShared(sessionId);
        } catch (Exception e) {
            return null;
        }
    }

    private SessionVO safeSharedSession(Long sessionId) {
        return safeSession(sessionId);
    }

    private static boolean isExpired(ClarificationVO clarification, LocalDateTime now) {
        String expiresAt = clarification.getExpiresAt();
        if (expiresAt == null || expiresAt.isBlank()) {
            return false;
        }
        try {
            return LocalDateTime.parse(expiresAt.replace(' ', 'T')).isBefore(now);
        } catch (Exception e) {
            return false;
        }
    }

    private KeyedList<Long, UserIdentityVO> identities(Set<Long> userIds) {
        Set<Long> ids = userIds.stream().filter(Objects::nonNull).collect(Collectors.toSet());
        return ids.isEmpty() ? KeyedList.empty() : userSpi.identityMap(ids);
    }

    private String usernameOf(Long userId) {
        if (userId == null) {
            return "system";
        }
        UserIdentityVO identity = identities(Set.of(userId)).get(userId);
        if (identity == null) {
            return "system";
        }
        return StringUtils.hasText(identity.getUsername())
                ? identity.getUsername() : String.valueOf(userId);
    }

    private String displayNameOf(Long userId) {
        if (userId == null) {
            return "Project member";
        }
        UserIdentityVO identity = identities(Set.of(userId)).get(userId);
        if (identity == null) {
            return "Project member";
        }
        if (StringUtils.hasText(identity.getDisplayName())) {
            return identity.getDisplayName();
        }
        if (StringUtils.hasText(identity.getEnglishName())) {
            return identity.getEnglishName();
        }
        return StringUtils.hasText(identity.getUsername()) ? identity.getUsername() : "Project member";
    }

    private String displayName(Long userId, KeyedList<Long, UserIdentityVO> identities) {
        if (userId == null) {
            return null;
        }
        UserIdentityVO identity = identities.get(userId);
        if (identity == null) {
            return null;
        }
        if (StringUtils.hasText(identity.getDisplayName())) {
            return identity.getDisplayName();
        }
        if (StringUtils.hasText(identity.getEnglishName())) {
            return identity.getEnglishName();
        }
        return identity.getUsername();
    }

    private Long currentTenant() {
        Long tenantId = TenantContext.get();
        return tenantId == null ? 0L : tenantId;
    }

    private Long currentUser() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }

    private String currentUsername() {
        String username = AuthContext.getUsername();
        if (StringUtils.hasText(username)) {
            return username;
        }
        return usernameOf(currentUser());
    }
}
