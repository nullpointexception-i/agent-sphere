package com.buukle.agent.instance.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.instance.domain.AgentInstance;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface InstanceMapper extends BaseMapper<AgentInstance> {

    /** 1 when this instance is the tenant's current GROUP_ROUTER. */
    @org.apache.ibatis.annotations.Select("""
            SELECT COUNT(*) FROM sys_tenant
            WHERE current_instance_id = #{instanceId} AND delete_flag = 0
            """)
    int countAsCurrent(@org.apache.ibatis.annotations.Param("instanceId") Long instanceId);

    /** The effective current GROUP_ROUTER instance, inheriting from the enterprise when not overridden. */
    @org.apache.ibatis.annotations.Select("""
            SELECT i.* FROM agent_instance i
            WHERE i.delete_flag = 0
              AND i.id = COALESCE(
                  (SELECT t.current_instance_id FROM sys_tenant t
                   WHERE t.id = #{tenantId} AND t.delete_flag = 0),
                  (SELECT e.current_instance_id FROM sys_tenant t
                   JOIN sys_tenant e ON e.id = t.root_enterprise_id
                   WHERE t.id = #{tenantId} AND t.delete_flag = 0 AND e.delete_flag = 0)
              )
            LIMIT 1
            """)
    AgentInstance selectCurrentByTenant(@org.apache.ibatis.annotations.Param("tenantId") Long tenantId);
}
