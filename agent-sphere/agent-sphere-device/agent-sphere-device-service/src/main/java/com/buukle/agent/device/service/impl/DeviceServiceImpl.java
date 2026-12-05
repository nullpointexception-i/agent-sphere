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
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.DeviceHeartbeatDTO;
import com.buukle.agent.device.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionKind;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.dtvo.enums.DeviceToolAuthorization;
import com.buukle.agent.device.dtvo.vo.DeviceVO;
import com.buukle.agent.device.dtvo.vo.IssuedDeviceConnectionTokenVO;
import com.buukle.agent.device.dtvo.vo.RegisteredDeviceVO;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.service.DeviceConnectionService;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.device.service.event.ToolAuthorizationChangedPayload;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DeviceServiceImpl implements DeviceService {

    private static final String DEFAULT_DEVICE_NAME = "AgentSphere Desktop";
    private static final String DEFAULT_KIND = DeviceConnectionKind.OPENCODE;

    private final AgentDeviceMapper deviceMapper;
    private final AgentDeviceConnectionMapper connectionMapper;
    private final DeviceConnectionService connectionService;
    private final DeviceConnectionStreamService streamService;

    @Override
    @Transactional
    public RegisteredDeviceVO register(RegisterDesktopDeviceDTO dto) {
        Long userId = currentUserId();
        CreateDeviceConnectionDTO create = new CreateDeviceConnectionDTO();
        create.setDeviceKey(dto.getDeviceKey());
        create.setName(dto.getName() == null || dto.getName().isBlank()
                ? DEFAULT_DEVICE_NAME : dto.getName());
        create.setConnectionKind(DEFAULT_KIND);
        create.setOs(dto.getOs());
        create.setArch(dto.getArch());
        create.setAppVersion(dto.getAppVersion());

        IssuedDeviceConnectionTokenVO connection = connectionService.create(create);
        AgentDevice device = deviceMapper.selectById(connection.getDeviceId());
        if (device == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "device not found");
        }
        String deviceToken = TokenHasher.generate();
        device.setTokenHash(TokenHasher.sha256(deviceToken));
        device.setTokenPrefix(TokenHasher.prefix(deviceToken));
        device.setOwnerUserId(userId);
        if (device.getTenantId() == null) {
            device.setTenantId(TenantContext.get());
        }
        deviceMapper.updateById(device);

        RegisteredDeviceVO vo = new RegisteredDeviceVO();
        vo.setDeviceId(device.getId());
        vo.setDeviceName(device.getName());
        vo.setDeviceToken(deviceToken);
        vo.setConnectionId(connection.getId());
        vo.setConnectionToken(connection.getToken());
        vo.setConnectionKind(connection.getConnectionKind());
        return vo;
    }

    @Override
    @Transactional
    public DeviceVO heartbeat(Long deviceId, DeviceHeartbeatDTO dto) {
        AgentDevice device = requireDevice(deviceId);
        LocalDateTime now = LocalDateTime.now();
        device.setLastSeenAt(now);
        if (dto.getName() != null && !dto.getName().isBlank()) {
            device.setName(dto.getName().trim());
        }
        if (dto.getOs() != null && !dto.getOs().isBlank()) {
            device.setOs(dto.getOs());
        }
        if (dto.getArch() != null && !dto.getArch().isBlank()) {
            device.setArch(dto.getArch());
        }
        deviceMapper.updateById(device);
        return toVO(device);
    }

    @Override
    public List<DeviceVO> list() {
        var query = Wrappers.<AgentDevice>lambdaQuery().orderByDesc(AgentDevice::getId);
        if (!AuthContext.isSuperAdmin()) {
            query.eq(AgentDevice::getOwnerUserId, currentUserId());
        }
        return deviceMapper.selectList(query).stream().map(this::toVO).toList();
    }

    @Override
    public DeviceVO get(Long deviceId) {
        return toVO(requireDevice(deviceId));
    }

    @Override
    @Transactional
    public DeviceVO updateToolAuthorization(Long deviceId, DeviceToolAuthorization authorization) {
        AgentDevice device = requireDevice(deviceId);
        device.setToolAuthorization(authorization.name());
        deviceMapper.updateById(device);
        List<AgentDeviceConnection> connections = connectionMapper.selectList(
                Wrappers.<AgentDeviceConnection>lambdaQuery()
                        .eq(AgentDeviceConnection::getDeviceId, deviceId)
                        .eq(AgentDeviceConnection::getStatus, DeviceConnectionStatus.ACTIVE));
        for (AgentDeviceConnection connection : connections) {
            streamService.publish(connection.getId(), new DeviceConnectionStreamEvent(
                    DeviceConnectionStreamEvent.TOOL_AUTHORIZATION_CHANGED, null, null,
                    new ToolAuthorizationChangedPayload(authorization)));
        }
        return toVO(device);
    }

    private AgentDevice requireDevice(Long deviceId) {
        AgentDevice device = deviceMapper.selectById(deviceId);
        if (device == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "device not found");
        }
        if (!AuthContext.isSuperAdmin()
                && !currentUserId().equals(device.getOwnerUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return device;
    }

    private DeviceVO toVO(AgentDevice device) {
        DeviceVO vo = new DeviceVO();
        vo.setId(device.getId());
        vo.setName(device.getName());
        vo.setOs(device.getOs());
        vo.setArch(device.getArch());
        vo.setStatus(device.getStatus());
        vo.setOnline(DevicePresence.online(device.getStatus(), device.getLastSeenAt(),
                LocalDateTime.now()));
        vo.setToolAuthorization(DeviceToolAuthorization.from(device.getToolAuthorization()));
        vo.setLastSeenAt(device.getLastSeenAt());
        vo.setCreatedAt(device.getCreatedAt());
        vo.setConnections(connectionService.listByDevice(device.getId()));
        return vo;
    }

    private static Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }
}
