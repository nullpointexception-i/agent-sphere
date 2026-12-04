package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.device.dtvo.vo.DeviceTaskPayloadVO;
import com.buukle.agent.device.spi.DeviceConnectionRef;
import com.buukle.agent.device.spi.DeviceRuntimePort;
import com.buukle.agent.device.spi.DeviceTaskBusinessTypes;
import com.buukle.agent.device.spi.DeviceTaskCommand;
import com.buukle.agent.device.spi.DeviceTaskPort;
import com.buukle.agent.superagent.domain.AgentEvent;
import com.buukle.agent.superagent.domain.AgentEventDelivery;
import com.buukle.agent.superagent.domain.AgentSuperAgent;
import com.buukle.agent.superagent.dtvo.enums.AgentEventDeliveryStatus;
import com.buukle.agent.superagent.dtvo.enums.AgentType;
import com.buukle.agent.superagent.repository.AgentEventDeliveryMapper;
import com.buukle.agent.superagent.repository.AgentEventMapper;
import com.buukle.agent.superagent.repository.AgentSuperAgentMapper;
import com.buukle.agent.superagent.spi.LocalAgentDispatchCommand;
import com.buukle.agent.superagent.spi.LocalAgentDispatchPort;
import com.buukle.agent.superagent.spi.LocalAgentDispatchResult;
import com.buukle.agent.superagent.spi.LocalProjectMentionCommand;
import com.buukle.agent.superagent.spi.LocalProjectMentionDispatchPort;
import com.buukle.agent.superagent.spi.LocalProjectMentionDispatchResult;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

/** Converts router deliveries / project mentions into generic device tasks. */
@Slf4j
@Service
@RequiredArgsConstructor
public class LocalAgentDispatcher implements LocalAgentDispatchPort,
        LocalProjectMentionDispatchPort {

    private static final long OFFLINE_RETRY_SECONDS = 15;

    private final AgentSuperAgentMapper superAgentMapper;
    private final AgentEventMapper eventMapper;
    private final AgentEventDeliveryMapper deliveryMapper;
    private final DeviceTaskPayloadBuilder payloadBuilder;
    private final DeviceRuntimePort deviceRuntimePort;
    private final DeviceTaskPort deviceTaskPort;

    @Value("${buukle.agent.super-agent.local.task-timeout-seconds:600}")
    private long taskTimeoutSeconds;
    @Value("${buukle.agent.super-agent.local.offline-ttl-seconds:300}")
    private long offlineTtlSeconds;

    @Override
    @Transactional
    public LocalAgentDispatchResult dispatch(LocalAgentDispatchCommand command) {
        if (command == null || command.agentId() == null || command.threadId() == null
                || command.deliveryIds() == null || command.deliveryIds().isEmpty()) {
            return new LocalAgentDispatchResult(false, null, "empty dispatch command");
        }

        AgentSuperAgent agent = superAgentMapper.selectById(command.agentId());
        if (agent == null || !AgentType.LOCAL.equals(agent.getAgentType())
                || agent.getDeviceConnectionId() == null) {
            failDeliveries(command.deliveryIds(), "local agent or runtime is not configured");
            return new LocalAgentDispatchResult(false, null, "local agent is not configured");
        }

        DeviceConnectionRef connection = deviceRuntimePort
                .findById(agent.getDeviceConnectionId()).orElse(null);
        if (connection == null || !deviceRuntimePort.isOnline(connection.connectionId())) {
            deferOrFail(command.deliveryIds());
            return new LocalAgentDispatchResult(false, null, "device connection is offline");
        }

        List<AgentEventDelivery> deliveries = deliveryMapper.selectBatchIds(command.deliveryIds())
                .stream()
                .filter(row -> AgentEventDeliveryStatus.PENDING.equals(row.getStatus()))
                .filter(row -> Objects.equals(agent.getId(), row.getSuperAgentId()))
                .toList();
        if (deliveries.isEmpty()) {
            return new LocalAgentDispatchResult(false, null, "no pending deliveries");
        }

        DeviceTaskPayloadVO payload = payloadBuilder.build(
                agent, command.threadId(), deliveries, taskTimeoutSeconds);
        DeviceTaskPayloadVO.Trigger trigger = payload.getTrigger();
        long lastSeq = trigger != null && trigger.getSeqTo() != null ? trigger.getSeqTo() : 0L;
        Long sessionId = deliveries.stream()
                .map(AgentEventDelivery::getTargetSessionId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);

        Long taskId = deviceTaskPort.enqueue(new DeviceTaskCommand(
                agent.getTenantId(),
                sessionId,
                command.threadId(),
                connection.deviceId(),
                connection.connectionId(),
                agent.getId(),
                null,
                null,
                payload.getAgentName(),
                JsonUtils.toJson(payload),
                lastSeq,
                taskTimeoutSeconds,
                agent.getCreatedBy(),
                command.deliveryIds()));
        if (taskId == null) {
            failDeliveries(command.deliveryIds(), "device task enqueue failed");
            return new LocalAgentDispatchResult(false, null, "device task enqueue failed");
        }

        for (AgentEventDelivery delivery : deliveries) {
            delivery.setStatus(AgentEventDeliveryStatus.RUNNING);
            delivery.setTargetTaskId(taskId);
            delivery.setDeliveredAt(LocalDateTime.now());
            delivery.setAttempts((delivery.getAttempts() == null ? 0 : delivery.getAttempts()) + 1);
            deliveryMapper.updateById(delivery);
        }

        log.info("Device task created: task={}, agent={}, connection={}, deliveries={}",
                taskId, agent.getId(), connection.connectionId(), deliveries.size());
        return new LocalAgentDispatchResult(true, taskId, "queued");
    }

    @Override
    @Transactional
    public LocalProjectMentionDispatchResult dispatch(LocalProjectMentionCommand command) {
        if (command == null || command.agentId() == null || command.mentionId() == null
                || command.question() == null || command.question().isBlank()) {
            return LocalProjectMentionDispatchResult.rejected("invalid project mention command");
        }
        AgentSuperAgent agent = superAgentMapper.selectById(command.agentId());
        if (agent == null || !AgentType.LOCAL.equals(agent.getAgentType())
                || agent.getDeviceConnectionId() == null) {
            return LocalProjectMentionDispatchResult.rejected(
                    "local avatar or runtime is not configured");
        }
        DeviceConnectionRef connection = deviceRuntimePort
                .findById(agent.getDeviceConnectionId()).orElse(null);
        if (connection == null || !deviceRuntimePort.isOnline(connection.connectionId())) {
            return LocalProjectMentionDispatchResult.retry("device connection is offline");
        }
        Long existing = deviceTaskPort
                .findActiveByBusiness(DeviceTaskBusinessTypes.PROJECT_MENTION, command.mentionId())
                .orElse(null);
        if (existing != null) {
            return LocalProjectMentionDispatchResult.accepted(existing);
        }

        DeviceTaskPayloadVO payload = payloadBuilder.buildProjectMention(
                agent, command.threadId(), command.threadTitle(), command.question(),
                command.actorName(), taskTimeoutSeconds);
        Long taskId = deviceTaskPort.enqueue(new DeviceTaskCommand(
                agent.getTenantId(),
                null,
                command.threadId(),
                connection.deviceId(),
                connection.connectionId(),
                agent.getId(),
                DeviceTaskBusinessTypes.PROJECT_MENTION,
                command.mentionId(),
                command.threadTitle(),
                JsonUtils.toJson(payload),
                0L,
                taskTimeoutSeconds,
                agent.getCreatedBy(),
                List.of()));
        if (taskId == null) {
            return LocalProjectMentionDispatchResult.retry("device task enqueue failed");
        }
        log.info("Device project mention task created: task={}, agent={}, mention={}",
                taskId, agent.getId(), command.mentionId());
        return LocalProjectMentionDispatchResult.accepted(taskId);
    }

    private void deferOrFail(List<Long> deliveryIds) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime retryAt = now.plusSeconds(OFFLINE_RETRY_SECONDS);
        for (Long deliveryId : deliveryIds) {
            AgentEventDelivery delivery = deliveryMapper.selectById(deliveryId);
            if (delivery == null || !AgentEventDeliveryStatus.PENDING.equals(delivery.getStatus())) {
                continue;
            }
            AgentEvent event = delivery.getEventId() == null
                    ? null : eventMapper.selectById(delivery.getEventId());
            boolean expired = event != null && event.getReceivedAt() != null
                    && event.getReceivedAt().isBefore(now.minusSeconds(offlineTtlSeconds));
            if (expired) {
                deliveryMapper.failPending(deliveryId, "device connection offline beyond ttl");
            } else {
                deliveryMapper.backoffPending(deliveryId, retryAt, "device connection offline");
            }
        }
    }

    private void failDeliveries(List<Long> deliveryIds, String reason) {
        for (Long deliveryId : deliveryIds) {
            deliveryMapper.failPending(deliveryId, truncate(reason));
        }
    }

    private static String truncate(String value) {
        if (value == null) return null;
        return value.length() <= 500 ? value : value.substring(0, 500);
    }
}
