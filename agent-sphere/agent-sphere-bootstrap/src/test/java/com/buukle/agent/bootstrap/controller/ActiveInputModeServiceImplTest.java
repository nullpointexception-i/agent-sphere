package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.constant.ActiveInputMode;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.domain.AgentSession;
import com.buukle.agent.instance.domain.AgentUserPreference;
import com.buukle.agent.instance.dtvo.vo.ActiveInputModeVO;
import com.buukle.agent.instance.repository.AgentUserPreferenceMapper;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.repository.SessionMapper;
import com.buukle.agent.instance.service.impl.ActiveInputModeServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ActiveInputModeServiceImplTest {

    private static final long SESSION_ID = 11L;
    private static final long INSTANCE_ID = 22L;
    private static final long USER_ID = 33L;

    @Mock
    SessionMapper sessionMapper;
    @Mock
    InstanceMapper instanceMapper;
    @Mock
    AgentUserPreferenceMapper preferenceMapper;

    ActiveInputModeServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new ActiveInputModeServiceImpl(sessionMapper, instanceMapper, preferenceMapper);
        lenient().when(sessionMapper.selectById(SESSION_ID)).thenReturn(session("APPEND"));
        lenient().when(instanceMapper.selectById(INSTANCE_ID)).thenReturn(instance("APPEND"));
        lenient().when(preferenceMapper.selectOne(any())).thenReturn(preference("APPEND"));
    }

    private static AgentSession session(String mode) {
        AgentSession s = new AgentSession();
        s.setId(SESSION_ID);
        s.setAgentInstanceId(INSTANCE_ID);
        s.setActiveInputMode(mode);
        return s;
    }

    private static AgentInstance instance(String mode) {
        AgentInstance i = new AgentInstance();
        i.setId(INSTANCE_ID);
        i.setActiveInputMode(mode);
        return i;
    }

    private static AgentUserPreference preference(String mode) {
        AgentUserPreference p = new AgentUserPreference();
        p.setUserId(USER_ID);
        p.setActiveInputMode(mode);
        return p;
    }

    @Test
    void defaultIsAppendWhenNoLayerConfigures() {
        ActiveInputModeVO vo = service.resolve(null, null, null);
        assertEquals(ActiveInputMode.DEFAULT.name(), vo.getEffectiveMode());
        assertEquals("DEFAULT", vo.getSource());
    }

    @Test
    void sessionOverridesInstanceAndUser() {
        when(sessionMapper.selectById(SESSION_ID)).thenReturn(session("INTERRUPT"));
        when(instanceMapper.selectById(INSTANCE_ID)).thenReturn(instance("APPEND"));
        when(preferenceMapper.selectOne(any())).thenReturn(preference("APPEND"));

        ActiveInputModeVO vo = service.resolve(SESSION_ID, null, USER_ID);
        assertEquals("INTERRUPT", vo.getEffectiveMode());
        assertEquals("SESSION", vo.getSource());
        assertEquals("INTERRUPT", vo.getSessionMode());
        assertEquals("APPEND", vo.getInstanceMode());
        assertEquals("APPEND", vo.getUserMode());
    }

    @Test
    void instanceOverridesUser() {
        when(sessionMapper.selectById(SESSION_ID)).thenReturn(session(null));
        when(instanceMapper.selectById(INSTANCE_ID)).thenReturn(instance("INTERRUPT"));
        when(preferenceMapper.selectOne(any())).thenReturn(preference("APPEND"));

        ActiveInputModeVO vo = service.resolve(SESSION_ID, null, USER_ID);
        assertEquals("INTERRUPT", vo.getEffectiveMode());
        assertEquals("INSTANCE", vo.getSource());
    }

    @Test
    void userOverridesDefault() {
        when(sessionMapper.selectById(SESSION_ID)).thenReturn(session(null));
        when(instanceMapper.selectById(INSTANCE_ID)).thenReturn(instance(null));
        when(preferenceMapper.selectOne(any())).thenReturn(preference("INTERRUPT"));

        ActiveInputModeVO vo = service.resolve(SESSION_ID, null, USER_ID);
        assertEquals("INTERRUPT", vo.getEffectiveMode());
        assertEquals("USER", vo.getSource());
    }
}
