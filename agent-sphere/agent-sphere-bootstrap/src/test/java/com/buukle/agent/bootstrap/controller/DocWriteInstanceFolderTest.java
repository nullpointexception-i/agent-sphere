package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.docwrite.dtvo.dto.DocReadExecuteContext;
import com.buukle.agent.capability.builtin.tool.docwrite.dtvo.dto.DocWriteExecuteContext;
import com.buukle.agent.capability.builtin.tool.docwrite.dtvo.vo.DocWriteResultVO;
import com.buukle.agent.capability.builtin.tool.docwrite.tool.CapabilityBuiltinToolDocOperation;
import com.buukle.agent.capability.builtin.tool.docwrite.tool.CapabilityBuiltinToolDocRead;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import com.buukle.agent.instance.dtvo.vo.DocumentVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.DocumentSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DocWriteInstanceFolderTest {

    @Test
    void createWritesSessionInstanceIdAndCreator() {
        DocumentSpi documentSpi = mock(DocumentSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        when(documentSpi.create(any(DocumentVO.class))).thenReturn(500L);
        SessionVO session = new SessionVO();
        session.setId(11L);
        session.setAgentInstanceId(21L);
        session.setCreatedBy("alice");
        when(sessionSpi.getSession(11L)).thenReturn(session);

        CapabilityBuiltinToolDocOperation operation = new CapabilityBuiltinToolDocOperation(documentSpi, sessionSpi);
        DocWriteExecuteContext ctx = new DocWriteExecuteContext();
        ctx.setAction("create");
        ctx.setSessionId(11L);
        ctx.setTitle("note.md");
        ctx.setContent("body");

        ExecuteResult result = operation.execute(ctx);

        assertTrue(result instanceof DocWriteResultVO);
        assertNotNull(((DocWriteResultVO) result).getDocumentId());
        ArgumentCaptor<DocumentVO> captor = ArgumentCaptor.forClass(DocumentVO.class);
        verify(documentSpi).create(captor.capture());
        assertEquals(11L, captor.getValue().getSessionId());
        assertEquals(21L, captor.getValue().getInstanceId());
        assertEquals("alice", captor.getValue().getCreatedBy());
    }

    @Test
    void createDoesNotPersistZeroInstanceIdWhenSessionLookupFails() {
        DocumentSpi documentSpi = mock(DocumentSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        when(sessionSpi.getSession(11L)).thenThrow(new IllegalStateException("session closed"));
        when(documentSpi.create(any(DocumentVO.class))).thenReturn(501L);

        CapabilityBuiltinToolDocOperation operation = new CapabilityBuiltinToolDocOperation(documentSpi, sessionSpi);
        DocWriteExecuteContext ctx = new DocWriteExecuteContext();
        ctx.setAction("create");
        ctx.setSessionId(11L);
        ctx.setTitle("note.md");
        ctx.setContent("body");

        operation.execute(ctx);

        ArgumentCaptor<DocumentVO> captor = ArgumentCaptor.forClass(DocumentVO.class);
        verify(documentSpi).create(captor.capture());
        assertNull(captor.getValue().getInstanceId());
        assertNull(captor.getValue().getCreatedBy());
    }

    @Test
    void readListReturnsEmptyWhenSessionHasNoInstance() {
        DocumentSpi documentSpi = mock(DocumentSpi.class);
        SessionSpi sessionSpi = mock(SessionSpi.class);
        when(sessionSpi.getSession(11L)).thenReturn(null);

        CapabilityBuiltinToolDocRead read = new CapabilityBuiltinToolDocRead(documentSpi, sessionSpi);
        DocReadExecuteContext ctx = new DocReadExecuteContext();
        ctx.setAction("list");
        ctx.setSessionId(11L);

        ExecuteResult result = read.execute(ctx);

        assertTrue(result instanceof DocWriteResultVO);
        DocWriteResultVO listResult = (DocWriteResultVO) result;
        assertEquals(0, listResult.getTotal());
        assertTrue(listResult.getDocuments() == null || listResult.getDocuments().isEmpty());
        verify(documentSpi, never()).listByInstanceAndCreator(any(), any(), anyInt(), anyInt());
        verify(documentSpi, never()).countByInstanceAndCreator(anyLong(), anyString());
    }
}
