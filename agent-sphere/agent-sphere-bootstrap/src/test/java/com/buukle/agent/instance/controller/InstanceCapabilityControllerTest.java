package com.buukle.agent.instance.controller;

import com.buukle.agent.capability.builtin.spi.CapabilityBuiltinSpi;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.spi.CapabilityCliSpi;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.capability.mcp.spi.McpHubSpi;
import com.buukle.agent.capability.skill.dtvo.vo.SkillVO;
import com.buukle.agent.capability.skill.spi.CapabilitySkillSpi;
import com.buukle.agent.capability.skill.spi.SkillHubSpi;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentInstanceCapability;
import com.buukle.agent.instance.dtvo.dto.BatchCreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.service.InstanceCapabilityService;
import com.buukle.agent.instance.service.InstanceService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class InstanceCapabilityControllerTest {

    private static final Long INSTANCE_ID = 10L;
    private static final Long CAPABILITY_ID = 20L;
    private static final String USERNAME = "alice";
    private static final String OTHER_USER = "bob";

    @Mock
    private InstanceCapabilityService instanceCapabilityService;
    @Mock
    private InstanceService instanceService;
    @Mock
    private CapabilityMcpSpi capabilityMcpSpi;
    @Mock
    private McpHubSpi mcpHubSpi;
    @Mock
    private CapabilitySkillSpi capabilitySkillSpi;
    @Mock
    private SkillHubSpi skillHubSpi;
    @Mock
    private CapabilityCliSpi capabilityCliSpi;
    @Mock
    private CapabilityBuiltinSpi capabilityBuiltinSpi;
    @Mock
    private LocalToolCatalogSpi localToolCatalogSpi;

    private InstanceCapabilityController controller;

    @BeforeEach
    void setUp() {
        controller = new InstanceCapabilityController(
                instanceCapabilityService, instanceService, capabilityMcpSpi, mcpHubSpi,
                capabilitySkillSpi, skillHubSpi, capabilityCliSpi, capabilityBuiltinSpi,
                localToolCatalogSpi);
        AuthContext.setUsername(USERNAME);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    @Test
    void listRejectsInaccessibleInstance() {
        given(instanceService.getInstance(INSTANCE_ID))
                .willThrow(new BizException(CommonErrorCode.FORBIDDEN));

        assertThrows(BizException.class, () -> controller.list(INSTANCE_ID));
        verify(instanceCapabilityService, never()).getCapabilitiesByInstance(any());
    }

    @Test
    void createRejectsAnotherUsersMcp() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        McpVO mcp = new McpVO();
        mcp.setId(CAPABILITY_ID);
        mcp.setCreatedBy(OTHER_USER);
        given(capabilityMcpSpi.getMcp(CAPABILITY_ID)).willReturn(mcp);

        assertThrows(BizException.class,
                () -> controller.create(capability(InstanceCapabilityEnum.CAPABILITY_TYPE_MCP)));
        verify(instanceCapabilityService, never()).createCapability(any());
    }

    @Test
    void createAcceptsCurrentUsersMcp() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        McpVO mcp = new McpVO();
        mcp.setId(CAPABILITY_ID);
        mcp.setCreatedBy(USERNAME);
        given(capabilityMcpSpi.getMcp(CAPABILITY_ID)).willReturn(mcp);
        CapabilityVO created = new CapabilityVO();
        CreateInstanceCapabilityDTO dto = capability(InstanceCapabilityEnum.CAPABILITY_TYPE_MCP);
        given(instanceCapabilityService.createCapability(dto)).willReturn(created);

        ResponseEntity<?> response = controller.create(dto);

        assertEquals(201, response.getStatusCode().value());
        verify(instanceCapabilityService).createCapability(dto);
    }

    @Test
    void batchCreateRejectsAnotherUsersSkill() {
        BatchCreateInstanceCapabilityDTO dto = new BatchCreateInstanceCapabilityDTO();
        BatchCreateInstanceCapabilityDTO.CapabilityItem item =
                new BatchCreateInstanceCapabilityDTO.CapabilityItem();
        item.setInstanceId(INSTANCE_ID);
        item.setCapabilityType(InstanceCapabilityEnum.CAPABILITY_TYPE_SKILL);
        item.setCapabilityId(CAPABILITY_ID);
        item.setStatus(InstanceCapabilityEnum.STATUS_ENABLED);
        dto.setCapabilities(List.of(item));
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        SkillVO skill = new SkillVO();
        skill.setId(CAPABILITY_ID);
        skill.setCreatedBy(OTHER_USER);
        given(capabilitySkillSpi.getSkill(CAPABILITY_ID)).willReturn(skill);

        assertThrows(BizException.class, () -> controller.batchCreate(dto));
        verify(instanceCapabilityService, never()).batchCreateCapabilities(any());
    }

    @Test
    void deleteRejectsBindingOfInaccessibleInstance() {
        AgentInstanceCapability binding = new AgentInstanceCapability();
        binding.setId(5L);
        binding.setInstanceId(INSTANCE_ID);
        given(instanceCapabilityService.getById(5L)).willReturn(binding);
        given(instanceService.getWritableInstance(INSTANCE_ID))
                .willThrow(new BizException(CommonErrorCode.FORBIDDEN));

        assertThrows(BizException.class, () -> controller.delete(5L));
        verify(instanceCapabilityService, never()).deleteCapability(any());
    }

    @Test
    void createRejectsUnfollowedHubMcp() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        McpVO hub = new McpVO();
        hub.setId(CAPABILITY_ID);
        given(mcpHubSpi.getHubMcp(CAPABILITY_ID)).willReturn(hub);
        given(mcpHubSpi.isFollowedOrInstalled(CAPABILITY_ID)).willReturn(false);

        BizException ex = assertThrows(BizException.class,
                () -> controller.create(capability(InstanceCapabilityEnum.CAPABILITY_TYPE_MCP_HUB)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(instanceCapabilityService, never()).createCapability(any());
    }

    @Test
    void createAcceptsFollowedHubMcp() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        McpVO hub = new McpVO();
        hub.setId(CAPABILITY_ID);
        given(mcpHubSpi.getHubMcp(CAPABILITY_ID)).willReturn(hub);
        given(mcpHubSpi.isFollowedOrInstalled(CAPABILITY_ID)).willReturn(true);
        CreateInstanceCapabilityDTO dto = capability(InstanceCapabilityEnum.CAPABILITY_TYPE_MCP_HUB);
        given(instanceCapabilityService.createCapability(dto)).willReturn(new CapabilityVO());

        ResponseEntity<?> response = controller.create(dto);

        assertEquals(201, response.getStatusCode().value());
        verify(instanceCapabilityService).createCapability(dto);
    }

    @Test
    void createRejectsUnfollowedHubSkill() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        SkillVO hub = new SkillVO();
        hub.setId(CAPABILITY_ID);
        given(skillHubSpi.getHubSkill(CAPABILITY_ID)).willReturn(hub);
        given(skillHubSpi.isFollowedOrInstalled(CAPABILITY_ID)).willReturn(false);

        BizException ex = assertThrows(BizException.class,
                () -> controller.create(capability(InstanceCapabilityEnum.CAPABILITY_TYPE_SKILL_HUB)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(instanceCapabilityService, never()).createCapability(any());
    }

    @Test
    void createAcceptsInstalledHubSkill() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        SkillVO hub = new SkillVO();
        hub.setId(CAPABILITY_ID);
        given(skillHubSpi.getHubSkill(CAPABILITY_ID)).willReturn(hub);
        given(skillHubSpi.isFollowedOrInstalled(CAPABILITY_ID)).willReturn(true);
        CreateInstanceCapabilityDTO dto = capability(InstanceCapabilityEnum.CAPABILITY_TYPE_SKILL_HUB);
        given(instanceCapabilityService.createCapability(dto)).willReturn(new CapabilityVO());

        ResponseEntity<?> response = controller.create(dto);

        assertEquals(201, response.getStatusCode().value());
        verify(instanceCapabilityService).createCapability(dto);
    }

    @Test
    void createRejectsAnotherUsersCli() {
        given(instanceService.getWritableInstance(INSTANCE_ID)).willReturn(instance());
        CliVO cli = new CliVO();
        cli.setId(CAPABILITY_ID);
        cli.setCreatedBy(OTHER_USER);
        given(capabilityCliSpi.getCli(CAPABILITY_ID)).willReturn(cli);

        assertThrows(BizException.class,
                () -> controller.create(capability(InstanceCapabilityEnum.CAPABILITY_TYPE_CLI)));
        verify(instanceCapabilityService, never()).createCapability(any());
    }

    private static InstanceVO instance() {
        InstanceVO vo = new InstanceVO();
        vo.setId(INSTANCE_ID);
        return vo;
    }

    private static CreateInstanceCapabilityDTO capability(String type) {
        CreateInstanceCapabilityDTO dto = new CreateInstanceCapabilityDTO();
        dto.setInstanceId(INSTANCE_ID);
        dto.setCapabilityType(type);
        dto.setCapabilityId(CAPABILITY_ID);
        dto.setStatus(InstanceCapabilityEnum.STATUS_ENABLED);
        return dto;
    }
}
