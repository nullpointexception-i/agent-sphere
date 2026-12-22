package com.buukle.agent.device.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.device.domain.AgentDeviceBrowserBookmark;
import com.buukle.agent.device.domain.AgentDeviceBrowserHistory;
import com.buukle.agent.device.dtvo.dto.BrowserBookmarkSaveDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryBatchUploadDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryUploadEntryDTO;
import com.buukle.agent.device.dtvo.enums.BrowserDataStatus;
import com.buukle.agent.device.dtvo.vo.BrowserBookmarkVO;
import com.buukle.agent.device.dtvo.vo.BrowserHistoryBatchResultVO;
import com.buukle.agent.device.repository.AgentDeviceBrowserBookmarkMapper;
import com.buukle.agent.device.repository.AgentDeviceBrowserHistoryMapper;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.impl.DeviceBrowserDataServiceImpl;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Validation, URL normalization and ownership scoping of server-side desktop browser data. */
@ExtendWith(MockitoExtension.class)
class DeviceBrowserDataServiceImplTest {

    @Mock
    AgentDeviceBrowserHistoryMapper historyMapper;
    @Mock
    AgentDeviceBrowserBookmarkMapper bookmarkMapper;
    @Mock
    AgentDeviceConnectionMapper connectionMapper;

    DeviceBrowserDataServiceImpl service;

    @BeforeAll
    static void initMybatisLambdaCache() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), "fixture"),
                AgentDeviceBrowserHistory.class);
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), "fixture"),
                AgentDeviceBrowserBookmark.class);
    }

    @BeforeEach
    void setUp() {
        service = new DeviceBrowserDataServiceImpl(historyMapper, bookmarkMapper, connectionMapper);
        AuthContext.setUserId(7L);
        AuthContext.setUsername("alice");
        TenantContext.set(2L);
    }

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
    }

    @Test
    void uploadHistory_skipsInvalidEntriesAndNormalizesUrl() {
        long now = System.currentTimeMillis();
        BrowserHistoryUploadEntryDTO valid = entry("c1", "HTTPS://user:pass@Example.COM:443/path",
                "T".repeat(600), "data:image/png;base64," + "x".repeat(20_000), now);
        BrowserHistoryUploadEntryDTO tooLongId = entry("x".repeat(80), "https://example.com/long", "t", null, now);
        BrowserHistoryUploadEntryDTO badTime = entry("c3", "https://example.com/time", "t", null, -5L);
        BrowserHistoryUploadEntryDTO badUrl = entry("c4", "javascript:alert(1)", "t", null, now);
        BrowserHistoryBatchUploadDTO dto = new BrowserHistoryBatchUploadDTO();
        dto.setEntries(new ArrayList<>(Arrays.asList(valid, tooLongId, badTime, badUrl, null)));
        when(historyMapper.selectOne(any())).thenReturn(null);
        when(historyMapper.insert(any(AgentDeviceBrowserHistory.class))).thenReturn(1);

        BrowserHistoryBatchResultVO result = service.uploadHistory(null, dto);

        assertEquals(1, result.getAccepted());
        assertTrue(result.getSkipped().contains("c3"));
        assertTrue(result.getSkipped().contains("c4"));
        assertTrue(result.getSkipped().contains("x".repeat(64)));
        ArgumentCaptor<AgentDeviceBrowserHistory> captor =
                ArgumentCaptor.forClass(AgentDeviceBrowserHistory.class);
        verify(historyMapper).insert(captor.capture());
        AgentDeviceBrowserHistory row = captor.getValue();
        assertEquals("https://example.com/path", row.getUrl());
        assertEquals(500, row.getTitle().length());
        assertNull(row.getFaviconUrl());
        assertEquals(7L, row.getOwnerUserId());
        assertEquals(2L, row.getTenantId());
        assertEquals("USER", row.getVisitedBy());
        assertEquals(BrowserDataStatus.ACTIVE.name(), row.getStatus());
    }

    @Test
    void uploadHistory_preservesAgentVisitor() {
        long now = System.currentTimeMillis();
        BrowserHistoryUploadEntryDTO valid = entry("c-agent", "https://example.com/agent",
                "Agent page", null, now);
        valid.setVisitedBy("AGENT");
        BrowserHistoryBatchUploadDTO dto = new BrowserHistoryBatchUploadDTO();
        dto.setEntries(new ArrayList<>(java.util.List.of(valid)));
        when(historyMapper.selectOne(any())).thenReturn(null);
        when(historyMapper.insert(any(AgentDeviceBrowserHistory.class))).thenReturn(1);

        service.uploadHistory(null, dto);

        ArgumentCaptor<AgentDeviceBrowserHistory> captor =
                ArgumentCaptor.forClass(AgentDeviceBrowserHistory.class);
        verify(historyMapper).insert(captor.capture());
        assertEquals("AGENT", captor.getValue().getVisitedBy());
    }

    @Test
    void saveBookmark_stripsCredentialsAndCapsFields() {
        when(bookmarkMapper.selectOne(any())).thenReturn(null);
        when(bookmarkMapper.insert(any(AgentDeviceBrowserBookmark.class))).thenReturn(1);
        BrowserBookmarkSaveDTO dto = new BrowserBookmarkSaveDTO();
        dto.setClientBookmarkId("b1");
        dto.setUrl("https://user:secret@Example.com:443");
        dto.setTitle("Example");
        dto.setFaviconUrl("data:image/png;base64," + "y".repeat(20_000));

        BrowserBookmarkVO vo = service.saveBookmark(null, dto);

        assertEquals("b1", vo.getClientBookmarkId());
        ArgumentCaptor<AgentDeviceBrowserBookmark> captor =
                ArgumentCaptor.forClass(AgentDeviceBrowserBookmark.class);
        verify(bookmarkMapper).insert(captor.capture());
        AgentDeviceBrowserBookmark row = captor.getValue();
        assertEquals("https://example.com/", row.getUrl());
        assertNull(row.getFaviconUrl());
        assertEquals(7L, row.getOwnerUserId());
        assertEquals(2L, row.getTenantId());
    }

    private static BrowserHistoryUploadEntryDTO entry(String clientId, String url, String title,
                                                      String favicon, Long visitedAt) {
        BrowserHistoryUploadEntryDTO dto = new BrowserHistoryUploadEntryDTO();
        dto.setClientEntryId(clientId);
        dto.setUrl(url);
        dto.setTitle(title);
        dto.setFaviconUrl(favicon);
        dto.setVisitedAt(visitedAt);
        return dto;
    }
}
