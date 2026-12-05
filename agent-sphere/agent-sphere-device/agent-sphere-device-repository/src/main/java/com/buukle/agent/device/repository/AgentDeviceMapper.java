package com.buukle.agent.device.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.device.domain.AgentDevice;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;

@Mapper
public interface AgentDeviceMapper extends BaseMapper<AgentDevice> {

    @Select("""
            SELECT * FROM agent_device
            WHERE token_hash = #{tokenHash}
              AND status = 'ACTIVE'
              AND delete_flag = FALSE
            LIMIT 1
            """)
    AgentDevice selectByTokenHash(@Param("tokenHash") String tokenHash);

    @Update("""
            UPDATE agent_device
            SET last_seen_at = #{now}, updated_at = #{now}
            WHERE id = #{id}
              AND delete_flag = FALSE
              AND (last_seen_at IS NULL OR last_seen_at < #{threshold})
            """)
    int touch(@Param("id") Long id, @Param("now") LocalDateTime now,
              @Param("threshold") LocalDateTime threshold);
}
