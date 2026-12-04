package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.spi.DeviceConnectionRef;
import com.buukle.agent.device.spi.DeviceRuntimePort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Optional;

/** Device-context implementation of the superagent-facing runtime port. */
@Service
@RequiredArgsConstructor
public class DeviceRuntimePortImpl implements DeviceRuntimePort {

    private static final long ONLINE_TTL_SECONDS = 90;

    private final AgentDeviceConnectionMapper connectionMapper;
    private final DeviceConnectionStreamService streamService;

    @Override
    public Optional<DeviceConnectionRef> findOnlineForOwner(Long ownerUserId) {
        if (ownerUserId == null) return Optional.empty();
        LocalDateTime threshold = LocalDateTime.now().minusSeconds(ONLINE_TTL_SECONDS);
        AgentDeviceConnection connection = connectionMapper.selectOne(
                Wrappers.<AgentDeviceConnection>lambdaQuery()
                        .eq(AgentDeviceConnection::getOwnerUserId, ownerUserId)
                        .eq(AgentDeviceConnection::getStatus, DeviceConnectionStatus.ACTIVE)
                        .ge(AgentDeviceConnection::getLastSeenAt, threshold)
                        .orderByDesc(AgentDeviceConnection::getLastSeenAt)
                        .last("LIMIT 1"));
        return Optional.ofNullable(toRef(connection));
    }

    @Override
    public Optional<DeviceConnectionRef> findById(Long connectionId) {
        return Optional.ofNullable(toRef(connectionMapper.selectById(connectionId)));
    }

    @Override
    public boolean isOnline(Long connectionId) {
        AgentDeviceConnection connection = connectionMapper.selectById(connectionId);
        return connection != null
                && DeviceConnectionStatus.ACTIVE.equals(connection.getStatus())
                && connection.getLastSeenAt() != null
                && connection.getLastSeenAt().isAfter(
                        LocalDateTime.now().minusSeconds(ONLINE_TTL_SECONDS));
    }

    @Override
    public void wake(Long connectionId) {
        if (connectionId != null) {
            streamService.publishTaskReady(connectionId, null);
        }
    }

    private static DeviceConnectionRef toRef(AgentDeviceConnection connection) {
        if (connection == null) return null;
        return new DeviceConnectionRef(
                connection.getId(),
                connection.getDeviceId(),
                connection.getOwnerUserId(),
                connection.getConnectionKind(),
                connection.getStatus());
    }
}
