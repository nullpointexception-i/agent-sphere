package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.constant.ActiveInputMode;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.domain.AgentSession;
import com.buukle.agent.instance.domain.AgentUserPreference;
import com.buukle.agent.instance.dtvo.enums.ActiveInputModeSource;
import com.buukle.agent.instance.dtvo.vo.ActiveInputModeVO;
import com.buukle.agent.instance.dtvo.vo.UserPreferenceVO;
import com.buukle.agent.instance.repository.AgentUserPreferenceMapper;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.repository.SessionMapper;
import com.buukle.agent.instance.service.ActiveInputModeService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ActiveInputModeServiceImpl implements ActiveInputModeService {

    private static final String STATUS_ACTIVE = "ACTIVE";

    private final SessionMapper sessionMapper;
    private final InstanceMapper instanceMapper;
    private final AgentUserPreferenceMapper preferenceMapper;

    @Override
    public ActiveInputModeVO resolve(Long sessionId, Long instanceId, Long userId) {
        ActiveInputModeVO vo = new ActiveInputModeVO();
        vo.setDefaultMode(ActiveInputMode.DEFAULT.name());

        String sessionMode = null;
        Long resolvedInstanceId = instanceId;
        if (sessionId != null) {
            AgentSession session = sessionMapper.selectById(sessionId);
            if (session != null) {
                sessionMode = safeMode(session.getActiveInputMode());
                if (resolvedInstanceId == null) {
                    resolvedInstanceId = session.getAgentInstanceId();
                }
            }
        }
        String instanceMode = null;
        if (resolvedInstanceId != null) {
            AgentInstance instance = instanceMapper.selectById(resolvedInstanceId);
            if (instance != null) {
                instanceMode = safeMode(instance.getActiveInputMode());
            }
        }
        Long resolvedUserId = userId != null ? userId : AuthContext.getUserId();
        String userMode = null;
        if (resolvedUserId != null) {
            AgentUserPreference preference = preferenceMapper.selectOne(new LambdaQueryWrapper<AgentUserPreference>()
                    .eq(AgentUserPreference::getUserId, resolvedUserId)
                    .last("LIMIT 1"));
            if (preference != null) {
                userMode = safeMode(preference.getActiveInputMode());
            }
        }

        vo.setSessionMode(sessionMode);
        vo.setInstanceMode(instanceMode);
        vo.setUserMode(userMode);
        ActiveInputMode effective;
        ActiveInputModeSource source;
        if (sessionMode != null) {
            effective = ActiveInputMode.valueOf(sessionMode);
            source = ActiveInputModeSource.SESSION;
        } else if (instanceMode != null) {
            effective = ActiveInputMode.valueOf(instanceMode);
            source = ActiveInputModeSource.INSTANCE;
        } else if (userMode != null) {
            effective = ActiveInputMode.valueOf(userMode);
            source = ActiveInputModeSource.USER;
        } else {
            effective = ActiveInputMode.DEFAULT;
            source = ActiveInputModeSource.DEFAULT;
        }
        vo.setEffectiveMode(effective.name());
        vo.setSource(source.name());
        return vo;
    }

    @Override
    public UserPreferenceVO getUserPreference(Long userId) {
        UserPreferenceVO vo = new UserPreferenceVO();
        vo.setDefaultActiveInputMode(ActiveInputMode.DEFAULT.name());
        if (userId == null) {
            return vo;
        }
        AgentUserPreference preference = preferenceMapper.selectOne(new LambdaQueryWrapper<AgentUserPreference>()
                .eq(AgentUserPreference::getUserId, userId)
                .last("LIMIT 1"));
        if (preference != null) {
            vo.setActiveInputMode(safeMode(preference.getActiveInputMode()));
        }
        return vo;
    }

    @Override
    public void updateUserPreference(Long userId, String mode) {
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        String normalized = normalizeOrNull(mode);
        AgentUserPreference existing = preferenceMapper.selectOne(new LambdaQueryWrapper<AgentUserPreference>()
                .eq(AgentUserPreference::getUserId, userId)
                .last("LIMIT 1"));
        if (existing == null) {
            AgentUserPreference row = new AgentUserPreference();
            row.setUserId(userId);
            row.setActiveInputMode(normalized);
            row.setStatus(STATUS_ACTIVE);
            preferenceMapper.insert(row);
            return;
        }
        preferenceMapper.update(null, new LambdaUpdateWrapper<AgentUserPreference>()
                .eq(AgentUserPreference::getId, existing.getId())
                .set(AgentUserPreference::getActiveInputMode, normalized));
    }

    private static String normalizeOrNull(String value) {
        try {
            ActiveInputMode parsed = ActiveInputMode.parseNullable(value);
            return parsed != null ? parsed.name() : null;
        } catch (IllegalArgumentException e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, e.getMessage());
        }
    }

    private static String safeMode(String value) {
        try {
            ActiveInputMode parsed = ActiveInputMode.parseNullable(value);
            return parsed != null ? parsed.name() : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
