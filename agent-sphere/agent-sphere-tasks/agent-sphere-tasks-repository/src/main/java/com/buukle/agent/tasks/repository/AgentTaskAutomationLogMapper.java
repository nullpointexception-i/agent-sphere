package com.buukle.agent.tasks.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.tasks.domain.AgentTaskAutomationLog;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AgentTaskAutomationLogMapper extends BaseMapper<AgentTaskAutomationLog> {

    /** Inserts a trigger log; the unique key (automation_id, scheduled_fire_at) deduplicates replays. */
    @Insert("""
            INSERT INTO agent_task_automation_log
                (tenant_id, automation_id, session_id, scheduled_fire_at, actual_fire_at,
                 status, run_id, error_message, duration_ms, input_json, created_at)
            VALUES
                (#{log.tenantId}, #{log.automationId}, #{log.sessionId}, #{log.scheduledFireAt},
                 #{log.actualFireAt}, #{log.status}, #{log.runId}, #{log.errorMessage},
                 #{log.durationMs}, #{log.inputJson}, #{log.createdAt})
            ON CONFLICT (automation_id, scheduled_fire_at) DO NOTHING
            """)
    int insertIgnore(@Param("log") AgentTaskAutomationLog log);
}
