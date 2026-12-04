package com.buukle.agent.device.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AgentDeviceConnectionMapper extends BaseMapper<AgentDeviceConnection> {

    @Select("""
            SELECT * FROM agent_device_connection
            WHERE token_hash = #{tokenHash}
              AND status = 'ACTIVE'
              AND delete_flag = FALSE
            LIMIT 1
            """)
    AgentDeviceConnection selectByTokenHash(@Param("tokenHash") String tokenHash);
}
