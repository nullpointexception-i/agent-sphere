package com.buukle.agent.im.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.im.domain.ImConversation;
import com.buukle.agent.im.domain.ImParticipant;
import com.buukle.agent.im.dtvo.enums.ImConversationType;
import com.buukle.agent.im.dtvo.enums.ImParticipantRole;
import com.buukle.agent.im.repository.ImConversationMapper;
import com.buukle.agent.im.repository.ImConversationSettingMapper;
import com.buukle.agent.im.repository.ImMessageMapper;
import com.buukle.agent.im.repository.ImParticipantMapper;
import com.buukle.agent.im.repository.ImReadCursorMapper;
import com.buukle.agent.im.service.ImStreamService;
import com.buukle.agent.instance.dtvo.vo.SessionTimelinePageVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import com.buukle.agent.superagent.spi.EntityAccessGuard;
import com.buukle.agent.superagent.spi.EntityAgentDirectorySpi;
import com.buukle.agent.superagent.spi.GroupChatBootstrapSpi;
import com.buukle.agent.superagent.spi.ImConversationRunPort;
import com.buukle.agent.superagent.spi.SuperAgentDirectorySpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ImConversationGroupRouterHistoryTest {

    private static final Long TENANT_ID = 10L;
    private static final Long USER_ID = 1L;
    private static final Long CONVERSATION_ID = 9L;
    private static final Long THREAD_ID = 44L;

    @Mock
    ImConversationMapper conversationMapper;
    @Mock
    ImParticipantMapper participantMapper;
    @Mock
    ImMessageMapper messageMapper;
    @Mock
    ImReadCursorMapper readCursorMapper;
    @Mock
    ImConversationSettingMapper settingMapper;
    @Mock
    UserSpi userSpi;
    @Mock
    SsoIdentitySpi ssoIdentitySpi;
    @Mock
    ImStreamService streamService;
    @Mock
    SessionSpi sessionSpi;
    @Mock
    AgentTimelineSpi agentTimelineSpi;
    @Mock
    ObjectProvider<SuperAgentDirectorySpi> directoryPortProvider;
    @Mock
    ObjectProvider<GroupChatBootstrapSpi> groupChatBootstrapProvider;
    @Mock
    ObjectProvider<EntityAccessGuard> entityAccessGuardProvider;
    @Mock
    ObjectProvider<EntityAgentDirectorySpi> entityAgentDirectoryProvider;
    @Mock
    ObjectProvider<ImConversationRunPort> runPortProvider;

    private ImConversationServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[] {ImConversation.class, ImParticipant.class}) {
            TableInfoHelper.initTableInfo(
                    new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @BeforeEach
    void setUp() {
        service = new ImConversationServiceImpl(
                conversationMapper, participantMapper, messageMapper, readCursorMapper,
                settingMapper, userSpi, ssoIdentitySpi, streamService,
                sessionSpi, agentTimelineSpi,
                directoryPortProvider, groupChatBootstrapProvider,
                entityAccessGuardProvider, entityAgentDirectoryProvider, runPortProvider);
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername("alice");
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
        TenantUtil.stop();
    }

    @Test
    void groupOwnerCanReadGroupRouterSession() {
        stubGroupConversation(TENANT_ID);
        stubParticipant(ImParticipantRole.OWNER);
        SessionVO router = new SessionVO();
        router.setId(99L);
        given(sessionSpi.findGroupRouterSession(THREAD_ID, TENANT_ID)).willReturn(router);

        SessionVO result = service.groupRouterSession(CONVERSATION_ID);

        assertEquals(99L, result.getId());
    }

    @Test
    void groupAdminCanReadGroupRouterTimeline() {
        stubGroupConversation(TENANT_ID);
        stubParticipant(ImParticipantRole.ADMIN);
        SessionVO router = new SessionVO();
        router.setId(99L);
        given(sessionSpi.findGroupRouterSession(THREAD_ID, TENANT_ID)).willReturn(router);
        SessionTimelinePageVO page = new SessionTimelinePageVO();
        page.setRows(List.of());
        given(agentTimelineSpi.page(99L, 5L, null, 50)).willAnswer(invocation -> {
            TenantScope active = TenantScopeHolder.currentOrFallback();
            assertFalse(active.selfOnly());
            assertEquals(TENANT_ID, active.currentTenantId());
            return page;
        });
        TenantScopeHolder.start(new TenantScope(
                USER_ID, "alice", TENANT_ID, Set.of(TENANT_ID), true, Set.of(TENANT_ID)));

        SessionTimelinePageVO result =
                service.groupRouterTimeline(CONVERSATION_ID, 5L, null, 50);

        assertEquals(page, result);
    }

    @Test
    void ordinaryGroupMemberIsRejected() {
        stubGroupConversation(TENANT_ID);
        stubParticipant(ImParticipantRole.MEMBER);

        BizException error = assertThrows(BizException.class,
                () -> service.groupRouterSession(CONVERSATION_ID));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(sessionSpi, never()).findGroupRouterSession(anyLong(), anyLong());
    }

    @Test
    void directConversationIsRejected() {
        ImConversation conversation = new ImConversation();
        conversation.setId(CONVERSATION_ID);
        conversation.setType(ImConversationType.DM);
        conversation.setTenantId(TENANT_ID);
        given(conversationMapper.selectById(CONVERSATION_ID)).willReturn(conversation);

        BizException error = assertThrows(BizException.class,
                () -> service.groupRouterSession(CONVERSATION_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(participantMapper, never()).selectOne(any());
    }

    @Test
    void crossTenantConversationIsRejected() {
        stubGroupConversation(TENANT_ID + 1);

        BizException error = assertThrows(BizException.class,
                () -> service.groupRouterSession(CONVERSATION_ID));

        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
        verify(participantMapper, never()).selectOne(any());
        verify(sessionSpi, never()).findGroupRouterSession(anyLong(), anyLong());
    }

    @Test
    void groupOwnerCannotSetTitleLongerThanDatabaseLimit() {
        stubGroupConversation(TENANT_ID);
        stubParticipant(ImParticipantRole.OWNER);
        String tooLong = "x".repeat(1025);

        BizException error = assertThrows(BizException.class,
                () -> service.updateMeta(CONVERSATION_ID, tooLong, null));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(conversationMapper, never()).updateById(any(ImConversation.class));
    }

    @Test
    void missingGroupRouterSessionReturnsEmptyTimeline() {
        stubGroupConversation(TENANT_ID);
        stubParticipant(ImParticipantRole.OWNER);
        given(sessionSpi.findGroupRouterSession(THREAD_ID, TENANT_ID)).willReturn(null);

        SessionTimelinePageVO result =
                service.groupRouterTimeline(CONVERSATION_ID, null, null, 50);

        assertEquals(List.of(), result.getRows());
        verify(agentTimelineSpi, never()).page(anyLong(), any(), any(), anyInt());
    }

    private void stubGroupConversation(Long tenantId) {
        ImConversation conversation = new ImConversation();
        conversation.setId(CONVERSATION_ID);
        conversation.setType(ImConversationType.GROUP);
        conversation.setThreadId(THREAD_ID);
        conversation.setTenantId(tenantId);
        given(conversationMapper.selectById(CONVERSATION_ID)).willReturn(conversation);
    }

    private void stubParticipant(String role) {
        ImParticipant participant = new ImParticipant();
        participant.setConversationId(CONVERSATION_ID);
        participant.setParticipantType("USER");
        participant.setParticipantId(USER_ID);
        participant.setRole(role);
        given(participantMapper.selectOne(any())).willReturn(participant);
    }
}
