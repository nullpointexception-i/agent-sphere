package com.buukle.agent.device.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.device.domain.AgentDevice;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AgentDeviceMapper extends BaseMapper<AgentDevice> {
}
