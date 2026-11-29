package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationRunMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.repository.SysI18nTextMapper;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.validation.SceneConfigValidator;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.spi.UserSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Visibility and ownership rules enforced when creating an application. */
@ExtendWith(MockitoExtension.class)
class ApplicationManageServiceImplTest {

    private static final Long TENANT_ID = 2L;
    private static final Long USER_ID = 9L;

    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationSceneMapper sceneMapper;
    @Mock
    private BizApplicationMemberMapper memberMapper;
    @Mock
    private BizApplicationRunMapper runMapper;
    @Mock
    private SysI18nTextMapper i18nTextMapper;
    @Mock
    private UserSpi userSpi;
    @Mock
    private SceneConfigValidator sceneConfigValidator;
    @Mock
    private ApplicationInstanceService applicationInstanceService;

    @InjectMocks
    private ApplicationManageServiceImpl service;

    @BeforeEach
    void setUp() {
        TenantContext.set(TENANT_ID);
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername("member");
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(java.util.Set.of());
        when(applicationMapper.selectCount(any())).thenReturn(0L);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void memberCannotCreateTenantVisibleApplication() {
        CreateApplicationDTO dto = dto("TENANT");

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, org.mockito.Mockito.never())
                .insert(any(BizApplication.class));
    }

    @Test
    void memberDefaultsToPrivateOwnedBySelf() {
        service.create(dto(null));

        BizApplication saved = captureInserted();
        assertEquals("PRIVATE", saved.getVisibility());
        assertEquals(USER_ID, saved.getOwnerUserId());
    }

    @Test
    void memberCannotAssignAnotherOwner() {
        CreateApplicationDTO dto = dto("PRIVATE");
        dto.setOwnerUserId(77L);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void tenantAdminDefaultsToTenantVisible() {
        AuthContext.setSuperAdmin(true);

        service.create(dto(null));

        BizApplication saved = captureInserted();
        assertEquals("TENANT", saved.getVisibility());
        assertEquals(USER_ID, saved.getOwnerUserId());
    }

    private BizApplication captureInserted() {
        ArgumentCaptor<BizApplication> captor = ArgumentCaptor.forClass(BizApplication.class);
        verify(applicationMapper).insert(captor.capture());
        return captor.getValue();
    }

    private static CreateApplicationDTO dto(String visibility) {
        CreateApplicationDTO dto = new CreateApplicationDTO();
        dto.setAppKey("demo-app");
        dto.setName("Demo");
        dto.setVisibility(visibility);
        return dto;
    }
}
