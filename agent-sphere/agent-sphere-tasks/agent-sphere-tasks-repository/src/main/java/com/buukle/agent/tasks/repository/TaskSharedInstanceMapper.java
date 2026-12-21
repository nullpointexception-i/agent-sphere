package com.buukle.agent.tasks.repository;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * Reads enterprise shared task instances with explicit ownership predicates so runtime
 * resolution is not narrowed by personal console filters.
 */
@Mapper
public interface TaskSharedInstanceMapper {

    @Select("""
            SELECT id FROM agent_instance
            WHERE tenant_id = #{enterpriseRootId}
              AND business_type = #{businessType}
              AND owner_scope = #{ownerScope}
              AND status = #{status}
              AND delete_flag = 0
            ORDER BY id ASC
            LIMIT 1
            """)
    Long selectEnabledInstanceId(@Param("enterpriseRootId") Long enterpriseRootId,
                                 @Param("businessType") String businessType,
                                 @Param("ownerScope") String ownerScope,
                                 @Param("status") String status);
}
