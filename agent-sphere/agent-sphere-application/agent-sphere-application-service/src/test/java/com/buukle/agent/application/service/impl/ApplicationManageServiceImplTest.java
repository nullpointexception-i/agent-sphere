package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.enums.ApplicationEntryMode;
import com.buukle.agent.application.repository.BizApplicationInstanceMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationRunMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.repository.SysI18nTextMapper;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.validation.SceneConfigValidator;
import com.buukle.agent.common.constant.PermissionCodes;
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

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Ownership, scope, and cleanup rules for application management. */
@ExtendWith(MockitoExtension.class)
class ApplicationManageServiceImplTest {

    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final Long OTHER_ENTERPRISE_ID = 3L;
    private static final Long USER_ID = 9L;
    private static final String USERNAME = "member";

    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationSceneMapper sceneMapper;
    @Mock
    private BizApplicationInstanceMapper bindingMapper;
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

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void memberCannotCreateSharedApplication() {
        loginEnterpriseAdmin(false);
        CreateApplicationDTO dto = dto(ResourceScope.ENTERPRISE);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).insert(any(BizApplication.class));
    }

    @Test
    void memberDefaultsToPersonalApplicationOwnedBySelf() {
        loginEnterpriseAdmin(false);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        service.create(dto(null));

        BizApplication saved = captureInserted();
        assertEquals(ResourceScope.USER, saved.getOwnerScope());
        assertEquals(USER_ID, saved.getOwnerUserId());
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(ApplicationEntryMode.WORKBENCH, saved.getEntryMode());
    }

    @Test
    void externalApplicationRejectsNativeEntryMode() {
        loginEnterpriseAdmin(true);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);
        CreateApplicationDTO dto = dto(ResourceScope.USER);
        dto.setAppType("EXTERNAL");
        dto.setEntryUrl("https://example.com");
        dto.setEntryMode(ApplicationEntryMode.NATIVE);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).insert(any(BizApplication.class));
    }

    @Test
    void externalApplicationStoresSupportedEntryMode() {
        loginEnterpriseAdmin(true);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);
        CreateApplicationDTO dto = dto(ResourceScope.USER);
        dto.setAppType("EXTERNAL");
        dto.setEntryUrl("https://example.com");
        dto.setEntryMode(ApplicationEntryMode.IFRAME);

        service.create(dto);

        assertEquals(ApplicationEntryMode.IFRAME, captureInserted().getEntryMode());
    }

    @Test
    void memberCannotAssignAnotherOwner() {
        loginEnterpriseAdmin(false);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);
        CreateApplicationDTO dto = dto(ResourceScope.USER);
        dto.setOwnerUserId(77L);

        BizException error = assertThrows(BizException.class, () -> service.create(dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
    }

    @Test
    void enterpriseAdminCreatesEnterpriseApplication() {
        loginEnterpriseAdmin(true);
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        service.create(dto(ResourceScope.ENTERPRISE));

        BizApplication saved = captureInserted();
        assertEquals(ResourceScope.ENTERPRISE, saved.getOwnerScope());
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(null, saved.getOwnerUserId());
    }

    @Test
    void organizationAdminCreatesOrganizationApplication() {
        loginOrganizationAdmin();
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        service.create(dto(ResourceScope.ORGANIZATION));

        BizApplication saved = captureInserted();
        assertEquals(ResourceScope.ORGANIZATION, saved.getOwnerScope());
        assertEquals(ORGANIZATION_ID, saved.getTenantId());
    }

    @Test
    void organizationAdminCannotCreateEnterpriseApplication() {
        loginOrganizationAdmin();
        lenient().when(applicationMapper.selectCount(any())).thenReturn(0L);

        BizException error = assertThrows(BizException.class,
                () -> service.create(dto(ResourceScope.ENTERPRISE)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).insert(any(BizApplication.class));
    }

    @Test
    void organizationAdminCanReadInheritedEnterpriseApplication() {
        loginOrganizationAdmin();
        BizApplication app = application(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID);
        when(applicationMapper.selectById(5L)).thenReturn(app);
        lenient().when(sceneMapper.selectCount(any())).thenReturn(0L);
        lenient().when(memberMapper.selectCount(any())).thenReturn(0L);

        ApplicationVO detail = service.detail(5L);

        assertEquals(ResourceScope.ENTERPRISE, detail.getOwnerScope());
    }

    @Test
    void organizationAdminCannotManageEnterpriseApplication() {
        loginOrganizationAdmin();
        BizApplication app = application(5L, ResourceScope.ENTERPRISE, ENTERPRISE_ID);
        when(applicationMapper.selectById(5L)).thenReturn(app);

        BizException error = assertThrows(BizException.class,
                () -> service.update(5L, dto(ResourceScope.ENTERPRISE)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).updateById(any(BizApplication.class));
    }

    @Test
    void organizationAdminCanManageOrganizationApplication() {
        loginOrganizationAdmin();
        BizApplication app = application(8L, ResourceScope.ORGANIZATION, ORGANIZATION_ID);
        when(applicationMapper.selectById(8L)).thenReturn(app);

        assertDoesNotThrow(() -> service.update(8L, dto(ResourceScope.ORGANIZATION)));
        verify(applicationMapper).updateById(app);
    }

    @Test
    void enterpriseAdminCannotManageAnotherEnterpriseApplication() {
        loginEnterpriseAdmin(true);
        BizApplication app = application(7L, ResourceScope.ENTERPRISE, OTHER_ENTERPRISE_ID);
        when(applicationMapper.selectById(7L)).thenReturn(app);

        BizException error = assertThrows(BizException.class,
                () -> service.update(7L, dto(ResourceScope.ENTERPRISE)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), error.getErrorCode());
        verify(applicationMapper, never()).updateById(any(BizApplication.class));
    }

    @Test
    void deleteApplicationCleansScenesMembersAndBindings() {
        loginEnterpriseAdmin(false);
        BizApplication app = application(3L, ResourceScope.USER, ENTERPRISE_ID);
        app.setOwnerUserId(USER_ID);
        app.setCreatedBy(USERNAME);
        when(applicationMapper.selectById(3L)).thenReturn(app);
        lenient().when(runMapper.selectCount(any())).thenReturn(0L);

        service.delete(3L);

        verify(sceneMapper).delete(any());
        verify(memberMapper).delete(any());
        verify(applicationInstanceService).archiveApplication(3L);
        verify(applicationMapper).deleteById(3L);
    }

    @Test
    void deleteSceneArchivesBoundSceneInstance() {
        loginEnterpriseAdmin(false);
        BizApplication app = application(3L, ResourceScope.USER, ENTERPRISE_ID);
        app.setAppType("CUSTOM");
        app.setOwnerUserId(USER_ID);
        app.setCreatedBy(USERNAME);
        when(applicationMapper.selectById(3L)).thenReturn(app);
        BizApplicationScene scene = new BizApplicationScene();
        scene.setId(11L);
        scene.setApplicationId(3L);
        scene.setSceneType("CHAT");
        scene.setStatus("ACTIVE");
        when(sceneMapper.selectById(11L)).thenReturn(scene);
        lenient().when(runMapper.selectCount(any())).thenReturn(0L);

        service.deleteScene(11L);

        verify(sceneMapper).deleteById(11L);
        verify(applicationInstanceService).archiveScene(3L, 11L);
    }

    private void loginEnterpriseAdmin(boolean withPermission) {
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername(USERNAME);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(withPermission
                ? Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE) : Set.of());
        TenantContext.set(ENTERPRISE_ID);
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, ENTERPRISE_ID,
                Set.of(ENTERPRISE_ID), false, Set.of(ENTERPRISE_ID), true,
                TenantKind.ENTERPRISE, ENTERPRISE_ID, "/1/2/", 1));
    }

    private void loginOrganizationAdmin() {
        AuthContext.setUserId(USER_ID);
        AuthContext.setUsername(USERNAME);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        TenantContext.set(ORGANIZATION_ID);
        TenantScopeHolder.start(new TenantScope(USER_ID, USERNAME, ORGANIZATION_ID,
                Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID), true,
                TenantKind.ORGANIZATION, ENTERPRISE_ID, "/1/2/10/", 2));
    }

    private BizApplication captureInserted() {
        ArgumentCaptor<BizApplication> captor = ArgumentCaptor.forClass(BizApplication.class);
        verify(applicationMapper).insert(captor.capture());
        return captor.getValue();
    }

    private static CreateApplicationDTO dto(String ownerScope) {
        CreateApplicationDTO dto = new CreateApplicationDTO();
        dto.setAppKey("demo-app");
        dto.setName("Demo");
        dto.setOwnerScope(ownerScope);
        return dto;
    }

    private static BizApplication application(Long id, String scope, Long tenantId) {
        BizApplication app = new BizApplication();
        app.setId(id);
        app.setAppKey("demo-" + id);
        app.setName("Demo " + id);
        app.setAppType("CUSTOM");
        app.setStatus("ACTIVE");
        app.setOwnerScope(scope);
        app.setTenantId(tenantId);
        return app;
    }
}
