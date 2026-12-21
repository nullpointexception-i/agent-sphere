package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.LoginDTO;
import com.buukle.agent.instance.dtvo.dto.RegisterDTO;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.dtvo.vo.UserSessionVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.dtvo.vo.WorkspaceContactVO;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;

import java.util.Collection;
import java.util.List;
import java.util.Map;

public interface UserSpi {
    UserVO login(LoginDTO dto);

    UserVO getCurrentUser();

    void logout();

    /** Sign out of all devices: revoke all valid sessions of the current user. */
    void logoutAll();

    /** Valid login sessions of the current user (device management). */
    List<UserSessionVO> listSessions();

    /** Revoke one specified session of the current user. */
    void revokeSession(Long sessionId);

    void updateProfile(Long userId, String displayName, String englishName, String avatar);

    void updatePassword(Long userId, String oldPassword, String newPassword);

    boolean checkUsername(String username);

    UserVO register(RegisterDTO dto);

    UserVO register(RegisterDTO dto, Long defaultRoleId);

    /**
     * SSO provisioning: register into a specific tenant and assign a role from
     * that tenant. Implementations that do not support tenant targeting fall
     * back to the default registration path.
     */
    default UserVO register(RegisterDTO dto, Long defaultRoleId, Long tenantId) {
        return register(dto, defaultRoleId);
    }

    UserVO loginByUserId(Long userId);

    UserVO getByUserId(Long userId);

    /** Resolve a username to its user id without mutating the request context. */
    Long findUserIdByUsername(String username);

    com.baomidou.mybatisplus.extension.plugins.pagination.Page<UserVO> listPage(int page, int size);

    /** Directory page optionally filtered to one tenant/organization inside the caller's visible scope. */
    default com.baomidou.mybatisplus.extension.plugins.pagination.Page<UserVO> listPage(
            int page, int size, Long tenantId) {
        return listPage(page, size);
    }

    /** Directory page filtered by tenant/organization tree and username. */
    default com.baomidou.mybatisplus.extension.plugins.pagination.Page<UserVO> listPage(
            int page, int size, Long tenantId, String username) {
        return listPage(page, size, tenantId);
    }

    /** Safe contact fields for the C-end workspace; never exposes token/email/permissions. */
    Page<WorkspaceContactVO> pageContacts(int page, int size, String keyword);

    /** Lightweight id -> current identity lookup for cross-domain display. */
    KeyedList<Long, UserIdentityVO> identityMap(Collection<Long> userIds);

    /**
     * Single identity lookup used by display/converter paths. Returns null for a null id or an
     * unknown user; avoids the null-key {@code Map.get} trap of {@link #identityMap}.
     */
    default UserIdentityVO identity(Long userId) {
        return null;
    }
}
