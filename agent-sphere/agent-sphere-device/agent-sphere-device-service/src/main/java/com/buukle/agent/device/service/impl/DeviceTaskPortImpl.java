package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.channel.spi.AgentStreamEvent;
import com.buukle.agent.channel.spi.AgentStreamPhase;
import com.buukle.agent.channel.spi.AgentStreamPort;
import com.buukle.agent.channel.spi.AgentStreamStatus;
import com.buukle.agent.device.domain.AgentDeviceTask;
import com.buukle.agent.device.domain.AgentDeviceTaskDelivery;
import com.buukle.agent.device.dtvo.enums.DeviceTaskStatus;
import com.buukle.agent.device.dtvo.vo.DeviceTaskPayloadVO;
import com.buukle.agent.device.repository.AgentDeviceTaskDeliveryMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.spi.DeviceTaskCommand;
import com.buukle.agent.device.spi.DeviceTaskPort;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** Device-context implementation of the generic task queue port. */
@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceTaskPortImpl implements DeviceTaskPort {

    private static final List<String> ACTIVE_STATUSES = List.of(
            DeviceTaskStatus.PENDING,
            DeviceTaskStatus.CLAIMED,
            DeviceTaskStatus.RUNNING);
    private static final String ERROR_CANCELLED = "CANCELLED";
    private static final String CANCELLED_BY_USER = "cancelled by user";

    private final AgentDeviceTaskMapper taskMapper;
    private final AgentDeviceTaskDeliveryMapper deliveryMapper;
    private final DeviceConnectionStreamService streamService;
    private final ObjectProvider<AgentStreamPort> streamPortProvider;

    @Override
    @Transactional
    public Long enqueue(DeviceTaskCommand command) {
        if (command == null || command.connectionId() == null) {
            return null;
        }
        String payload = withTaskId(command.payloadJson());
        AgentDeviceTask task = new AgentDeviceTask();
        task.setTenantId(command.tenantId());
        task.setDeviceId(command.deviceId());
        task.setConnectionId(command.connectionId());
        task.setSessionId(command.sessionId());
        task.setSuperAgentId(command.superAgentId());
        task.setThreadId(command.threadId());
        task.setBusinessType(command.businessType());
        task.setBusinessId(command.businessId());
        task.setStatus(DeviceTaskStatus.PENDING);
        task.setInputPayload(payload);
        task.setSessionRef(sessionRefOf(command.payloadJson()));
        task.setLastSeq(command.lastSeq() == null ? 0L : command.lastSeq());
        task.setAttempts(0);
        task.setDeadlineAt(LocalDateTime.now()
                .plusSeconds(Math.max(30, command.timeoutSeconds())));
        taskMapper.insert(task);

        task.setInputPayload(withTaskId(command.payloadJson(), task.getId()));
        taskMapper.updateById(task);

        if (command.deliveryIds() != null) {
            for (Long deliveryId : command.deliveryIds()) {
                AgentDeviceTaskDelivery link = new AgentDeviceTaskDelivery();
                link.setTaskId(task.getId());
                link.setDeliveryId(deliveryId);
                link.setCreatedAt(LocalDateTime.now());
                deliveryMapper.insert(link);
            }
        }
        publishAfterCommit(command.connectionId(), task.getId());
        return task.getId();
    }

    @Override
    public Optional<Long> findActiveByBusiness(String businessType, Long businessId) {
        if (businessType == null || businessId == null) {
            return Optional.empty();
        }
        AgentDeviceTask task = taskMapper.selectOne(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getBusinessType, businessType)
                        .eq(AgentDeviceTask::getBusinessId, businessId)
                        .in(AgentDeviceTask::getStatus,
                                DeviceTaskStatus.PENDING, DeviceTaskStatus.RUNNING)
                        .last("LIMIT 1"));
        return task == null ? Optional.empty() : Optional.of(task.getId());
    }

    @Override
    public Optional<Long> findActiveByThread(Long threadId) {
        if (threadId == null) {
            return Optional.empty();
        }
        AgentDeviceTask task = taskMapper.selectOne(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getThreadId, threadId)
                        .in(AgentDeviceTask::getStatus, ACTIVE_STATUSES)
                        .orderByDesc(AgentDeviceTask::getId)
                        .last("LIMIT 1"));
        return task == null ? Optional.empty() : Optional.of(task.getId());
    }

    @Override
    @Transactional
    public void cancelActiveByThread(Long threadId) {
        if (threadId == null) {
            return;
        }
        List<AgentDeviceTask> tasks = taskMapper.selectList(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getThreadId, threadId)
                        .in(AgentDeviceTask::getStatus, ACTIVE_STATUSES));
        for (AgentDeviceTask task : tasks) {
            task.setStatus(DeviceTaskStatus.CANCELLED);
            task.setErrorCode(ERROR_CANCELLED);
            task.setErrorMessage(CANCELLED_BY_USER);
            task.setFinishedAt(LocalDateTime.now());
            task.setLeaseToken(null);
            task.setLeaseUntil(null);
            taskMapper.updateById(task);
            deliveryMapper.markFailed(task.getId(), CANCELLED_BY_USER);
            publishCancelled(task);
        }
    }

    private void publishCancelled(AgentDeviceTask task) {
        AgentStreamPort port = streamPortProvider.getIfAvailable();
        if (port == null) {
            return;
        }
        try {
            port.publish(new AgentStreamEvent(
                    task.getThreadId(),
                    null,
                    task.getId(),
                    task.getSuperAgentId(),
                    AgentStreamPhase.STATUS,
                    "",
                    AgentStreamStatus.CANCELLED,
                    null,
                    null,
                    CANCELLED_BY_USER,
                    task.getLastSeq(),
                    System.currentTimeMillis()));
        } catch (Exception e) {
            log.debug("Device task stream cancellation publish failed: task={}, error={}",
                    task.getId(), e.getMessage());
        }
    }

    @Override
    @Transactional
    public void cancelBySession(Long sessionId) {
        if (sessionId == null) return;
        List<AgentDeviceTask> tasks = taskMapper.selectList(
                Wrappers.<AgentDeviceTask>lambdaQuery()
                        .eq(AgentDeviceTask::getSessionId, sessionId)
                        .in(AgentDeviceTask::getStatus,
                                DeviceTaskStatus.PENDING, DeviceTaskStatus.RUNNING));
        for (AgentDeviceTask task : tasks) {
            task.setStatus(DeviceTaskStatus.CANCELLED);
            task.setErrorCode("CANCELLED");
            task.setErrorMessage("session deleted");
            task.setFinishedAt(LocalDateTime.now());
            taskMapper.updateById(task);
            deliveryMapper.markFailed(task.getId(), "session deleted");
        }
    }

    private void publishAfterCommit(Long connectionId, Long taskId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(
                    new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            streamService.publishTaskReady(connectionId, taskId);
                        }
                    });
        } else {
            streamService.publishTaskReady(connectionId, taskId);
        }
    }

    private static String withTaskId(String payloadJson) {
        return withTaskId(payloadJson, null);
    }

    private static String sessionRefOf(String payloadJson) {
        if (payloadJson == null || payloadJson.isBlank()) {
            return null;
        }
        try {
            DeviceTaskPayloadVO payload = JsonUtils.parse(payloadJson, DeviceTaskPayloadVO.class);
            return payload == null ? null : payload.getSessionRef();
        } catch (Exception e) {
            log.debug("Device task sessionRef parse failed: {}", e.getMessage());
            return null;
        }
    }

    private static String withTaskId(String payloadJson, Long taskId) {
        if (payloadJson == null || payloadJson.isBlank()) return payloadJson;
        try {
            DeviceTaskPayloadVO payload = JsonUtils.parse(payloadJson, DeviceTaskPayloadVO.class);
            if (payload == null) return payloadJson;
            if (taskId != null) payload.setTaskId(taskId);
            return JsonUtils.toJson(payload);
        } catch (Exception e) {
            log.debug("Device task payload rewrap failed: {}", e.getMessage());
            return payloadJson;
        }
    }

}
