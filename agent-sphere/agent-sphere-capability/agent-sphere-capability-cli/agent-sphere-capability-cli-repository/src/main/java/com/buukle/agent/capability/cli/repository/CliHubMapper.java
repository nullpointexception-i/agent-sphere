package com.buukle.agent.capability.cli.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CliHubMapper extends BaseMapper<CapabilityCliHub> {
}
