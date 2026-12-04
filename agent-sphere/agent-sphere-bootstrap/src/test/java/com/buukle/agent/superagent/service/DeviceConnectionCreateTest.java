package com.buukle.agent.superagent.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.vo.IssuedDeviceConnectionTokenVO;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.repository.AgentDeviceMapper;
import com.buukle.agent.device.repository.AgentDeviceTaskMapper;
import com.buukle.agent.device.service.impl.DeviceConnectionServiceImpl;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Reconnecting the same device must reuse its runtime instead of failing on the unique key. */
@ExtendWith(MockitoExtension.class)
class DeviceConnectionCreateTest {

    private static final Long USER_ID = 20L;
    private static final String DEVICE_KEY = "device-key-1";

    @Mock
    AgentDeviceConnectionMapper runtimeMapper;
    @Mock
    AgentDeviceMapper deviceMapper;
    @Mock
    AgentDeviceTaskMapper taskMapper;

    private DeviceConnectionServiceImpl service;

    @BeforeAll
    static void initMpTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""),
                AgentDeviceConnection.class);
    }

    @BeforeEach
    void setUp() {
        service = new DeviceConnectionServiceImpl(runtimeMapper, deviceMapper, taskMapper);
        AuthContext.setUserId(USER_ID);
        TenantContext.set(2L);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void existingDeviceIsReusedWithFreshToken() {
        AgentDeviceConnection existing = existing(5L, USER_ID);
        given(runtimeMapper.selectOne(any())).willReturn(existing);

        IssuedDeviceConnectionTokenVO issued = service.create(dto());

        assertEquals(5L, issued.getId());
        assertNotNull(issued.getToken());
        assertEquals(existing.getTokenPrefix(), issued.getTokenPrefix());
        verify(runtimeMapper).updateById(existing);
        verify(runtimeMapper, never()).insert(any(AgentDeviceConnection.class));
    }

    @Test
    void sameDeviceUnderAnotherOwnerCreatesItsOwnRuntime() {
        given(runtimeMapper.selectOne(any())).willReturn(null);
        given(runtimeMapper.insert(any(AgentDeviceConnection.class))).willAnswer(invocation -> {
            AgentDeviceConnection runtime = invocation.getArgument(0);
            runtime.setId(10L);
            return 1;
        });

        IssuedDeviceConnectionTokenVO issued = service.create(dto());

        assertEquals(10L, issued.getId());
        verify(runtimeMapper).insert(any(AgentDeviceConnection.class));
    }

    @Test
    void newDeviceCreatesRuntime() {
        given(runtimeMapper.selectOne(any())).willReturn(null);
        given(runtimeMapper.insert(any(AgentDeviceConnection.class))).willAnswer(invocation -> {
            AgentDeviceConnection runtime = invocation.getArgument(0);
            runtime.setId(9L);
            return 1;
        });

        IssuedDeviceConnectionTokenVO issued = service.create(dto());

        assertEquals(9L, issued.getId());
        assertNotNull(issued.getToken());
    }

    private static CreateDeviceConnectionDTO dto() {
        CreateDeviceConnectionDTO dto = new CreateDeviceConnectionDTO();
        dto.setName("code-agent");
        dto.setConnectionKind("CODEX");
        dto.setDeviceKey(DEVICE_KEY);
        return dto;
    }

    private static AgentDeviceConnection existing(Long id, Long ownerUserId) {
        AgentDeviceConnection runtime = new AgentDeviceConnection();
        runtime.setId(id);
        runtime.setOwnerUserId(ownerUserId);
        runtime.setName("code-agent");
        runtime.setConnectionKind("CODEX");
        runtime.setDeviceKey(DEVICE_KEY);
        runtime.setTokenHash("old-hash");
        runtime.setTokenPrefix("old-toke");
        runtime.setStatus("ACTIVE");
        return runtime;
    }
}
