package com.buukle.agent.device.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.device.domain.AgentDeviceBrowserHistory;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AgentDeviceBrowserHistoryMapper extends BaseMapper<AgentDeviceBrowserHistory> {
}
