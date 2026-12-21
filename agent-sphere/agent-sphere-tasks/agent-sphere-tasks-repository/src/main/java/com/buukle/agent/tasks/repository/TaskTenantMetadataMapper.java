package com.buukle.agent.tasks.repository;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** Reads tenant tree metadata used to build complete background task scopes. */
@Mapper
public interface TaskTenantMetadataMapper {

    @Select("""
            SELECT id, code, name, tenant_kind, root_enterprise_id, path, depth, status
            FROM sys_tenant
            WHERE id = #{tenantId}
              AND delete_flag = 0
            LIMIT 1
            """)
    TaskTenantMetadata selectById(@Param("tenantId") Long tenantId);
}
