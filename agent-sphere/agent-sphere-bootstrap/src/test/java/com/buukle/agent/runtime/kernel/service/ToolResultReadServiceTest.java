package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.runtime.kernel.constants.ToolResultReadErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ToolResultReadServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock
    AgentToolCallRecordSpi toolCallRecordSpi;
    @Mock
    BackgroundJobSpi backgroundJobSpi;

    @InjectMocks
    ToolResultReadService service;

    @Test
    void readsChunkBySessionAndCallId() throws Exception {
        AgentToolCallRecordVO record = new AgentToolCallRecordVO();
        record.setCallId("call-1");
        record.setToolName("builtin_5");
        record.setArtifact("x".repeat(500));
        when(toolCallRecordSpi.getBySessionAndCallId(9L, "call-1")).thenReturn(record);

        JsonNode out = JSON.readTree(service.read(9L,
                "{\"callId\":\"call-1\",\"offset\":100,\"maxChars\":200}"));

        assertEquals(200, out.path("content").asText().length());
        assertEquals(100, out.path("offset").asInt());
        assertEquals(300, out.path("nextOffset").asInt());
        assertTrue(out.path("truncated").asBoolean());
        assertEquals("builtin_5", out.path("toolName").asText());
    }

    @Test
    void returnsNotFoundForUnknownCallId() throws Exception {
        when(toolCallRecordSpi.getBySessionAndCallId(9L, "missing")).thenReturn(null);
        when(backgroundJobSpi.getBySessionAndJobId(9L, "missing")).thenReturn(null);

        JsonNode out = JSON.readTree(service.read(9L, "{\"callId\":\"missing\"}"));

        assertEquals(ToolResultReadErrorCode.ARTIFACT_NOT_FOUND.code(),
                out.path("error").asText());
        assertFalse(out.has("content"));
    }

    @Test
    void readsBackgroundJobResultByJobId() throws Exception {
        BackgroundJobVO job = new BackgroundJobVO();
        job.setJobId("job-1");
        job.setToolName("builtin_5");
        job.setResultJson("{\"success\":true,\"data\":{\"screenshot\":{\"fileKey\":\"shot-1\"}}}");
        when(backgroundJobSpi.getBySessionAndJobId(9L, "job-1")).thenReturn(job);

        JsonNode out = JSON.readTree(service.read(9L, "{\"callId\":\"job-1\"}"));

        assertEquals("builtin_5", out.path("toolName").asText());
        assertTrue(out.path("content").asText().contains("shot-1"));
    }

    @Test
    void returnsJobRunningWhileJobIsRunning() throws Exception {
        BackgroundJobVO job = new BackgroundJobVO();
        job.setJobId("job-1");
        job.setToolName("builtin_5");
        job.setStatus(BackgroundJobStatus.RUNNING.name());
        when(backgroundJobSpi.getBySessionAndJobId(9L, "job-1")).thenReturn(job);

        JsonNode out = JSON.readTree(service.read(9L, "{\"callId\":\"job-1\"}"));

        assertEquals(ToolResultReadErrorCode.JOB_RUNNING.code(), out.path("error").asText());
        assertEquals(BackgroundJobStatus.RUNNING.name(), out.path("status").asText());
        assertFalse(out.has("content"));
    }

    @Test
    void mapsRunningReceiptCallIdBackToItsJob() throws Exception {
        AgentToolCallRecordVO record = new AgentToolCallRecordVO();
        record.setCallId("call-1");
        record.setToolName("builtin_5");
        record.setArtifact("{\"status\":\"running\",\"jobId\":\"job-1\"}");
        when(toolCallRecordSpi.getBySessionAndCallId(9L, "call-1")).thenReturn(record);
        when(backgroundJobSpi.getBySessionAndJobId(9L, "call-1")).thenReturn(null);
        BackgroundJobVO job = new BackgroundJobVO();
        job.setJobId("job-1");
        job.setToolName("builtin_5");
        job.setStatus(BackgroundJobStatus.RUNNING.name());
        when(backgroundJobSpi.getBySessionAndJobId(9L, "job-1")).thenReturn(job);

        JsonNode out = JSON.readTree(service.read(9L, "{\"callId\":\"call-1\"}"));

        assertEquals(ToolResultReadErrorCode.JOB_RUNNING.code(), out.path("error").asText());
        assertFalse(out.has("content"));
    }

    @Test
    void requiresCallId() throws Exception {
        JsonNode out = JSON.readTree(service.read(9L, "{}"));
        assertEquals(ToolResultReadErrorCode.CALL_ID_REQUIRED.code(),
                out.path("error").asText());
    }
}
