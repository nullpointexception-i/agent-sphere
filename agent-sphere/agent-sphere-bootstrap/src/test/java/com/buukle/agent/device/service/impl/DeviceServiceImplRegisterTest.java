package com.buukle.agent.device.service.impl;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.device.domain.AgentDevice;
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionKind;
import com.buukle.agent.device.dtvo.vo.IssuedDeviceConnectionTokenVO;
import com.buukle.agent.device.dtvo.vo.RegisteredDeviceVO;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.service.DeviceConnectionService;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;

/** Device self-registration issues both tokens and rotates the device token. */
@ExtendWith(MockitoExtension.class)
class DeviceServiceImplRegisterTest {

    private static final Long USER_ID = 42L;
    private static final Long TENANT_ID = 2L;
    private static final Long DEVICE_ID = 12L;
    private static final Long CONNECTION_ID = 78L;
    private static final String DEVICE_KEY = "device-key";
    private static final String DEVICE_NAME = "MacBook";
    private static final String OLD_TOKEN_HASH = "old-hash";

    @Mock
    AgentDeviceMapper deviceMapper;
    @Mock
    AgentDeviceConnectionMapper connectionMapper;
    @Mock
    DeviceConnectionService connectionService;
    @Mock
    DeviceConnectionStreamService streamService;

    private DeviceServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new DeviceServiceImpl(
                deviceMapper, connectionMapper, connectionService, streamService);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void registerReturnsBothTokensAndRotatesDeviceToken() {
        IssuedDeviceConnectionTokenVO issued = new IssuedDeviceConnectionTokenVO();
        issued.setId(CONNECTION_ID);
        issued.setDeviceId(DEVICE_ID);
        issued.setName(DEVICE_NAME);
        issued.setConnectionKind(DeviceConnectionKind.OPENCODE);
        issued.setToken("connection-token");
        given(connectionService.create(any(CreateDeviceConnectionDTO.class))).willReturn(issued);

        AgentDevice device = new AgentDevice();
        device.setId(DEVICE_ID);
        device.setName(DEVICE_NAME);
        device.setTokenHash(OLD_TOKEN_HASH);
        given(deviceMapper.selectById(DEVICE_ID)).willReturn(device);

        RegisterDesktopDeviceDTO dto = new RegisterDesktopDeviceDTO();
        dto.setDeviceKey(DEVICE_KEY);
        dto.setName(DEVICE_NAME);
        dto.setOs("darwin");
        dto.setArch("arm64");
        dto.setAppVersion("1.0.336");

        RegisteredDeviceVO registered = service.register(dto);

        ArgumentCaptor<CreateDeviceConnectionDTO> captor =
                ArgumentCaptor.forClass(CreateDeviceConnectionDTO.class);
        verify(connectionService).create(captor.capture());
        CreateDeviceConnectionDTO create = captor.getValue();
        assertEquals(DEVICE_KEY, create.getDeviceKey());
        assertEquals(DEVICE_NAME, create.getName());
        assertEquals(DeviceConnectionKind.OPENCODE, create.getConnectionKind());
        assertEquals("darwin", create.getOs());
        assertEquals("arm64", create.getArch());
        assertEquals("1.0.336", create.getAppVersion());

        assertEquals(DEVICE_ID, registered.getDeviceId());
        assertEquals(CONNECTION_ID, registered.getConnectionId());
        assertEquals("connection-token", registered.getConnectionToken());
        assertEquals(DeviceConnectionKind.OPENCODE, registered.getConnectionKind());
        assertNotEquals(OLD_TOKEN_HASH, device.getTokenHash());
        assertEquals(device.getTokenHash(), TokenHasher.sha256(registered.getDeviceToken()));
        assertEquals(USER_ID, device.getOwnerUserId());
        assertEquals(TENANT_ID, device.getTenantId());
        verify(deviceMapper).updateById(device);
    }
}
