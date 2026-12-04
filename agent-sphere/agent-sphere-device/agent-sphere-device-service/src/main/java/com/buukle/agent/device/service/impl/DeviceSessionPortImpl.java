package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.device.domain.AgentDeviceSession;
import com.buukle.agent.device.repository.AgentDeviceSessionMapper;
import com.buukle.agent.device.spi.DeviceSessionPort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Device-context implementation of the desktop session-ref lookup. */
@Service
@RequiredArgsConstructor
public class DeviceSessionPortImpl implements DeviceSessionPort {

    private final AgentDeviceSessionMapper sessionMapper;

    @Override
    public String findSessionRef(Long superAgentId, Long threadId) {
        if (superAgentId == null || threadId == null) {
            return null;
        }
        AgentDeviceSession session = sessionMapper.selectOne(
                Wrappers.<AgentDeviceSession>lambdaQuery()
                        .eq(AgentDeviceSession::getSuperAgentId, superAgentId)
                        .eq(AgentDeviceSession::getThreadId, threadId)
                        .last("LIMIT 1"));
        return session == null ? null : session.getSessionRef();
    }
}
