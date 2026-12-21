package com.buukle.agent.capability.cli;

import com.buukle.agent.capability.cli.controller.CapabilityCliController;
import com.buukle.agent.capability.cli.dtvo.dto.CreateCliDTO;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubCliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubPublishStateVO;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.CliHubService;
import com.buukle.agent.capability.cli.service.impl.CliSyncRunner;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class CapabilityCliControllerTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private CapabilityCliService capabilityCliService;
    @Mock
    private CliHubService cliHubService;
    @Mock
    private CliSyncRunner cliSyncRunner;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        CapabilityCliController controller = new CapabilityCliController(
                capabilityCliService, cliHubService, cliSyncRunner);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void createReturns201() throws Exception {
        CreateCliDTO dto = new CreateCliDTO();
        dto.setName("my-cli");
        dto.setCommandTemplate("echo hello");
        dto.setWorkingDir("/tmp");
        CliVO vo = new CliVO();
        vo.setId(1L);
        vo.setName("my-cli");
        vo.setStatus("ENABLED");
        given(capabilityCliService.createCli(any(CreateCliDTO.class))).willReturn(vo);

        mockMvc.perform(post("/api/v1/capability/cli")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1L))
                .andExpect(jsonPath("$.name").value("my-cli"));
    }

    @Test
    void publishUsesQueryScope() throws Exception {
        HubCliVO hub = new HubCliVO();
        hub.setId(5L);
        hub.setScopeKind("ENTERPRISE");
        hub.setVersion(1);
        given(cliHubService.publish(1L, "ENTERPRISE")).willReturn(hub);

        mockMvc.perform(post("/api/v1/capability/cli/1/publish")
                        .param("publishScope", "ENTERPRISE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5L))
                .andExpect(jsonPath("$.scopeKind").value("ENTERPRISE"));

        verify(cliHubService).publish(1L, "ENTERPRISE");
    }

    @Test
    void publishAcceptsScopeInBody() throws Exception {
        HubCliVO hub = new HubCliVO();
        hub.setId(6L);
        given(cliHubService.publish(1L, "PLATFORM")).willReturn(hub);

        mockMvc.perform(post("/api/v1/capability/cli/1/publish")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scopeKind\":\"PLATFORM\"}"))
                .andExpect(status().isOk());

        verify(cliHubService).publish(1L, "PLATFORM");
    }

    @Test
    void withdrawAndPublishStateDelegate() throws Exception {
        HubPublishStateVO state = new HubPublishStateVO();
        state.setCliId(1L);
        state.setPublished(true);
        given(cliHubService.publishState(1L)).willReturn(state);

        mockMvc.perform(post("/api/v1/capability/cli/1/withdraw"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/capability/cli/1/publish-state"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true));

        verify(cliHubService).withdraw(1L);
        verify(cliHubService).publishState(1L);
    }

    @Test
    void hubEndpointsDelegate() throws Exception {
        HubCliVO hub = new HubCliVO();
        hub.setId(5L);
        given(cliHubService.getHub(5L)).willReturn(hub);

        mockMvc.perform(get("/api/v1/capability/cli/hub")
                        .param("page", "1")
                        .param("size", "10")
                        .param("keyword", "x")
                        .param("scopeKind", "ENTERPRISE"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/capability/cli/hub/followed"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/capability/cli/hub/5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5L));

        verify(cliHubService).pageHubClis(1, 10, "x", "ENTERPRISE");
        verify(cliHubService).listFollowed();
        verify(cliHubService).getHub(5L);
    }

    @Test
    void followUnfollowAndInstallDelegate() throws Exception {
        CliVO installed = new CliVO();
        installed.setId(9L);
        given(cliHubService.install(5L, true)).willReturn(installed);

        mockMvc.perform(post("/api/v1/capability/cli/hub/5/follow"))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/v1/capability/cli/hub/5/follow"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/capability/cli/hub/5/install")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"autoUpdate\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(9L));

        verify(cliHubService).follow(5L);
        verify(cliHubService).unfollow(5L);
        verify(cliHubService).install(5L, true);
    }

    @Test
    void autoUpdateAndSyncDelegate() throws Exception {
        CliVO vo = new CliVO();
        vo.setId(1L);
        vo.setAutoUpdate(true);
        given(capabilityCliService.setAutoUpdate(1L, true)).willReturn(vo);
        given(cliSyncRunner.submitSync(any(String.class))).willReturn(null);

        mockMvc.perform(put("/api/v1/capability/cli/1/auto-update")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"autoUpdate\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autoUpdate").value(true));
        mockMvc.perform(post("/api/v1/capability/cli/sync-now"))
                .andExpect(status().isOk());

        verify(capabilityCliService).setAutoUpdate(eq(1L), eq(true));
        verify(cliSyncRunner).submitSync(eq("MANUAL"));
    }
}
