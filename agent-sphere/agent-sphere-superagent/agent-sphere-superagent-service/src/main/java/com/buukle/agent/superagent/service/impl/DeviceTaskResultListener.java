package com.buukle.agent.superagent.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.channel.spi.OutboundFormat;
import com.buukle.agent.common.constant.ActorType;
import com.buukle.agent.device.spi.DeviceTaskBusinessTypes;
import com.buukle.agent.device.spi.DeviceTaskCompletedEvent;
import com.buukle.agent.device.spi.DeviceTaskFailedEvent;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.superagent.domain.AgentOutboundMessage;
import com.buukle.agent.superagent.domain.AgentSuperAgent;
import com.buukle.agent.superagent.dtvo.enums.AgentOutboundMessageStatus;
import com.buukle.agent.superagent.dtvo.vo.AgentOutboundPayloadVO;
import com.buukle.agent.superagent.repository.AgentOutboundMessageMapper;
import com.buukle.agent.superagent.repository.AgentSuperAgentMapper;
import com.buukle.agent.superagent.service.event.AgentOutboundWakePublisher;
import com.buukle.agent.superagent.spi.ProjectMentionTaskCompletedEvent;
import com.buukle.agent.superagent.spi.ProjectMentionTaskFailedEvent;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Turns device task results into agent outbound messages / project-mention events. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DeviceTaskResultListener {

    private static final String IDEMPOTENCY_PREFIX = "device-task-";
    private static final int MAX_ERROR_CHARS = 1_000;

    private final AgentSuperAgentMapper agentMapper;
    private final AgentOutboundMessageMapper outboundMapper;
    private final AgentOutboundWakePublisher outboundWakePublisher;
    private final UserSpi userSpi;
    private final ApplicationEventPublisher eventPublisher;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onCompleted(DeviceTaskCompletedEvent event) {
        if (DeviceTaskBusinessTypes.PROJECT_MENTION.equals(event.businessType())) {
            AgentSuperAgent agent = agentMapper.selectById(event.superAgentId());
            if (event.businessId() != null && agent != null) {
                eventPublisher.publishEvent(new ProjectMentionTaskCompletedEvent(
                        event.tenantId(), event.taskId(), event.businessId(),
                        agent.getId(), agent.getName(), event.text()));
            }
            return;
        }
        AgentSuperAgent agent = agentMapper.selectById(event.superAgentId());
        if (agent == null) {
            log.warn("Device task completed without agent: task={}, agent={}",
                    event.taskId(), event.superAgentId());
            return;
        }
        enqueueReply(event, agent);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onFailed(DeviceTaskFailedEvent event) {
        if (!DeviceTaskBusinessTypes.PROJECT_MENTION.equals(event.businessType())
                || event.businessId() == null) {
            return;
        }
        String message = event.errorMessage() == null || event.errorMessage().isBlank()
                ? event.errorCode() : event.errorMessage();
        eventPublisher.publishEvent(new ProjectMentionTaskFailedEvent(
                event.tenantId(), event.taskId(), event.businessId(),
                event.superAgentId(), message));
    }

    private void enqueueReply(DeviceTaskCompletedEvent event, AgentSuperAgent agent) {
        String idempotencyKey = IDEMPOTENCY_PREFIX + event.taskId();
        AgentOutboundMessage existing = outboundMapper.selectOne(
                Wrappers.<AgentOutboundMessage>lambdaQuery()
                        .eq(AgentOutboundMessage::getIdempotencyKey, idempotencyKey)
                        .last("LIMIT 1"));
        if (existing != null) {
            return;
        }
        AgentOutboundMessage outbound = new AgentOutboundMessage();
        outbound.setSuperAgentId(event.superAgentId());
        outbound.setThreadId(event.threadId());
        outbound.setIdempotencyKey(idempotencyKey);
        AgentOutboundPayloadVO payload = new AgentOutboundPayloadVO();
        payload.setText(event.text());
        payload.setFormat(OutboundFormat.TEXT);
        outbound.setPayload(JsonUtils.toJson(payload));
        outbound.setStatus(AgentOutboundMessageStatus.PENDING);
        outbound.setAttempts(0);
        outbound.setCreatedBy(ownerUsername(agent));
        outbound.setActorType(ActorType.AGENT);
        outbound.setActorId(event.superAgentId());
        try {
            outboundMapper.insert(outbound);
            outboundWakePublisher.publish(outbound.getId());
        } catch (DuplicateKeyException ignored) {
            // Another listener/retry already produced the reply.
        }
    }

    private String ownerUsername(AgentSuperAgent agent) {
        if (agent.getOwnerUserId() == null) return null;
        try {
            UserVO owner = userSpi.getByUserId(agent.getOwnerUserId());
            return owner == null ? null : owner.getUsername();
        } catch (Exception e) {
            log.debug("Device task owner lookup failed: agent={}, error={}",
                    agent.getId(), e.getMessage());
            return null;
        }
    }
}
