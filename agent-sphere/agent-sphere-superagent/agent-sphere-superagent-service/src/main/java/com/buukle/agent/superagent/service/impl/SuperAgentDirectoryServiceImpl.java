package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.superagent.domain.AgentSuperAgent;
import com.buukle.agent.superagent.dtvo.enums.SuperAgentStatus;
import com.buukle.agent.superagent.repository.AgentSuperAgentMapper;
import com.buukle.agent.superagent.spi.AvatarInfo;
import com.buukle.agent.superagent.spi.ChatAgentIdentity;
import com.buukle.agent.superagent.spi.SuperAgentDirectorySpi;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Objects;

import java.util.ArrayList;
import java.util.Collection;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class SuperAgentDirectoryServiceImpl implements SuperAgentDirectorySpi {

    private final AgentSuperAgentMapper superAgentMapper;

    @Override
    public ChatAgentIdentity resolveForChat(Long agentId, Long userId) {
        if (agentId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agentId is required");
        }
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        AgentSuperAgent agent = superAgentMapper.selectById(agentId);
        if (agent == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "super agent not found");
        }
        if (!AuthContext.isSuperAdmin() && !Objects.equals(userId, agent.getOwnerUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return new ChatAgentIdentity(agent.getId(), agent.getName(),
                agent.getOwnerUserId(), agent.getStatus());
    }

    @Override
    public ChatAgentIdentity resolveForGroupChat(Long agentId, Long userId) {
        if (agentId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agentId is required");
        }
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        AgentSuperAgent agent = superAgentMapper.selectById(agentId);
        if (agent == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "super agent not found");
        }
        if (!SuperAgentStatus.ACTIVE.equals(agent.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "digital avatar is paused; resume it before adding it to a group");
        }
        boolean owner = Objects.equals(userId, agent.getOwnerUserId());
        boolean isPublic = Boolean.TRUE.equals(agent.getPublicVisible());
        if (!AuthContext.isSuperAdmin() && !owner && !isPublic) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        return new ChatAgentIdentity(agent.getId(), agent.getName(),
                agent.getOwnerUserId(), agent.getStatus());
    }

    @Override
    public List<ChatAgentIdentity> listPublicByOwners(Collection<Long> ownerUserIds) {
        if (ownerUserIds == null || ownerUserIds.isEmpty()) {
            return List.of();
        }
        List<Long> owners = ownerUserIds.stream().filter(Objects::nonNull).distinct().toList();
        if (owners.isEmpty()) {
            return List.of();
        }
        List<AgentSuperAgent> agents = superAgentMapper.selectList(
                com.baomidou.mybatisplus.core.toolkit.Wrappers.<AgentSuperAgent>lambdaQuery()
                        .in(AgentSuperAgent::getOwnerUserId, owners)
                        .eq(AgentSuperAgent::getPublicVisible, true)
                        .eq(AgentSuperAgent::getStatus, SuperAgentStatus.ACTIVE)
                        .orderByAsc(AgentSuperAgent::getId));
        List<ChatAgentIdentity> result = new ArrayList<>(agents.size());
        for (AgentSuperAgent agent : agents) {
            result.add(new ChatAgentIdentity(agent.getId(), agent.getName(),
                    agent.getOwnerUserId(), agent.getStatus()));
        }
        return result;
    }

    @Override
    public List<ChatAgentIdentity> listActiveOwnedBy(Long ownerUserId) {
        if (ownerUserId == null) {
            return List.of();
        }
        List<AgentSuperAgent> agents = superAgentMapper.selectList(
                com.baomidou.mybatisplus.core.toolkit.Wrappers.<AgentSuperAgent>lambdaQuery()
                        .eq(AgentSuperAgent::getOwnerUserId, ownerUserId)
                        .eq(AgentSuperAgent::getStatus, SuperAgentStatus.ACTIVE)
                        .orderByAsc(AgentSuperAgent::getId));
        List<ChatAgentIdentity> result = new ArrayList<>(agents.size());
        for (AgentSuperAgent agent : agents) {
            result.add(new ChatAgentIdentity(agent.getId(), agent.getName(),
                    agent.getOwnerUserId(), agent.getStatus()));
        }
        return result;
    }

    @Override
    public AvatarInfo findAvatar(Long agentId) {
        if (agentId == null) {
            return null;
        }
        AgentSuperAgent agent = superAgentMapper.selectById(agentId);
        if (agent == null) {
            return null;
        }
        return new AvatarInfo(agent.getId(), agent.getName(), agent.getOwnerUserId(), agent.getStatus(),
                Boolean.TRUE.equals(agent.getPublicVisible()), agent.getRouterInstanceId(),
                agent.getWorkerInstanceId(), agent.getAgentType(), agent.getDeviceConnectionId());
    }

    @Override
    public KeyedList<Long, Long> ownerUserIds(Collection<Long> agentIds) {
        if (agentIds == null || agentIds.isEmpty()) {
            return KeyedList.empty();
        }
        List<Long> ids = agentIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) {
            return KeyedList.empty();
        }
        List<AgentSuperAgent> agents = superAgentMapper.selectList(
                com.baomidou.mybatisplus.core.toolkit.Wrappers.<AgentSuperAgent>lambdaQuery()
                        .select(AgentSuperAgent::getId, AgentSuperAgent::getOwnerUserId)
                        .in(AgentSuperAgent::getId, ids));
        List<KeyedValue<Long, Long>> owners = new java.util.ArrayList<>(agents.size());
        for (AgentSuperAgent agent : agents) {
            if (agent.getOwnerUserId() != null) {
                owners.add(new KeyedValue<>(agent.getId(), agent.getOwnerUserId()));
            }
        }
        return KeyedList.fromEntries(owners);
    }

    @Override
    public KeyedList<Long, ChatAgentIdentity> findByIds(Collection<Long> agentIds) {
        if (agentIds == null || agentIds.isEmpty()) {
            return KeyedList.empty();
        }
        List<Long> ids = agentIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) {
            return KeyedList.empty();
        }
        List<AgentSuperAgent> agents = superAgentMapper.selectBatchIds(ids);
        List<ChatAgentIdentity> identities = new java.util.ArrayList<>(agents.size());
        for (AgentSuperAgent agent : agents) {
            identities.add(new ChatAgentIdentity(agent.getId(), agent.getName(),
                    agent.getOwnerUserId(), agent.getStatus()));
        }
        return KeyedList.of(identities, ChatAgentIdentity::agentId);
    }
}
