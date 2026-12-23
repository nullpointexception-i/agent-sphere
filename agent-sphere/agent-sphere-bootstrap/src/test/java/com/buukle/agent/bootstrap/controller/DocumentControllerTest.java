package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.controller.DocumentController;
import com.buukle.agent.instance.dtvo.vo.DocumentSummaryVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.DocumentSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.service.support.SessionAccessGuard;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class DocumentControllerTest {

    private static final String USERNAME = "elvin";

    MockMvc mockMvc;

    @Mock
    DocumentSpi documentSpi;
    @Mock
    InstanceSpi instanceSpi;
    @Mock
    SessionAccessGuard sessionAccessGuard;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(
                new DocumentController(documentSpi, instanceSpi, sessionAccessGuard)).build();
        AuthContext.setUsername(USERNAME);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
    }

    private static PageResult<DocumentSummaryVO> result() {
        DocumentSummaryVO summary = new DocumentSummaryVO();
        summary.setId(1L);
        summary.setTitle("report.md");
        return PageResult.of(List.of(summary), 1L, 2L, 10L);
    }

    @Test
    void listByInstance_validatesInstanceAndPassesCurrentUserAndFilters() throws Exception {
        given(instanceSpi.getInstance(5L)).willReturn(new InstanceVO());
        given(documentSpi.pageByInstanceAndCreator(5L, USERNAME, "plan", 2, 10))
                .willReturn(result());

        mockMvc.perform(get("/api/v1/artifacts/documents/instances/5")
                        .param("keyword", "plan")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].id").value(1L))
                .andExpect(jsonPath("$.total").value(1));

        verify(instanceSpi).getInstance(5L);
        verify(documentSpi).pageByInstanceAndCreator(5L, USERNAME, "plan", 2, 10);
    }

    @Test
    void listBySession_validatesReadableSessionAndPassesCurrentUserAndFilters() throws Exception {
        given(documentSpi.pageBySession(9L, USERNAME, "notes", 3, 15)).willReturn(result());

        mockMvc.perform(get("/api/v1/artifacts/documents/sessions/9")
                        .param("keyword", "notes")
                        .param("page", "3")
                        .param("size", "15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[0].title").value("report.md"));

        verify(sessionAccessGuard).requireReadable(9L);
        verify(documentSpi).pageBySession(9L, USERNAME, "notes", 3, 15);
    }

    @Test
    void listByInstance_whenInstanceCheckFails_doesNotQueryDocuments() {
        given(instanceSpi.getInstance(5L)).willThrow(new RuntimeException("not found"));

        try {
            mockMvc.perform(get("/api/v1/artifacts/documents/instances/5"));
        } catch (Exception ignored) {
            // Standalone MockMvc rethrows unhandled controller exceptions.
        }

        verifyNoInteractions(documentSpi);
    }
}
