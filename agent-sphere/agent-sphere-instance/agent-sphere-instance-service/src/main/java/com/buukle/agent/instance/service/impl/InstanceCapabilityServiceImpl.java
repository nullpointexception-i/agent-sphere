package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.instance.domain.AgentInstanceCapability;
import com.buukle.agent.instance.dtvo.dto.BatchCreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.repository.InstanceCapabilityMapper;
import com.buukle.agent.instance.service.InstanceCapabilityService;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Primary
@Service
public class InstanceCapabilityServiceImpl extends ServiceImpl<InstanceCapabilityMapper, AgentInstanceCapability> implements InstanceCapabilityService {
    private final RedissonClient redissonClient;
    private final Duration lockWaitTime;
    private final Duration lockLeaseTime;

    public InstanceCapabilityServiceImpl(RedissonClient redissonClient, AgentRuntimeProperties properties) {
        this.redissonClient = redissonClient;
        this.lockWaitTime = properties.getLock().getCapability().getWaitTime();
        this.lockLeaseTime = properties.getLock().getCapability().getLeaseTime();
    }

    @Override
    public List<CapabilityVO> getCapabilitiesByInstance(Long instanceId) {
        List<AgentInstanceCapability> list = lambdaQuery().eq(AgentInstanceCapability::getInstanceId, instanceId).list();
        List<CapabilityVO> result = new ArrayList<>();
        for (AgentInstanceCapability cap : list) {
            CapabilityVO vo = new CapabilityVO();
            vo.setId(cap.getId());
            vo.setCapabilityType(cap.getCapabilityType());
            vo.setCapabilityId(cap.getCapabilityId());
            vo.setCapabilityKey(cap.getCapabilityKey());
            vo.setStatus(cap.getStatus());
            result.add(vo);
        }
        return result;
    }

    @Override
    public CapabilityVO createCapability(CreateInstanceCapabilityDTO dto) {
        AgentInstanceCapability cap = new AgentInstanceCapability();
        cap.setInstanceId(dto.getInstanceId());
        cap.setCapabilityType(dto.getCapabilityType());
        cap.setCapabilityId(normalizeCapabilityId(dto.getCapabilityType(), dto.getCapabilityId()));
        cap.setCapabilityKey(normalizeCapabilityKey(dto.getCapabilityType(), dto.getCapabilityKey()));
        cap.setStatus(dto.getStatus() != null ? dto.getStatus() : InstanceCapabilityEnum.STATUS_ENABLED);
        save(cap);
        CapabilityVO vo = new CapabilityVO();
        vo.setId(cap.getId());
        vo.setCapabilityType(cap.getCapabilityType());
        vo.setCapabilityId(cap.getCapabilityId());
        vo.setCapabilityKey(cap.getCapabilityKey());
        vo.setStatus(cap.getStatus());
        return vo;
    }

    private static Long normalizeCapabilityId(String type, Long id) {
        if (InstanceCapabilityEnum.CAPABILITY_TYPE_LOCAL_TOOL.equals(type)) {
            return id == null ? 0L : id;
        }
        if (id == null) {
            throw new com.buukle.agent.common.exception.BizException(
                    com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID,
                    "capabilityId is required");
        }
        return id;
    }

    private static String normalizeCapabilityKey(String type, String key) {
        if (InstanceCapabilityEnum.CAPABILITY_TYPE_LOCAL_TOOL.equals(type)) {
            if (key == null || key.isBlank()) {
                throw new com.buukle.agent.common.exception.BizException(
                        com.buukle.agent.common.error.CommonErrorCode.PARAM_INVALID,
                        "capabilityKey is required for local tools");
            }
            return key.trim();
        }
        return key == null ? "" : key.trim();
    }

    @Override
    public void deleteCapability(Long id) {
        removeById(id);
    }

    @Override
    public List<CapabilityVO> batchCreateCapabilities(BatchCreateInstanceCapabilityDTO dto) {
        List<BatchCreateInstanceCapabilityDTO.CapabilityItem> items = dto.getCapabilities();
        if (items.isEmpty()) return List.of();
        Long instanceId = items.get(0).getInstanceId();
        String lockKey = "lock:instance:capabilities:" + instanceId;
        RLock lock = redissonClient.getLock(lockKey);
        try {
            if (!lock.tryLock(lockWaitTime.getSeconds(), lockLeaseTime.getSeconds(), TimeUnit.SECONDS)) {
                throw new RuntimeException("Failed to acquire lock for instance capability update");
            }
            try {
                List<CapabilityVO> result = new ArrayList<>();
                for (BatchCreateInstanceCapabilityDTO.CapabilityItem item : items) {
                    Long capabilityId = normalizeCapabilityId(item.getCapabilityType(), item.getCapabilityId());
                    String capabilityKey = normalizeCapabilityKey(item.getCapabilityType(), item.getCapabilityKey());
                    baseMapper.hardDeleteByUniqueKey(item.getInstanceId(), item.getCapabilityType(),
                            capabilityId, capabilityKey);
                    AgentInstanceCapability cap = new AgentInstanceCapability();
                    cap.setInstanceId(item.getInstanceId());
                    cap.setCapabilityType(item.getCapabilityType());
                    cap.setCapabilityId(capabilityId);
                    cap.setCapabilityKey(capabilityKey);
                    cap.setStatus(item.getStatus() != null ? item.getStatus() : InstanceCapabilityEnum.STATUS_ENABLED);
                    save(cap);
                    CapabilityVO vo = new CapabilityVO();
                    vo.setId(cap.getId());
                    vo.setCapabilityType(cap.getCapabilityType());
                    vo.setCapabilityId(cap.getCapabilityId());
                    vo.setCapabilityKey(cap.getCapabilityKey());
                    vo.setStatus(cap.getStatus());
                    result.add(vo);
                }
                return result;
            } finally {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Lock acquisition interrupted", e);
        }
    }
}
