package com.buukle.agent.model.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.model.domain.AgentModelRoute;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface RouteMapper extends BaseMapper<AgentModelRoute> {

    @Select("""
            SELECT * FROM agent_model_route
            WHERE is_default = TRUE AND delete_flag = 0
              AND owner_scope = 'USER'
              AND tenant_id = #{tenantId}
              AND created_by = #{owner}
            ORDER BY id DESC
            LIMIT 1
            """)
    AgentModelRoute selectUserDefault(@Param("owner") String owner,
                                      @Param("tenantId") Long tenantId);

    @Update("""
            UPDATE agent_model_route
            SET is_default = FALSE
            WHERE is_default = TRUE AND delete_flag = 0
              AND owner_scope = 'USER'
              AND tenant_id = #{tenantId}
              AND created_by = #{owner}
            """)
    int clearUserDefault(@Param("owner") String owner,
                         @Param("tenantId") Long tenantId);

    @Select("""
            SELECT * FROM agent_model_route
            WHERE is_default = TRUE AND delete_flag = 0
              AND owner_scope = 'ENTERPRISE'
              AND tenant_id = #{enterpriseRootId}
            ORDER BY id DESC
            LIMIT 1
            """)
    AgentModelRoute selectEnterpriseDefault(@Param("enterpriseRootId") Long enterpriseRootId);

    @Update("""
            UPDATE agent_model_route
            SET is_default = FALSE
            WHERE is_default = TRUE AND delete_flag = 0
              AND owner_scope = 'ENTERPRISE'
              AND tenant_id = #{enterpriseRootId}
            """)
    int clearEnterpriseDefault(@Param("enterpriseRootId") Long enterpriseRootId);
}
