package com.buukle.agent.admin.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.admin.domain.SysTenant;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface SysTenantMapper extends BaseMapper<SysTenant> {

    /** 1 when the instance is a TENANT-owned GROUP_ROUTER of this tenant. */
    @Select("""
            SELECT COUNT(*) FROM agent_instance
            WHERE id = #{instanceId}
              AND tenant_id = #{tenantId}
              AND instance_role = 'GROUP_ROUTER'
              AND owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
              AND delete_flag = 0
            """)
    int countTenantRouterInstance(@Param("tenantId") Long tenantId,
                                  @Param("instanceId") Long instanceId);

    @Select("""
            <script>
            SELECT root_enterprise_id AS tenant_id, COUNT(*) AS tenant_count
            FROM sys_tenant
            WHERE delete_flag = 0
              AND tenant_kind = 'ORGANIZATION'
              AND root_enterprise_id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY root_enterprise_id
            </script>
            """)
    List<TenantCountRow> countOrganizationsByRootIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT pid AS tenant_id, COUNT(*) AS tenant_count
            FROM sys_tenant
            WHERE delete_flag = 0
              AND tenant_kind = 'ORGANIZATION'
              AND pid IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY pid
            </script>
            """)
    List<TenantCountRow> countChildOrganizationsByParentIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT e.id AS tenant_id, COUNT(DISTINCT ut.user_id) AS tenant_count
            FROM sys_tenant e
            LEFT JOIN sys_tenant t
              ON t.delete_flag = 0
             AND (t.id = e.id OR t.root_enterprise_id = e.id)
            LEFT JOIN sys_user_tenant ut
              ON ut.tenant_id = t.id
             AND ut.status = 'ACTIVE'
             AND ut.delete_flag = 0
            WHERE e.id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY e.id
            </script>
            """)
    List<TenantCountRow> countMembersByEnterpriseIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT tenant_id, COUNT(DISTINCT user_id) AS tenant_count
            FROM sys_user_tenant
            WHERE status = 'ACTIVE'
              AND delete_flag = 0
              AND tenant_id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY tenant_id
            </script>
            """)
    List<TenantCountRow> countMembersByTenantIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT tenant_id, COUNT(*) AS tenant_count
            FROM agent_model_provider
            WHERE delete_flag = 0
              AND owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
              AND tenant_id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY tenant_id
            </script>
            """)
    List<TenantCountRow> countProvidersByTenantIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT tenant_id, COUNT(*) AS tenant_count
            FROM agent_model_route
            WHERE delete_flag = 0
              AND owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
              AND tenant_id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY tenant_id
            </script>
            """)
    List<TenantCountRow> countRoutesByTenantIds(@Param("ids") List<Long> ids);

    @Select("""
            <script>
            SELECT tenant_id, COUNT(*) AS tenant_count
            FROM agent_instance
            WHERE delete_flag = 0
              AND owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
              AND tenant_id IN
              <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
            GROUP BY tenant_id
            </script>
            """)
    List<TenantCountRow> countInstancesByTenantIds(@Param("ids") List<Long> ids);
}
