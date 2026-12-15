package com.buukle.agent.tasks.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.tasks.domain.AgentTaskAutomation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AgentTaskAutomationMapper extends BaseMapper<AgentTaskAutomation> {

    /** Serializes the XXL-JOB style pre-read across backend replicas (released when the transaction ends). */
    @Select("SELECT pg_try_advisory_xact_lock(hashtext('agent_task_automation_schedule'))")
    Boolean tryAcquireScheduleLock();
}
