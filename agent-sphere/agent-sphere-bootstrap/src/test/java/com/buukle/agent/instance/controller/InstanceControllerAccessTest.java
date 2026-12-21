package com.buukle.agent.instance.controller;

import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.service.InstanceService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class InstanceControllerAccessTest {

    @Mock
    private InstanceService instanceService;

    private InstanceController controller;

    @BeforeEach
    void setUp() {
        controller = new InstanceController(instanceService);
        AuthContext.setUsername("alice");
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    @Test
    void createForcesPersonalScopeWhenScopeIsAbsent() {
        given(instanceService.createInstance(any(CreateInstanceDTO.class)))
                .willReturn(new InstanceVO());
        CreateInstanceDTO dto = new CreateInstanceDTO();
        dto.setName("Personal");
        dto.setOwnerScope(ResourceScope.ENTERPRISE);

        controller.create(dto, null);

        ArgumentCaptor<CreateInstanceDTO> captor = ArgumentCaptor.forClass(CreateInstanceDTO.class);
        verify(instanceService).createInstance(captor.capture());
        assertEquals(ResourceScope.USER, captor.getValue().getOwnerScope());
    }

    @Test
    void nonAdminCannotCreateSharedInstance() {
        ResponseEntity<?> response = controller.create(new CreateInstanceDTO(), "ENTERPRISE");

        assertEquals(403, response.getStatusCode().value());
        verify(instanceService, never()).createInstance(any());
    }

    @Test
    void enterpriseAdminCanCreateSharedInstance() {
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        given(instanceService.createInstance(any(CreateInstanceDTO.class)))
                .willReturn(new InstanceVO());

        controller.create(new CreateInstanceDTO(), "enterprise");

        ArgumentCaptor<CreateInstanceDTO> captor = ArgumentCaptor.forClass(CreateInstanceDTO.class);
        verify(instanceService).createInstance(captor.capture());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getOwnerScope());
    }

    @Test
    void nonAdminCannotListSharedInstances() {
        ResponseEntity<?> response = controller.list(1, 10, null, null, null, null, "ENTERPRISE");

        assertEquals(403, response.getStatusCode().value());
        verify(instanceService, never()).pageInstances(anyInt(), anyInt(), any(),
                any(), any(), any(), any());
    }

    @Test
    void adminCanListSharedInstances() {
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        given(instanceService.pageInstances(1, 10, null, null, null, null, ResourceScope.ENTERPRISE))
                .willReturn(new com.baomidou.mybatisplus.extension.plugins.pagination.Page<>());

        ResponseEntity<?> response = controller.list(1, 10, null, null, null, null,
                ResourceScope.ENTERPRISE);

        assertEquals(200, response.getStatusCode().value());
    }
}
