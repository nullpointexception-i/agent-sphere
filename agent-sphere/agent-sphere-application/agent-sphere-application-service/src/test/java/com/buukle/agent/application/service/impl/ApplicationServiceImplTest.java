package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.enums.ApplicationEntryMode;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.repository.SysI18nTextMapper;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.spi.UserSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** User-facing personal application access and creation rules. */
@ExtendWith(MockitoExtension.class)
class ApplicationServiceImplTest {

    private static final Long ENTERPRISE_ID = 2L;
    private static final Long OTHER_ENTERPRISE_ID = 3L;
    private static final Long OWNER_USER_ID = 7L;
    private static final Long MEMBER_USER_ID = 9L;
    private static final String OWNER_USERNAME = "owner";
    private static final String MEMBER_USERNAME = "member";

    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationSceneMapper sceneMapper;
    @Mock
    private BizApplicationMemberMapper memberMapper;
    @Mock
    private SysI18nTextMapper i18nTextMapper;
    @Mock
    private UserSpi userSpi;

    @InjectMocks
    private ApplicationServiceImpl service;

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void memberCanViewPersonalApplicationAndScenes() {
        login(MEMBER_USER_ID, MEMBER_USERNAME, ENTERPRISE_ID);
        BizApplication app = personalApplication();
        when(applicationMapper.selectById(1L)).thenReturn(app);
        when(memberMapper.selectCount(any())).thenReturn(1L);
        when(sceneMapper.selectList(any())).thenReturn(List.of());

        ApplicationVO detail = service.detail(1L);

        assertEquals(ResourceScope.USER, detail.getOwnerScope());
        assertDoesNotThrow(() -> service.scenes(1L));
    }

    @Test
    void memberCannotModifyPersonalApplicationConfiguration() {
        login(MEMBER_USER_ID, MEMBER_USERNAME, ENTERPRISE_ID);
        BizApplication app = personalApplication();
        when(applicationMapper.selectById(1L)).thenReturn(app);
        when(memberMapper.selectCount(any())).thenReturn(1L, 0L);

        BizException error = assertThrows(BizException.class,
                () -> service.update(1L, createDto()));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).updateById(any(BizApplication.class));
    }

    @Test
    void memberCannotCreateSceneForPersonalApplication() {
        login(MEMBER_USER_ID, MEMBER_USERNAME, ENTERPRISE_ID);
        BizApplication app = personalApplication();
        when(applicationMapper.selectById(1L)).thenReturn(app);
        when(memberMapper.selectCount(any())).thenReturn(1L, 0L);

        BizException error = assertThrows(BizException.class,
                () -> service.createScene(1L, new com.buukle.agent.application.dtvo.CreateApplicationSceneDTO()));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(sceneMapper, never()).insert(any(com.buukle.agent.application.domain.BizApplicationScene.class));
    }

    @Test
    void nonMemberCannotViewPersonalApplication() {
        login(MEMBER_USER_ID, MEMBER_USERNAME, ENTERPRISE_ID);
        when(applicationMapper.selectById(1L)).thenReturn(personalApplication());
        when(memberMapper.selectCount(any())).thenReturn(0L);

        BizException error = assertThrows(BizException.class, () -> service.detail(1L));

        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void crossEnterpriseMemberCannotViewPersonalApplication() {
        login(MEMBER_USER_ID, MEMBER_USERNAME, OTHER_ENTERPRISE_ID);
        when(applicationMapper.selectById(1L)).thenReturn(personalApplication());

        BizException error = assertThrows(BizException.class, () -> service.detail(1L));

        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), error.getErrorCode());
    }

    @Test
    void createForcesPersonalUserScope() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        service.create(createDto());

        ArgumentCaptor<BizApplication> captor = ArgumentCaptor.forClass(BizApplication.class);
        verify(applicationMapper).insert(captor.capture());
        BizApplication saved = captor.getValue();
        assertEquals(ResourceScope.USER, saved.getOwnerScope());
        assertEquals(OWNER_USER_ID, saved.getOwnerUserId());
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(ApplicationEntryMode.WORKBENCH, saved.getEntryMode());
    }

    @Test
    void customApplicationRejectsNativeEntryMode() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);
        CreateApplicationDTO dto = createDto();
        dto.setEntryMode(ApplicationEntryMode.NATIVE);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).insert(any(BizApplication.class));
    }

    @Test
    void externalApplicationAcceptsSupportedEntryMode() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);
        CreateApplicationDTO dto = createDto();
        dto.setAppType("EXTERNAL");
        dto.setEntryUrl("https://example.com");
        dto.setEntryMode(ApplicationEntryMode.NEW_TAB);

        service.create(dto);

        ArgumentCaptor<BizApplication> captor = ArgumentCaptor.forClass(BizApplication.class);
        verify(applicationMapper).insert(captor.capture());
        assertEquals(ApplicationEntryMode.NEW_TAB, captor.getValue().getEntryMode());
    }

    @Test
    void userEndpointRejectsSharedScopeCreation() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        CreateApplicationDTO dto = createDto();
        dto.setOwnerScope(ResourceScope.ENTERPRISE);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).insert(any(BizApplication.class));
    }

    @Test
    void ownerCanUpdatePersonalApplication() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        BizApplication app = personalApplication();
        when(applicationMapper.selectById(1L)).thenReturn(app);

        service.update(1L, createDto());

        verify(applicationMapper).updateById(app);
    }

    @Test
    void userEndpointRejectsSharedApplicationModification() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID);
        BizApplication app = personalApplication();
        app.setOwnerScope(ResourceScope.ENTERPRISE);
        app.setOwnerUserId(null);
        when(applicationMapper.selectById(1L)).thenReturn(app);

        BizException error = assertThrows(BizException.class,
                () -> service.update(1L, createDto()));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    private static BizApplication personalApplication() {
        BizApplication app = new BizApplication();
        app.setId(1L);
        app.setAppKey("personal-app");
        app.setName("Personal");
        app.setAppType("CUSTOM");
        app.setStatus("ACTIVE");
        app.setOwnerScope(ResourceScope.USER);
        app.setOwnerUserId(OWNER_USER_ID);
        app.setCreatedBy(OWNER_USERNAME);
        app.setTenantId(ENTERPRISE_ID);
        return app;
    }

    private static CreateApplicationDTO createDto() {
        CreateApplicationDTO dto = new CreateApplicationDTO();
        dto.setAppKey("personal-app");
        dto.setName("Personal");
        return dto;
    }

    private static void login(Long userId, String username, Long tenantId) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        TenantContext.set(tenantId);
        TenantScopeHolder.start(new TenantScope(userId, username, tenantId,
                Set.of(tenantId), false, Set.of(tenantId), true,
                TenantKind.ENTERPRISE, tenantId, "/1/" + tenantId + "/", 1));
    }
}
