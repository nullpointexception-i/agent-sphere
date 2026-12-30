package com.buukle.agent.instance.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.instance.domain.AgentSessionToolLoad;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;

@Mapper
public interface AgentSessionToolLoadMapper extends BaseMapper<AgentSessionToolLoad> {

    /** Atomic cross-replica upsert keyed by the composite primary key (session_id, tool_id). */
    @Insert("""
            INSERT INTO agent_session_tool_load
                (session_id, tenant_id, tool_id, tool_name, group_id, loaded_by_run_id,
                 loaded_at, expires_at, created_at, updated_at)
            VALUES
                (#{sessionId}, #{tenantId}, #{toolId}, #{toolName}, #{groupId}, #{loadedByRunId},
                 #{loadedAt}, #{expiresAt}, now(), now())
            ON CONFLICT (session_id, tool_id) DO UPDATE SET
                tenant_id = EXCLUDED.tenant_id,
                tool_name = EXCLUDED.tool_name,
                group_id = EXCLUDED.group_id,
                loaded_by_run_id = EXCLUDED.loaded_by_run_id,
                loaded_at = EXCLUDED.loaded_at,
                expires_at = EXCLUDED.expires_at,
                updated_at = now()
            """)
    int upsert(@Param("sessionId") Long sessionId,
               @Param("tenantId") Long tenantId,
               @Param("toolId") String toolId,
               @Param("toolName") String toolName,
               @Param("groupId") String groupId,
               @Param("loadedByRunId") Long loadedByRunId,
               @Param("loadedAt") LocalDateTime loadedAt,
               @Param("expiresAt") LocalDateTime expiresAt);
}
