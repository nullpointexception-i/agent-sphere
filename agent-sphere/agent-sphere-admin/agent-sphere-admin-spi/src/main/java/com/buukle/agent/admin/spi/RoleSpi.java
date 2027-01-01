package com.buukle.agent.admin.spi;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.dtvo.vo.SysRoleVO;

import java.util.List;

public interface RoleSpi {
    List<SysRoleVO> listAll();

    Page<SysRoleVO> listPage(int page, int size);

    /** Role page optionally filtered to one tenant (platform tenant includes platform roles). */
    default Page<SysRoleVO> listPage(int page, int size, Long tenantId) {
        return listPage(page, size);
    }

    List<SysRoleVO> listByUserId(Long userId);

    default List<SysRoleVO> listByUserId(Long userId, Long tenantId) {
        return listByUserId(userId);
    }

    /** Active role codes with active assignments in exactly the requested tenant. */
    List<String> activeCodesInTenant(Long userId, Long tenantId);

    /** All role assignments of a user across tenants, used by platform admins. */
    default List<SysRoleVO> listAssignments(Long userId) {
        return listByUserId(userId);
    }

    default List<SysRoleVO> listAll(Long tenantId) {
        return listAll();
    }

    /** Exact lookup used by tenant-aware provisioning (no visibility filtering). */
    default Long findIdByTenantAndCode(Long tenantId, String code) {
        return null;
    }

    /** Owning tenant of a role; null means a platform role. */
    default Long findTenantIdByRoleId(Long roleId) {
        return null;
    }

    /** Default ordinary USER role id for a tenant or organization. */
    default Long findUserRoleId(Long tenantId) {
        return findIdByTenantAndCode(
                tenantId, com.buukle.agent.common.constant.RoleCodes.USER);
    }

    SysRoleVO create(SysRoleVO vo);

    SysRoleVO update(Long id, SysRoleVO vo);

    void delete(Long id);

    void assignPermissions(Long roleId, List<Long> permissionIds);

    void assignRoles(Long userId, List<Long> roleIds);
}
