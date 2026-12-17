package com.buukle.agent.im.service.impl;

import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;

import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantScope;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.channel.spi.EventIngestPort;
import com.buukle.agent.channel.spi.NormalizedEvent;
import com.buukle.agent.channel.spi.TaskCardPayload;
import com.buukle.agent.common.constant.ActorType;
import com.buukle.agent.common.context.AgentContextSnapshot;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.metrics.AgentMetrics;
import com.buukle.agent.common.notification.NotificationKeys;
import com.buukle.agent.common.notification.NotificationPayloadKeys;
import com.buukle.agent.common.notification.NotificationSourceTypes;
import com.buukle.agent.common.notification.NotificationTypes;
import com.buukle.agent.common.notification.UserNotificationCommand;
import com.buukle.agent.common.notification.UserNotificationPort;
import com.buukle.agent.im.domain.ImConversation;
import com.buukle.agent.im.domain.ImConversationSetting;
import com.buukle.agent.im.domain.ImMessage;
import com.buukle.agent.im.domain.ImParticipant;
import com.buukle.agent.im.domain.ImReadCursor;
import com.buukle.agent.im.dtvo.dto.SendMessageDTO;
import com.buukle.agent.im.dtvo.dto.MentionDTO;
import com.buukle.agent.im.dtvo.dto.ImGateConfig;
import com.buukle.agent.im.dtvo.enums.ImMessageStatus;
import com.buukle.agent.im.dtvo.enums.ImConversationStatus;
import com.buukle.agent.im.dtvo.enums.ImMessageType;
import com.buukle.agent.im.dtvo.enums.ImParticipantType;
import com.buukle.agent.im.dtvo.enums.ImParticipantRole;
import com.buukle.agent.im.dtvo.enums.ImConversationType;
import com.buukle.agent.im.dtvo.enums.ImStreamEventType;
import com.buukle.agent.im.dtvo.vo.ImEventMetaVO;
import com.buukle.agent.im.dtvo.vo.ImMessagePageVO;
import com.buukle.agent.im.dtvo.vo.ImStreamEvent;
import com.buukle.agent.im.dtvo.vo.ImTextContentVO;
import com.buukle.agent.im.dtvo.vo.MessageVO;
import com.buukle.agent.im.repository.ImConversationMapper;
import com.buukle.agent.im.repository.ImConversationSettingMapper;
import com.buukle.agent.im.repository.ImMessageMapper;
import com.buukle.agent.im.repository.ImParticipantMapper;
import com.buukle.agent.im.repository.ImReadCursorMapper;
import com.buukle.agent.im.service.ImMessageService;
import com.buukle.agent.im.service.ImStreamService;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.superagent.dtvo.enums.SuperAgentStatus;
import com.buukle.agent.superagent.dtvo.vo.SessionInputVO;
import com.buukle.agent.superagent.spi.ChatAgentIdentity;
import com.buukle.agent.superagent.spi.EntityAccessGuard;
import com.buukle.agent.superagent.spi.EntityAgentDirectorySpi;
import com.buukle.agent.superagent.spi.EntityContext;
import com.buukle.agent.superagent.spi.EntityContextKeys;
import com.buukle.agent.superagent.spi.EntityContextSpi;
import com.buukle.agent.superagent.spi.SessionInputSpi;
import com.buukle.agent.superagent.spi.SuperAgentDirectorySpi;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RAtomicLong;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.HashSet;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class ImMessageServiceImpl implements ImMessageService {

    private static final DateTimeFormatter DTF = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final int DEFAULT_LIMIT = 30;
    private static final int MAX_LIMIT = 100;
    private static final int MAX_SEARCH_KEYWORD_CHARS = 100;
    private static final String DEFAULT_DEVICE = "default";
    private static final String CHANNEL_IM = "IM_BUILTIN";
    private static final String ROUTER_CLARIFICATION_CARD = "ROUTER_CLARIFICATION";
    private static final String ROUTER_APPROVAL_CARD = "ROUTER_APPROVAL";
    private static final String CLARIFICATION_DENIED_REASON =
            "Only the asker, the avatar owner or a group admin can answer this clarification";
    private static final String APPROVAL_DENIED_REASON = "approval_owner_only";

    private final ImMessageMapper messageMapper;
    private final ImConversationMapper conversationMapper;
    private final ImConversationSettingMapper settingMapper;
    private final ImParticipantMapper participantMapper;
    private final ImReadCursorMapper readCursorMapper;
    private final ImStreamService streamService;
    private final ObjectProvider<EventIngestPort> ingestPortProvider;
    private final ObjectProvider<SuperAgentDirectorySpi> directoryPortProvider;
    private final ObjectProvider<EntityAgentDirectorySpi> entityDirectoryPortProvider;
    private final ObjectProvider<EntityAccessGuard> entityAccessGuardProvider;
    private final ObjectProvider<EntityContextSpi> entityContextProvider;
    private final ObjectProvider<SessionInputSpi> sessionInputPortProvider;
    private final ObjectProvider<UserSpi> userSpiProvider;
    private final ObjectProvider<UserNotificationPort> notificationPortProvider;
    private final AgentMetrics metrics;

    @org.springframework.beans.factory.annotation.Value("${buukle.agent.im.max-message-chars:8000}")
    private int maxMessageChars = 8000;
    @org.springframework.beans.factory.annotation.Value("${buukle.agent.im.rate-limit-per-minute:30}")
    private int rateLimitPerMinute = 30;

    @Autowired(required = false)
    private RedissonClient redissonClient;

    @Override
    @Transactional
    public MessageVO send(Long conversationId, SendMessageDTO dto) {
        Long userId = currentUserId();
        checkRateLimit(userId);
        ImConversation conversation = systemRead(() -> conversationMapper.selectById(conversationId));
        if (conversation == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "conversation not found");
        }
        assertActive(conversation);
        assertMember(conversationId, userId);
        assertAgentChattable(conversation, userId);
        assertEntityAccess(conversation, userId);
        assertMentionsAllowed(conversation, dto, userId);

        if (dto.getClientMsgId() != null && !dto.getClientMsgId().isBlank()) {
            ImMessage existing = messageMapper.selectOne(Wrappers.<ImMessage>lambdaQuery()
                    .eq(ImMessage::getConversationId, conversationId)
                    .eq(ImMessage::getClientMsgId, dto.getClientMsgId())
                    .last("LIMIT 1"));
            if (existing != null) {
                return toVO(existing);
            }
        }

        Long seq = conversationMapper.nextSeq(conversationId);
        if (seq == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "conversation not found");
        }
        String type = dto.getType() == null || dto.getType().isBlank()
                ? ImMessageType.TEXT : dto.getType().toUpperCase();
        String messageText = extractText(dto.getContent());
        if (messageText != null && messageText.length() > maxMessageChars) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "message is too long");
        }

        ImMessage message = new ImMessage();
        message.setConversationId(conversationId);
        message.setSeq(seq);
        message.setSenderType(ImParticipantType.USER);
        message.setSenderId(userId);
        message.setClientMsgId(dto.getClientMsgId());
        message.setType(type);
        message.setContent(JsonUtils.toJson(dto.getContent()));
        message.setReplyToId(dto.getReplyToId());
        message.setMentions(dto.getMentions() == null ? null : JsonUtils.toJson(dto.getMentions()));
        message.setStatus(ImMessageStatus.SENT);
        message.setActorType(ActorType.USER);
        message.setActorId(userId);
        try {
            messageMapper.insert(message);
        } catch (DuplicateKeyException e) {
            ImMessage existing = messageMapper.selectOne(Wrappers.<ImMessage>lambdaQuery()
                    .eq(ImMessage::getConversationId, conversationId)
                    .eq(ImMessage::getClientMsgId, dto.getClientMsgId())
                    .last("LIMIT 1"));
            if (existing != null) {
                return toVO(existing);
            }
            throw e;
        }

        LocalDateTime now = LocalDateTime.now();
        conversationMapper.updateLastMessage(conversationId, message.getId(), now);
        touchReadCursor(conversationId, userId, seq);

        publishToMembers(conversationId, message, userId);
        metrics.increment(AgentMetrics.IM_MESSAGE_SENT, AgentMetrics.TAG_SENDER, ActorType.USER);
        notifyMentions(conversation, message, dto, userId);
        ingest(conversationId, message, dto);
        return toVO(message);
    }

    @Override
    @Transactional
    public MessageVO sendAsAgent(Long conversationId, Long superAgentId, String text, String clientMsgId) {
        return sendAsAgent(conversationId, superAgentId, ImMessageType.TEXT,
                new ImTextContentVO(text == null ? "" : text), clientMsgId);
    }

    @Override
    @Transactional
    public MessageVO sendAsAgent(Long conversationId, Long superAgentId, String type,
                                 Object content, String clientMsgId) {
        ImConversation conversation = systemRead(() -> conversationMapper.selectById(conversationId));
        if (conversation == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "conversation not found");
        }
        assertActive(conversation);
        if (clientMsgId != null && !clientMsgId.isBlank()) {
            ImMessage existing = systemRead(() -> messageMapper.selectOne(Wrappers.<ImMessage>lambdaQuery()
                    .eq(ImMessage::getConversationId, conversationId)
                    .eq(ImMessage::getClientMsgId, clientMsgId)
                    .last("LIMIT 1")));
            if (existing != null) {
                return toVO(existing);
            }
        }
        Long seq = conversationMapper.nextSeq(conversationId);
        if (seq == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "conversation not found");
        }
        ImMessage message = new ImMessage();
        message.setConversationId(conversationId);
        message.setSeq(seq);
        message.setSenderType(ImParticipantType.AGENT);
        message.setSenderId(superAgentId);
        message.setClientMsgId(clientMsgId);
        message.setType(type == null || type.isBlank() ? ImMessageType.TEXT : type.toUpperCase());
        message.setContent(JsonUtils.toJson(content));
        message.setStatus(ImMessageStatus.SENT);
        message.setActorType(ActorType.AGENT);
        message.setActorId(superAgentId);
        try {
            messageMapper.insert(message);
        } catch (DuplicateKeyException e) {
            ImMessage existing = systemRead(() -> messageMapper.selectOne(Wrappers.<ImMessage>lambdaQuery()
                    .eq(ImMessage::getConversationId, conversationId)
                    .eq(ImMessage::getClientMsgId, clientMsgId)
                    .last("LIMIT 1")));
            if (existing != null) {
                return toVO(existing);
            }
            throw e;
        }
        conversationMapper.updateLastMessage(conversationId, message.getId(), LocalDateTime.now());
        publishToMembers(conversationId, message, superAgentId);
        metrics.increment(AgentMetrics.IM_MESSAGE_SENT, AgentMetrics.TAG_SENDER, ActorType.AGENT);
        return toVO(message);
    }

    @Override
    @Transactional
    public MessageVO updateAsAgent(Long conversationId, Long messageId, String type, Object content) {
        ImMessage message = systemRead(() -> messageMapper.selectById(messageId));
        if (message == null || !conversationId.equals(message.getConversationId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "message not found");
        }
        if (!ImParticipantType.AGENT.equals(message.getSenderType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "only agent messages can be updated");
        }
        message.setType(type == null || type.isBlank() ? ImMessageType.TEXT : type.toUpperCase());
        message.setContent(JsonUtils.toJson(content));
        messageMapper.updateById(message);
        publishToMembers(conversationId, message, message.getSenderId(), ImStreamEventType.MESSAGE_UPDATED);
        return toVO(message);
    }

    @Override
    @Transactional
    public MessageVO edit(Long conversationId, Long messageId, Object content) {
        Long userId = currentUserId();
        ImMessage message = requireOwnMessage(conversationId, messageId, userId);
        message.setContent(JsonUtils.toJson(content));
        message.setStatus(ImMessageStatus.EDITED);
        messageMapper.updateById(message);
        publishToMembers(conversationId, message, userId, ImStreamEventType.MESSAGE_UPDATED);
        return toVO(message);
    }

    @Override
    @Transactional
    public void recall(Long conversationId, Long messageId) {
        Long userId = currentUserId();
        ImMessage message = requireOwnMessage(conversationId, messageId, userId);
        message.setStatus(ImMessageStatus.RECALLED);
        message.setContent(JsonUtils.toJson(new ImTextContentVO("")));
        messageMapper.updateById(message);
        publishToMembers(conversationId, message, userId, ImStreamEventType.MESSAGE_RECALLED);
    }

    private ImMessage requireOwnMessage(Long conversationId, Long messageId, Long userId) {
        ImMessage message = systemRead(() -> messageMapper.selectById(messageId));
        if (message == null || !conversationId.equals(message.getConversationId())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "message not found");
        }
        if (!ImParticipantType.USER.equals(message.getSenderType())
                || !userId.equals(message.getSenderId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return message;
    }

    @Override
    public List<MessageVO> list(Long conversationId, Long beforeSeq, Long afterSeq, int limit) {
        return page(conversationId, beforeSeq, afterSeq, limit).getRows();
    }

    @Override
    public ImMessagePageVO page(Long conversationId, Long beforeSeq, Long afterSeq, int limit) {
        Long userId = currentUserId();
        assertMember(conversationId, userId);
        long clearedSeq = clearedSeqFor(conversationId, userId);
        int size = normalizeLimit(limit);
        boolean ascending = afterSeq != null && afterSeq > 0;
        List<ImMessage> messages = fetch(conversationId, beforeSeq, afterSeq, size + 1, ascending, clearedSeq);
        boolean hasMore = messages.size() > size;
        if (hasMore) {
            messages = new java.util.ArrayList<>(messages.subList(0, size));
        }
        if (!ascending) {
            messages = messages.reversed();
        }
        ImMessagePageVO page = new ImMessagePageVO();
        List<MessageVO> rows = messages.stream().map(this::toVO).toList();
        fillAgentSenders(rows);
        fillClarificationAccess(rows);
        page.setRows(rows);
        page.setHasMore(hasMore);
        if (!messages.isEmpty()) {
            if (ascending) {
                page.setNextAfterSeq(messages.get(messages.size() - 1).getSeq());
            } else {
                page.setNextBeforeSeq(messages.get(0).getSeq());
            }
        }
        return page;
    }

    @Override
    public ImMessagePageVO search(Long conversationId, String keyword, Long beforeSeq, int limit) {
        Long userId = currentUserId();
        assertMember(conversationId, userId);
        if (keyword == null || keyword.isBlank()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "keyword is required");
        }
        String trimmed = keyword.trim();
        String normalized = trimmed.length() > MAX_SEARCH_KEYWORD_CHARS
                ? trimmed.substring(0, MAX_SEARCH_KEYWORD_CHARS) : trimmed;
        long clearedSeq = clearedSeqFor(conversationId, userId);
        int size = normalizeLimit(limit);
        List<ImMessage> messages = systemRead(() -> messageMapper.search(
                conversationId, normalized, beforeSeq, clearedSeq, size + 1));
        boolean hasMore = messages.size() > size;
        if (hasMore) {
            messages = new java.util.ArrayList<>(messages.subList(0, size));
        }
        messages = messages.reversed();
        ImMessagePageVO page = new ImMessagePageVO();
        List<MessageVO> rows = messages.stream().map(this::toVO).toList();
        fillAgentSenders(rows);
        fillClarificationAccess(rows);
        page.setRows(rows);
        page.setHasMore(hasMore);
        if (!messages.isEmpty()) {
            page.setNextBeforeSeq(messages.get(0).getSeq());
        }
        return page;
    }

    private List<ImMessage> fetch(Long conversationId, Long beforeSeq, Long afterSeq,
                                  int limit, boolean ascending, long clearedSeq) {
        var query = Wrappers.<ImMessage>lambdaQuery()
                .eq(ImMessage::getConversationId, conversationId)
                .gt(ImMessage::getSeq, clearedSeq);
        if (beforeSeq != null && beforeSeq > 0) {
            query.lt(ImMessage::getSeq, beforeSeq);
        }
        if (afterSeq != null && afterSeq > 0) {
            query.gt(ImMessage::getSeq, afterSeq);
        }
        if (ascending) {
            query.orderByAsc(ImMessage::getSeq);
        } else {
            query.orderByDesc(ImMessage::getSeq);
        }
        query.last("LIMIT " + limit);
        return systemRead(() -> messageMapper.selectList(query));
    }

    private long clearedSeqFor(Long conversationId, Long userId) {
        if (conversationId == null || userId == null) {
            return 0L;
        }
        ImConversationSetting setting = systemRead(() -> settingMapper.selectOne(
                Wrappers.<ImConversationSetting>lambdaQuery()
                        .eq(ImConversationSetting::getConversationId, conversationId)
                        .eq(ImConversationSetting::getUserId, userId)
                        .last("LIMIT 1")));
        return setting == null || setting.getClearedSeq() == null ? 0L : setting.getClearedSeq();
    }

    private static int normalizeLimit(int limit) {
        return limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, MAX_LIMIT);
    }

    private void publishToMembers(Long conversationId, ImMessage message, Long senderId) {
        publishToMembers(conversationId, message, senderId, ImStreamEventType.MESSAGE_CREATED);
    }

    private void publishToMembers(Long conversationId, ImMessage message, Long senderId, String eventType) {
        if (ImStreamEventType.MESSAGE_CREATED.equals(eventType)) {
            settingMapper.unhideByConversation(conversationId);
        }
        ImStreamEvent event = ImStreamEvent.builder()
                .type(eventType)
                .conversationId(conversationId)
                .messageId(message.getId())
                .seq(message.getSeq())
                .senderType(message.getSenderType())
                .senderId(message.getSenderId())
                .clientMsgId(message.getClientMsgId())
                .timestamp(System.currentTimeMillis())
                .previewText(ImStreamEventType.MESSAGE_RECALLED.equals(eventType)
                        ? "[Message recalled]" : previewText(message))
                .createdAt(message.getCreatedAt() == null ? null : message.getCreatedAt().format(DTF))
                .build();
        afterCommit(() -> deliverToMembers(conversationId, event));
    }

    private void deliverToMembers(Long conversationId, ImStreamEvent event) {
        // DataPermissionInterceptor injects created_by = current user into SELECTs.
        // Participant rows are stamped with the conversation creator, so a reply from
        // the other member would otherwise resolve an empty member list and emit no SSE.
        List<ImParticipant> members = systemRead(() -> participantMapper.selectList(
                Wrappers.<ImParticipant>lambdaQuery()
                        .eq(ImParticipant::getConversationId, conversationId)
                        .eq(ImParticipant::getParticipantType, ImParticipantType.USER)));
        for (ImParticipant member : members) {
            if (member.getParticipantId() != null) {
                streamService.publish(member.getParticipantId(), event);
            }
        }
    }

    /**
     * Publish after the surrounding transaction commits, otherwise clients can
     * receive message_created and query the conversation before it is visible.
     */
    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private static String previewText(ImMessage message) {
        if (message.getContent() == null || message.getContent().isBlank()) {
            return "";
        }
        try {
            Object parsed = JsonUtils.parse(message.getContent(), Object.class);
            if (parsed instanceof Map<?, ?> map) {
                for (String key : List.of("text", "summary", "fileName", "title")) {
                    Object value = map.get(key);
                    if (value instanceof String text && !text.isBlank()) {
                        return text;
                    }
                }
            }
        } catch (Exception ignored) {
            // fall through to type label
        }
        if (ImMessageType.IMAGE.equals(message.getType())) {
            return "[Image]";
        }
        if (ImMessageType.FILE.equals(message.getType())) {
            return "[File]";
        }
        if (ImMessageType.CARD.equals(message.getType())) {
            return "[Card]";
        }
        if (ImMessageType.SYSTEM.equals(message.getType())) {
            return "[System message]";
        }
        return "";
    }

    private void assertEntityAccess(ImConversation conversation, Long userId) {
        if (conversation == null || conversation.getBizType() == null
                || conversation.getBizId() == null) {
            return;
        }
        entityAccessGuardProvider.orderedStream()
                .filter(guard -> guard.supports(conversation.getBizType()))
                .findFirst()
                .ifPresent(guard -> guard.assertCanView(
                        conversation.getBizType(), conversation.getBizId(), userId));
    }

    /**
     * Rejects @ targets the caller cannot see. Agent mentions must resolve to a
     * member public avatar, a conversation participant or an entity binding;
     * user mentions must resolve to a member of this conversation.
     */
    private void assertMentionsAllowed(ImConversation conversation, SendMessageDTO dto,
                                       Long userId) {
        if (dto.getMentions() == null || dto.getMentions().isEmpty()) {
            return;
        }
        List<ImParticipant> userRows = systemRead(() -> participantMapper.selectList(
                Wrappers.<ImParticipant>lambdaQuery()
                        .eq(ImParticipant::getConversationId, conversation.getId())
                        .eq(ImParticipant::getParticipantType, ImParticipantType.USER)));
        Set<Long> memberIds = new HashSet<>();
        for (ImParticipant row : userRows) {
            if (row.getParticipantId() != null) {
                memberIds.add(row.getParticipantId());
            }
        }
        Set<Long> allowedAgents = new HashSet<>(participantAgentIds(conversation.getId()));
        if (ImConversationType.GROUP.equalsIgnoreCase(conversation.getType())) {
            SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
            if (directory != null && !memberIds.isEmpty()) {
                directory.listPublicByOwners(memberIds).stream()
                        .map(ChatAgentIdentity::agentId)
                        .filter(Objects::nonNull)
                        .forEach(allowedAgents::add);
            }
        }
        if (conversation.getBizType() != null && conversation.getBizId() != null) {
            EntityAgentDirectorySpi entityDirectory = entityDirectoryPortProvider.getIfAvailable();
            if (entityDirectory != null) {
                allowedAgents.addAll(entityDirectory.listBoundAgentIds(
                        conversation.getBizType(), conversation.getBizId(), userId));
            }
        }
        for (MentionDTO mention : dto.getMentions()) {
            if (mention == null || mention.getType() == null || mention.getId() == null) {
                continue;
            }
            if (ImParticipantType.AGENT.equalsIgnoreCase(mention.getType())) {
                if (!allowedAgents.contains(mention.getId())) {
                    throw new BizException(CommonErrorCode.FORBIDDEN,
                            "mention target is not available in this conversation");
                }
            } else if (ImParticipantType.USER.equalsIgnoreCase(mention.getType())
                    && !memberIds.contains(mention.getId())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "mention target is not a member of this conversation");
            }
        }
    }

    /** One notification per mentioned member; the writer updates on re-send. */
    private void notifyMentions(ImConversation conversation, ImMessage message,
                                SendMessageDTO dto, Long senderId) {
        if (dto.getMentions() == null || dto.getMentions().isEmpty()) {
            return;
        }
        UserNotificationPort port = notificationPortProvider.getIfAvailable();
        if (port == null) {
            return;
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put(NotificationPayloadKeys.SENDER_NAME, currentSpeakerName());
        payload.put(NotificationPayloadKeys.CONVERSATION_ID, conversation.getId());
        payload.put(NotificationPayloadKeys.CONVERSATION_TITLE,
                conversation.getTitle() == null ? "" : conversation.getTitle());
        payload.put(NotificationPayloadKeys.TEXT, extractText(dto.getContent()));
        Set<Long> notified = new HashSet<>();
        for (MentionDTO mention : dto.getMentions()) {
            if (mention == null || mention.getId() == null
                    || !ImParticipantType.USER.equalsIgnoreCase(mention.getType())) {
                continue;
            }
            Long target = mention.getId();
            if (target.equals(senderId) || !notified.add(target)) {
                continue;
            }
            port.notifyUser(new UserNotificationCommand(
                    conversation.getTenantId(), target, NotificationTypes.MENTION,
                    NotificationKeys.MENTION_TITLE, null, payload,
                    NotificationSourceTypes.IM_MESSAGE, message.getId()));
        }
    }

    private List<Long> participantAgentIds(Long conversationId) {
        return systemRead(() -> participantMapper.selectList(
                        Wrappers.<ImParticipant>lambdaQuery()
                                .eq(ImParticipant::getConversationId, conversationId)
                                .eq(ImParticipant::getParticipantType, ImParticipantType.AGENT)))
                .stream()
                .map(ImParticipant::getParticipantId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    /** Paused avatars cannot receive new messages in their direct chats. */
    private void assertAgentChattable(ImConversation conversation, Long userId) {
        if (!"DM".equalsIgnoreCase(conversation.getType())) {
            return;
        }
        SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
        if (directory == null) {
            return;
        }
        List<ImParticipant> agents = systemRead(() -> participantMapper.selectList(
                Wrappers.<ImParticipant>lambdaQuery()
                        .eq(ImParticipant::getConversationId, conversation.getId())
                        .eq(ImParticipant::getParticipantType, ImParticipantType.AGENT)));
        for (ImParticipant agent : agents) {
            ChatAgentIdentity identity = directory.resolveForChat(
                    agent.getParticipantId(), userId);
            if (identity != null && !SuperAgentStatus.ACTIVE.equals(identity.status())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "digital avatar is paused; resume it before chatting");
            }
        }
    }

    private boolean shouldIngest(Long conversationId, SendMessageDTO dto) {        ImConversation conversation = systemRead(() -> conversationMapper.selectById(conversationId));
        if (conversation == null || !"GROUP".equals(conversation.getType())) {
            return true;
        }
        String trigger = ImGateConfig.TRIGGER_MENTION;
        if (conversation.getGateConfig() != null && !conversation.getGateConfig().isBlank()) {
            try {
                ImGateConfig config = JsonUtils.parse(conversation.getGateConfig(), ImGateConfig.class);
                if (config != null && config.getTrigger() != null) {
                    trigger = config.getTrigger();
                }
            } catch (Exception ignored) {
                // Fall back to MENTION.
            }
        }
        if (!ImGateConfig.TRIGGER_MENTION.equalsIgnoreCase(trigger)) {
            return true;
        }
        if (dto.getMentions() == null) {
            return false;
        }
        return dto.getMentions().stream()
                .anyMatch(mention -> mention != null && mention.getType() != null
                        && ImParticipantType.AGENT.equalsIgnoreCase(mention.getType()));
    }

    private void ingest(Long conversationId, ImMessage message, SendMessageDTO dto) {
        EventIngestPort port = ingestPortProvider.getIfAvailable();
        if (port == null) {
            return;
        }
        if (!shouldIngest(conversationId, dto)) {
            return;
        }
        try {
            List<Long> memberIds = systemRead(() -> participantMapper.selectList(
                            Wrappers.<ImParticipant>lambdaQuery()
                                    .eq(ImParticipant::getConversationId, conversationId)
                                    .eq(ImParticipant::getParticipantType, ImParticipantType.USER)))
                    .stream()
                    .map(ImParticipant::getParticipantId)
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
            ImConversation conversation = systemRead(
                    () -> conversationMapper.selectById(conversationId));
            List<Long> agentIds = agentIdsFor(conversationId, conversation, memberIds);
            var result = port.ingest(new NormalizedEvent(
                    CHANNEL_IM,
                    String.valueOf(conversationId),
                    String.valueOf(message.getId()),
                    "IM_MESSAGE",
                    String.valueOf(message.getSenderId()),
                    false,
                    extractText(dto.getContent()),
                    List.of(),
                    JsonUtils.toJson(eventMeta(message, dto, agentIds, conversation, memberIds)),
                    null
            ));
            if (result != null && result.threadId() != null) {
                conversationMapper.updateThreadId(conversationId, result.threadId());
            }
        } catch (Exception e) {
            // Event ingestion failure must not block message sending; outbox/retry compensation can follow later
            log.warn("IM event ingest failed: conversation={}, message={}, error={}",
                    conversationId, message.getId(), e.getMessage());
        }
    }

    /**
     * Avatars are not participants: a group exposes every public avatar of its
     * members, while a DM keeps the single agent participant it was opened with.
     */
    private List<Long> agentIdsFor(Long conversationId, ImConversation conversation,
                                   List<Long> memberIds) {
        if (conversation == null
                || !ImConversationType.GROUP.equalsIgnoreCase(conversation.getType())) {
            return systemRead(() -> participantMapper.selectList(Wrappers.<ImParticipant>lambdaQuery()
                            .eq(ImParticipant::getConversationId, conversationId)
                            .eq(ImParticipant::getParticipantType, ImParticipantType.AGENT)))
                    .stream().map(ImParticipant::getParticipantId)
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
        }
        List<Long> result = new ArrayList<>();
        SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
        if (directory != null && !memberIds.isEmpty()) {
            result.addAll(directory.listPublicByOwners(memberIds).stream()
                    .map(ChatAgentIdentity::agentId)
                    .filter(Objects::nonNull)
                    .toList());
        }
        EntityAgentDirectorySpi entityDirectory = entityDirectoryPortProvider.getIfAvailable();
        if (entityDirectory != null && conversation.getBizType() != null
                && conversation.getBizId() != null) {
            result.addAll(entityDirectory.listBoundAgentIds(
                    conversation.getBizType(), conversation.getBizId(), currentUserId()));
        }
        return result.stream().filter(Objects::nonNull).distinct().toList();
    }

    private ImEventMetaVO eventMeta(ImMessage message, SendMessageDTO dto,
                                    List<Long> agentIds, ImConversation conversation,
                                    List<Long> memberIds) {
        ImEventMetaVO meta = new ImEventMetaVO();
        meta.setType(message.getType());
        meta.setMentions(dto.getMentions() == null ? List.of() : dto.getMentions());
        meta.setAgentIds(agentIds);
        meta.setConversationType(conversation == null ? null : conversation.getType());
        meta.setConversationTitle(conversation == null ? "" : conversation.getTitle());
        meta.setPurpose(conversation == null ? "" : conversation.getPurpose());
        meta.setGateConfig(conversation == null ? "" : conversation.getGateConfig());
        meta.setEntityType(conversation == null ? null : conversation.getBizType());
        meta.setEntityId(conversation == null ? null : conversation.getBizId());
        meta.setEntityPurpose(conversation == null ? null : conversation.getBizPurpose());
        KeyedList<String, String> entityContext = entityContext(conversation, message.getSenderId());
        if (entityContext == null) {
            meta.setEntityContext(null);
        } else {
            Map<String, String> entityContextMap = new LinkedHashMap<>();
            for (KeyedValue<String, String> entry : entityContext.entries()) {
                entityContextMap.put(entry.key(), entry.value());
            }
            meta.setEntityContext(entityContextMap);
        }
        meta.setLocale(conversation == null ? null : conversation.getLocale());
        meta.setMemberUserIds(memberIds);
        meta.setSpeakerId(message.getSenderId());
        meta.setSpeakerName(currentSpeakerName());
        return meta;
    }

    /**
     * Resolved on the request thread so the provider can use the caller's
     * access context; the router then injects the flat map into the prompt.
     */
    private KeyedList<String, String> entityContext(ImConversation conversation, Long viewerId) {
        if (conversation == null || conversation.getBizType() == null
                || conversation.getBizId() == null || viewerId == null) {
            return null;
        }
        EntityContextSpi provider = entityContextProvider.orderedStream()
                .filter(candidate -> candidate.supports(conversation.getBizType()))
                .findFirst()
                .orElse(null);
        if (provider == null) {
            return null;
        }
        try {
            EntityContext context = provider.describe(
                    conversation.getBizType(), conversation.getBizId(), viewerId);
            if (context == null) {
                return null;
            }
            List<KeyedValue<String, String>> result = new ArrayList<>();
            putContextValue(result, EntityContextKeys.TITLE, context.title());
            putContextValue(result, EntityContextKeys.STATUS, context.status());
            putContextValue(result, EntityContextKeys.SUMMARY, context.summary());
            if (context.attributes() != null) {
                context.attributes().forEach((key, value) -> putContextValue(result, key, value));
            }
            return result.isEmpty() ? null : KeyedList.fromEntries(result);
        } catch (Exception e) {
            log.warn("Entity context lookup failed: type={}, id={}, error={}",
                    conversation.getBizType(), conversation.getBizId(), e.getMessage());
            return null;
        }
    }

    private static void putContextValue(List<KeyedValue<String, String>> target, String key, String value) {
        if (key == null || value == null || value.isBlank()) {
            return;
        }
        target.add(new KeyedValue<>(key, value));
    }

    private static String currentSpeakerName() {
        String displayName = AuthContext.getDisplayName();
        if (displayName != null && !displayName.isBlank()) {
            return displayName;
        }
        return AuthContext.getUsername();
    }

    private static String extractText(Object content) {
        if (content == null) {
            return "";
        }
        if (content instanceof String s) {
            return s;
        }
        if (content instanceof ImTextContentVO text) {
            return text.getText() == null ? "" : text.getText();
        }
        if (content instanceof Map<?, ?> map) {
            Object text = map.get("text");
            return text == null ? JsonUtils.toJson(content) : String.valueOf(text);
        }
        return JsonUtils.toJson(content);
    }

    private void touchReadCursor(Long conversationId, Long userId, Long seq) {
        ImReadCursor cursor = readCursorMapper.selectOne(Wrappers.<ImReadCursor>lambdaQuery()
                .eq(ImReadCursor::getConversationId, conversationId)
                .eq(ImReadCursor::getUserId, userId)
                .eq(ImReadCursor::getDeviceId, DEFAULT_DEVICE)
                .last("LIMIT 1"));
        if (cursor == null) {
            cursor = new ImReadCursor();
            cursor.setConversationId(conversationId);
            cursor.setUserId(userId);
            cursor.setDeviceId(DEFAULT_DEVICE);
            cursor.setLastReadSeq(seq);
            readCursorMapper.insert(cursor);
        } else if (cursor.getLastReadSeq() == null || cursor.getLastReadSeq() < seq) {
            cursor.setLastReadSeq(seq);
            readCursorMapper.updateById(cursor);
        }
    }

    /**
     * Agent messages are written by the background Outbound (created_by=system), so user reads must
     * bypass the created_by data permission; membership has already been verified before the call.
     */
    private void checkRateLimit(Long userId) {
        if (redissonClient == null || rateLimitPerMinute <= 0) {
            return;
        }
        long minute = System.currentTimeMillis() / 60000;
        String key = "im:rate:" + userId + ":" + minute;
        RAtomicLong counter = redissonClient.getAtomicLong(key);
        long value = counter.incrementAndGet();
        if (value == 1) {
            counter.expire(java.time.Duration.ofMinutes(2));
        }
        if (value > rateLimitPerMinute) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "too many messages");
        }
    }

    private <T> T systemRead(java.util.function.Supplier<T> supplier) {
        String tenant = TenantUtil.get();
        TenantScope scope = TenantScopeHolder.get();
        boolean admin = AuthContext.isSuperAdmin();
        TenantUtil.stop();
        TenantScopeHolder.clear();
        AuthContext.setSuperAdmin(true);
        try {
            return supplier.get();
        } finally {
            AuthContext.setSuperAdmin(admin);
            if (tenant != null) {
                TenantUtil.start(tenant);
            }
            if (scope == null) {
                TenantScopeHolder.clear();
            } else {
                TenantScopeHolder.start(scope);
            }
        }
    }

    /** Adds the avatar name and its owner so the wall can label agent messages. */
    private void fillAgentSenders(List<MessageVO> rows) {
        if (rows == null || rows.isEmpty()) {
            return;
        }
        Set<Long> agentIds = new HashSet<>();
        for (MessageVO row : rows) {
            if (ImParticipantType.AGENT.equalsIgnoreCase(row.getSenderType())
                    && row.getSenderId() != null) {
                agentIds.add(row.getSenderId());
            }
        }
        if (agentIds.isEmpty()) {
            return;
        }
        SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
        if (directory == null) {
            return;
        }
        KeyedList<Long, ChatAgentIdentity> agents = directory.findByIds(agentIds);
        if (agents.isEmpty()) {
            return;
        }
        Set<Long> ownerIds = new HashSet<>();
        for (ChatAgentIdentity identity : agents.values()) {
            if (identity.ownerUserId() != null) {
                ownerIds.add(identity.ownerUserId());
            }
        }
        KeyedList<Long, UserIdentityVO> owners = KeyedList.empty();
        if (!ownerIds.isEmpty()) {
            UserSpi userSpi = userSpiProvider.getIfAvailable();
            if (userSpi != null) {
                owners = userSpi.identityMap(ownerIds);
            }
        }
        Long viewerId = AuthContext.getUserId();
        for (MessageVO row : rows) {
            Long senderId = row.getSenderId();
            ChatAgentIdentity identity = senderId == null ? null : agents.get(senderId);
            if (identity == null) {
                continue;
            }
            row.setSenderName(identity.name());
            Long ownerUserId = identity.ownerUserId();
            row.setSenderOwnerName(userLabel(ownerUserId == null ? null : owners.get(ownerUserId)));
            row.setOwnAgent(viewerId != null && ownerUserId != null
                    && viewerId.equals(ownerUserId));
        }
    }

    /**
     * Clarification cards follow the group visibility setting. Strict groups expose the card only
     * to the asker, the avatar owner and group administrators; everyone else gets a redacted card
     * so the conversation keeps its shape without leaking the question.
     */
    private void fillClarificationAccess(List<MessageVO> rows) {
        if (rows == null || rows.isEmpty()) {
            return;
        }
        SessionInputSpi spi = sessionInputPortProvider.getIfAvailable();
        if (spi == null) {
            return;
        }
        Long viewerId = AuthContext.getUserId();
        Map<Long, ClarificationContext> conversations = new HashMap<>();
        AgentContextSnapshot caller = AgentContextSnapshot.capture();
        try {
            for (MessageVO row : rows) {
                if (!ImMessageType.CARD.equalsIgnoreCase(row.getType())) {
                    continue;
                }
                TaskCardPayload card = parseCard(row.getContent());
                if (card == null || card.getInputId() == null) {
                    continue;
                }
                boolean approval = ROUTER_APPROVAL_CARD.equalsIgnoreCase(card.getCardType());
                if (!approval && !ROUTER_CLARIFICATION_CARD.equalsIgnoreCase(card.getCardType())) {
                    continue;
                }
                ClarificationContext context = conversations.computeIfAbsent(
                        row.getConversationId(), id -> clarificationContext(id, viewerId));
                if (context == null) {
                    continue;
                }
                if (approval) {
                    // Approval cards stay visible to the room, but only the avatar
                    // owner (or a platform super admin) may authorize the tool calls.
                    row.setCanView(true);
                    if (viewerId == null) {
                        row.setCanAnswer(false);
                        continue;
                    }
                    SessionInputVO input = spi.findPendingApprovalByInput(
                            context.threadId(), card.getInputId());
                    caller.restore();
                    if (input == null) {
                        row.setCanAnswer(false);
                        continue;
                    }
                    Long superAgentId = card.getSuperAgentId() != null
                            ? card.getSuperAgentId() : input.getSuperAgentId();
                    boolean allowed = isAvatarOwnerOrSuperAdmin(superAgentId);
                    row.setCanAnswer(allowed);
                    if (!allowed) {
                        row.setDeniedReason(APPROVAL_DENIED_REASON);
                    }
                    continue;
                }
                if (viewerId == null || !context.strict()) {
                    // Open groups (the default) need no extra lookup: every member can answer.
                    row.setCanView(true);
                    row.setCanAnswer(true);
                    continue;
                }
                SessionInputVO input = spi.findPendingByInput(context.threadId(), card.getInputId());
                caller.restore();
                if (input == null) {
                    // Already answered/cancelled: the resolved card is visible to the room.
                    row.setCanView(true);
                    row.setCanAnswer(false);
                    continue;
                }
                boolean allowed = canAnswerClarification(context, input, viewerId);
                row.setCanView(allowed);
                row.setCanAnswer(allowed);
                if (!allowed) {
                    row.setDeniedReason(CLARIFICATION_DENIED_REASON);
                    row.setContent(hiddenCard(card));
                }
            }
        } finally {
            caller.restore();
        }
    }

    private boolean isAvatarOwnerOrSuperAdmin(Long superAgentId) {
        if (AuthContext.isSuperAdmin()) {
            return true;
        }
        if (superAgentId == null) {
            return false;
        }
        SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
        if (directory == null) {
            return false;
        }
        ChatAgentIdentity identity = directory.findByIds(List.of(superAgentId)).get(superAgentId);
        return identity != null && Objects.equals(AuthContext.getUserId(), identity.ownerUserId());
    }

    private ClarificationContext clarificationContext(Long conversationId, Long viewerId) {
        ImConversation conversation = systemRead(() -> conversationMapper.selectById(conversationId));
        if (conversation == null || conversation.getThreadId() == null) {
            return null;
        }
        boolean strict = false;
        if (conversation.getGateConfig() != null && !conversation.getGateConfig().isBlank()) {
            try {
                ImGateConfig config = JsonUtils.parse(conversation.getGateConfig(), ImGateConfig.class);
                strict = config != null && Boolean.TRUE.equals(config.getClarificationStrict());
            } catch (Exception ignored) {
                strict = false;
            }
        }
        String role = null;
        if (viewerId != null) {
            ImParticipant member = systemRead(() -> participantMapper.selectOne(
                    Wrappers.<ImParticipant>lambdaQuery()
                            .eq(ImParticipant::getConversationId, conversationId)
                            .eq(ImParticipant::getParticipantType, ImParticipantType.USER)
                            .eq(ImParticipant::getParticipantId, viewerId)
                            .last("LIMIT 1")));
            role = member == null ? null : member.getRole();
        }
        return new ClarificationContext(conversation.getThreadId(), strict, role);
    }

    private boolean canAnswerClarification(ClarificationContext context, SessionInputVO input,
                                           Long viewerId) {
        if (input.getRequestedBy() != null && input.getRequestedBy().equals(viewerId)) {
            return true;
        }
        SuperAgentDirectorySpi directory = directoryPortProvider.getIfAvailable();
        Long superAgentId = input.getSuperAgentId();
        if (directory != null && superAgentId != null) {
            ChatAgentIdentity identity = directory.findByIds(List.of(superAgentId))
                    .get(superAgentId);
            if (identity != null && viewerId.equals(identity.ownerUserId())) {
                return true;
            }
        }
        return ImParticipantRole.OWNER.equals(context.role())
                || ImParticipantRole.ADMIN.equals(context.role());
    }

    private TaskCardPayload parseCard(Object content) {
        if (content == null) {
            return null;
        }
        try {
            return content instanceof TaskCardPayload card
                    ? card : JsonUtils.parse(JsonUtils.toJson(content), TaskCardPayload.class);
        } catch (Exception e) {
            return null;
        }
    }

    private String hiddenCard(TaskCardPayload original) {
        TaskCardPayload hidden = new TaskCardPayload();
        hidden.setCardType(original.getCardType());
        hidden.setStatus(original.getStatus());
        hidden.setHidden(true);
        return JsonUtils.toJson(hidden);
    }

    private record ClarificationContext(Long threadId, boolean strict, String role) {
    }

    /** Mirrors the console label rule: provider@subject for SSO users. */
    private static String userLabel(UserIdentityVO identity) {
        if (identity == null) {
            return null;
        }
        if (identity.getSsoProviderCode() != null && identity.getSsoSubject() != null) {
            return identity.getSsoProviderCode() + "@" + identity.getSsoSubject();
        }
        if (identity.getDisplayName() != null && !identity.getDisplayName().isBlank()) {
            return identity.getDisplayName();
        }
        if (identity.getEnglishName() != null && !identity.getEnglishName().isBlank()) {
            return identity.getEnglishName();
        }
        return identity.getUsername();
    }

    private MessageVO toVO(ImMessage message) {
        MessageVO vo = new MessageVO();
        vo.setId(message.getId());
        vo.setConversationId(message.getConversationId());
        vo.setSeq(message.getSeq());
        vo.setSenderType(message.getSenderType());
        vo.setSenderId(message.getSenderId());
        vo.setClientMsgId(message.getClientMsgId());
        vo.setType(message.getType());
        vo.setContent(parseJson(message.getContent()));
        vo.setReplyToId(message.getReplyToId());
        vo.setMentions(parseJson(message.getMentions()));
        vo.setStatus(message.getStatus());
        vo.setCreatedAt(message.getCreatedAt() == null ? null : message.getCreatedAt().format(DTF));
        return vo;
    }

    private static Object parseJson(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return JsonUtils.parse(json, Object.class);
        } catch (Exception e) {
            return json;
        }
    }

    /** Archived conversations are read-only history: no new messages from users or agents. */
    private static void assertActive(ImConversation conversation) {
        // Null status is a legacy row; treat it as active, only an explicit non-active status blocks.
        String status = conversation.getStatus();
        if (status != null && !ImConversationStatus.ACTIVE.equals(status)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "conversation is archived");
        }
    }

    private void assertMember(Long conversationId, Long userId) {
        long count = systemRead(() -> participantMapper.selectCount(Wrappers.<ImParticipant>lambdaQuery()
                .eq(ImParticipant::getConversationId, conversationId)
                .eq(ImParticipant::getParticipantType, ImParticipantType.USER)
                .eq(ImParticipant::getParticipantId, userId)));
        if (count == 0) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
    }

    private static Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }
}
