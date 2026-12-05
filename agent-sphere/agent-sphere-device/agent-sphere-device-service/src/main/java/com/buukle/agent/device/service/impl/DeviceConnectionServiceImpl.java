package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.device.domain.AgentDevice;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.DevicePresence;
import com.buukle.agent.device.dtvo.enums.DeviceDriverState;
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.DeviceConnectionHeartbeatDTO;
import com.buukle.agent.device.dtvo.dto.UpdateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionKind;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.dtvo.vo.IssuedDeviceConnectionTokenVO;
import com.buukle.agent.device.dtvo.vo.DeviceConnectionVO;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskMapper;
import com.buukle.agent.device.service.DeviceConnectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DeviceConnectionServiceImpl implements DeviceConnectionService {

    private final AgentDeviceConnectionMapper connectionMapper;
    private final AgentDeviceMapper deviceMapper;
    private final AgentDeviceTaskMapper taskMapper;

    @Value("${buukle.agent.super-agent.local.task-timeout-seconds:600}")
    private long taskTimeoutSeconds;

    @Override
    @Transactional
    public IssuedDeviceConnectionTokenVO create(CreateDeviceConnectionDTO dto) {
        Long userId = currentUserId();
        String connectionKind = normalizeKind(dto.getConnectionKind());
        String deviceKey = dto.getDeviceKey() == null || dto.getDeviceKey().isBlank()
                ? UUID.randomUUID().toString() : dto.getDeviceKey().trim();

        AgentDevice device = findOrCreateDevice(dto, userId, deviceKey);
        AgentDeviceConnection existing = findExistingDevice(deviceKey, userId, connectionKind);
        if (existing != null) {
            // Reconnecting a device must not fail just because its connection record
            // already exists: reuse it and issue a fresh token. The desktop then
            // rebinds the avatar to the same connection instead of creating a duplicate.
            return reuse(existing, dto, connectionKind);
        }

        String token = TokenHasher.generate();
        AgentDeviceConnection connection = new AgentDeviceConnection();
        connection.setDeviceId(device.getId());
        connection.setOwnerUserId(userId);
        connection.setName(dto.getName().trim());
        connection.setConnectionKind(connectionKind);
        connection.setDeviceKey(deviceKey);
        connection.setTokenHash(TokenHasher.sha256(token));
        connection.setTokenPrefix(TokenHasher.prefix(token));
        connection.setOs(dto.getOs());
        connection.setArch(dto.getArch());
        connection.setAppVersion(dto.getAppVersion());
        connection.setRuntimeVersion(dto.getRuntimeVersion());
        connection.setStatus(DeviceConnectionStatus.ACTIVE);
        connection.setTenantId(TenantContext.get());

        try {
            connectionMapper.insert(connection);
        } catch (DuplicateKeyException e) {
            // Concurrent create for the same device won the race; let the caller retry.
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "this device is already registered");
        }

        return issued(connection, token);
    }

    private AgentDevice findOrCreateDevice(CreateDeviceConnectionDTO dto, Long userId,
                                           String deviceKey) {
        AgentDevice device = deviceMapper.selectOne(Wrappers.<AgentDevice>lambdaQuery()
                .eq(AgentDevice::getDeviceKey, deviceKey)
                .eq(AgentDevice::getOwnerUserId, userId)
                .last("LIMIT 1"));
        if (device != null) {
            device.setName(dto.getName().trim());
            device.setOs(dto.getOs());
            device.setArch(dto.getArch());
            device.setStatus(DeviceConnectionStatus.ACTIVE);
            device.setLastSeenAt(LocalDateTime.now());
            if (device.getTenantId() == null) {
                device.setTenantId(TenantContext.get());
            }
            deviceMapper.updateById(device);
            return device;
        }
        device = new AgentDevice();
        device.setOwnerUserId(userId);
        device.setDeviceKey(deviceKey);
        device.setName(dto.getName().trim());
        device.setOs(dto.getOs());
        device.setArch(dto.getArch());
        device.setStatus(DeviceConnectionStatus.ACTIVE);
        device.setLastSeenAt(LocalDateTime.now());
        device.setTenantId(TenantContext.get());
        try {
            deviceMapper.insert(device);
        } catch (DuplicateKeyException e) {
            device = deviceMapper.selectOne(Wrappers.<AgentDevice>lambdaQuery()
                    .eq(AgentDevice::getDeviceKey, deviceKey)
                    .eq(AgentDevice::getOwnerUserId, userId)
                    .last("LIMIT 1"));
        }
        return device;
    }

    private AgentDeviceConnection findExistingDevice(String deviceKey, Long ownerUserId,
                                                     String connectionKind) {
        return connectionMapper.selectOne(Wrappers.<AgentDeviceConnection>lambdaQuery()
                .eq(AgentDeviceConnection::getDeviceKey, deviceKey)
                .eq(AgentDeviceConnection::getOwnerUserId, ownerUserId)
                .eq(AgentDeviceConnection::getConnectionKind, connectionKind)
                .last("LIMIT 1"));
    }

    private IssuedDeviceConnectionTokenVO reuse(AgentDeviceConnection existing,
                                            CreateDeviceConnectionDTO dto,
                                            String connectionKind) {
        String token = TokenHasher.generate();
        existing.setName(dto.getName().trim());
        existing.setConnectionKind(connectionKind);
        existing.setTokenHash(TokenHasher.sha256(token));
        existing.setTokenPrefix(TokenHasher.prefix(token));
        existing.setOs(dto.getOs());
        existing.setArch(dto.getArch());
        existing.setAppVersion(dto.getAppVersion());
        existing.setRuntimeVersion(dto.getRuntimeVersion());
        existing.setStatus(DeviceConnectionStatus.ACTIVE);
        if (existing.getTenantId() == null) {
            existing.setTenantId(TenantContext.get());
        }
        connectionMapper.updateById(existing);
        return issued(existing, token);
    }

    private IssuedDeviceConnectionTokenVO issued(AgentDeviceConnection connection, String token) {
        IssuedDeviceConnectionTokenVO vo = new IssuedDeviceConnectionTokenVO();
        vo.setId(connection.getId());
        vo.setDeviceId(connection.getDeviceId());
        vo.setName(connection.getName());
        vo.setConnectionKind(connection.getConnectionKind());
        vo.setToken(token);
        vo.setTokenPrefix(connection.getTokenPrefix());
        return vo;
    }

    @Override
    public List<DeviceConnectionVO> list() {
        Long userId = currentUserId();
        var query = Wrappers.<AgentDeviceConnection>lambdaQuery()
                .orderByDesc(AgentDeviceConnection::getId);
        if (!AuthContext.isSuperAdmin()) {
            query.eq(AgentDeviceConnection::getOwnerUserId, userId);
        }
        return connectionMapper.selectList(query).stream().map(this::toVO).toList();
    }

    @Override
    public List<DeviceConnectionVO> listByDevice(Long deviceId) {
        return connectionMapper.selectList(Wrappers.<AgentDeviceConnection>lambdaQuery()
                        .eq(AgentDeviceConnection::getDeviceId, deviceId)
                        .orderByAsc(AgentDeviceConnection::getConnectionKind))
                .stream().map(this::toVO).toList();
    }

    @Override
    @Transactional
    public DeviceConnectionVO update(Long id, UpdateDeviceConnectionDTO dto) {
        AgentDeviceConnection connection = requireOwned(id);
        if (dto.getName() != null && !dto.getName().isBlank()) {
            connection.setName(dto.getName().trim());
        }
        if (dto.getStatus() != null && !dto.getStatus().isBlank()) {
            String status = dto.getStatus().trim().toUpperCase(Locale.ROOT);
            if (!DeviceConnectionStatus.ACTIVE.equals(status)
                    && !DeviceConnectionStatus.DISABLED.equals(status)) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "status must be ACTIVE or DISABLED");
            }
            connection.setStatus(status);
        }
        connectionMapper.updateById(connection);
        return toVO(connection);
    }

    @Override
    @Transactional
    public IssuedDeviceConnectionTokenVO rotateToken(Long id) {
        AgentDeviceConnection connection = requireOwned(id);
        String token = TokenHasher.generate();
        connection.setTokenHash(TokenHasher.sha256(token));
        connection.setTokenPrefix(TokenHasher.prefix(token));
        connectionMapper.updateById(connection);

        IssuedDeviceConnectionTokenVO vo = new IssuedDeviceConnectionTokenVO();
        vo.setId(connection.getId());
        vo.setDeviceId(connection.getDeviceId());
        vo.setName(connection.getName());
        vo.setConnectionKind(connection.getConnectionKind());
        vo.setToken(token);
        vo.setTokenPrefix(connection.getTokenPrefix());
        return vo;
    }

    @Override
    @Transactional
    public void delete(Long id) {
        requireOwned(id);
        connectionMapper.deleteById(id);
    }

    @Override
    public DeviceConnectionVO me(Long connectionId) {
        AgentDeviceConnection connection = connectionMapper.selectById(connectionId);
        if (connection == null || !DeviceConnectionStatus.ACTIVE.equals(connection.getStatus())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return toVO(connection);
    }

    @Override
    @Transactional
    public DeviceConnectionVO heartbeat(Long connectionId, DeviceConnectionHeartbeatDTO dto) {
        AgentDeviceConnection connection = connectionMapper.selectById(connectionId);
        if (connection == null || !DeviceConnectionStatus.ACTIVE.equals(connection.getStatus())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        connection.setLastSeenAt(LocalDateTime.now());
        connection.setAppVersion(dto.getAppVersion());
        connection.setOs(dto.getOs());
        connection.setArch(dto.getArch());
        if (dto.getName() != null && !dto.getName().isBlank()) {
            connection.setName(dto.getName().trim());
        }
        if (dto.getDriverState() != null && !dto.getDriverState().isBlank()) {
            connection.setDriverState(DeviceDriverState.from(dto.getDriverState()).name());
        }
        if (dto.getDriverVersion() != null) {
            connection.setDriverVersion(dto.getDriverVersion());
        }
        if (dto.getDriverMessage() != null) {
            connection.setDriverMessage(dto.getDriverMessage());
        }
        connectionMapper.updateById(connection);

        if (dto.getRunningTaskIds() != null && !dto.getRunningTaskIds().isEmpty()) {
            LocalDateTime leaseUntil = LocalDateTime.now().plusSeconds(Math.max(30, taskTimeoutSeconds));
            for (Long taskId : dto.getRunningTaskIds()) {
                if (taskId != null) {
                    taskMapper.renewLease(taskId, connectionId, leaseUntil);
                }
            }
        }
        return toVO(connection);
    }

    private AgentDeviceConnection requireOwned(Long id) {
        AgentDeviceConnection connection = connectionMapper.selectById(id);
        if (connection == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "device connection not found");
        }
        if (!AuthContext.isSuperAdmin()
                && !currentUserId().equals(connection.getOwnerUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return connection;
    }

    private DeviceConnectionVO toVO(AgentDeviceConnection connection) {
        DeviceConnectionVO vo = new DeviceConnectionVO();
        vo.setId(connection.getId());
        vo.setDeviceId(connection.getDeviceId());
        AgentDevice device = deviceMapper.selectById(connection.getDeviceId());
        vo.setDeviceName(device == null ? null : device.getName());
        vo.setName(connection.getName());
        vo.setConnectionKind(connection.getConnectionKind());
        vo.setStatus(connection.getStatus());
        vo.setOnline(DevicePresence.online(connection.getStatus(), connection.getLastSeenAt(),
                LocalDateTime.now()));
        vo.setAppVersion(connection.getAppVersion());
        vo.setRuntimeVersion(connection.getRuntimeVersion());
        vo.setDriverState(connection.getDriverState());
        vo.setDriverVersion(connection.getDriverVersion());
        vo.setDriverMessage(connection.getDriverMessage());
        vo.setOs(connection.getOs());
        vo.setArch(connection.getArch());
        vo.setTokenPrefix(connection.getTokenPrefix());
        vo.setLastSeenAt(connection.getLastSeenAt());
        vo.setCreatedAt(connection.getCreatedAt());
        return vo;
    }

    private static String normalizeKind(String value) {
        String kind = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        if (!DeviceConnectionKind.OPENCODE.equals(kind) && !DeviceConnectionKind.CODEX.equals(kind)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "connectionKind must be OPENCODE or CODEX");
        }
        return kind;
    }

    private static Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }
}
