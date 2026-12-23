package com.buukle.agent.instance.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.domain.AgentDocument;
import com.buukle.agent.instance.domain.AgentDocumentComment;
import com.buukle.agent.instance.domain.AgentDocumentFolder;
import com.buukle.agent.instance.dtvo.dto.CreateDocumentCommentDTO;
import com.buukle.agent.instance.dtvo.dto.CreateDocumentFolderDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateDocumentCommentDTO;
import com.buukle.agent.instance.dtvo.vo.DocumentCommentVO;
import com.buukle.agent.instance.dtvo.vo.DocumentSummaryVO;
import com.buukle.agent.instance.dtvo.vo.DocumentVO;
import com.buukle.agent.instance.repository.AgentDocumentCommentMapper;
import com.buukle.agent.instance.repository.AgentDocumentFolderMapper;
import com.buukle.agent.instance.repository.AgentDocumentMapper;
import com.buukle.agent.instance.repository.DocumentCommentCount;
import com.buukle.agent.instance.service.impl.DocumentServiceImpl;
import com.buukle.agent.instance.spi.InstanceSpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collection;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentServiceImplTest {

    @Mock
    AgentDocumentMapper mapper;
    @Mock
    AgentDocumentFolderMapper folderMapper;
    @Mock
    AgentDocumentCommentMapper commentMapper;
    @Mock
    InstanceSpi instanceSpi;

    @BeforeAll
    static void initMpTableInfo() {
        MybatisConfiguration configuration = new MybatisConfiguration();
        for (Class<?> entity : new Class<?>[] {
                AgentDocument.class, AgentDocumentFolder.class, AgentDocumentComment.class}) {
            TableInfoHelper.initTableInfo(
                    new MapperBuilderAssistant(configuration, ""), entity);
        }
    }

    @AfterEach
    void clearContext() {
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }

    @Test
    void listMineReturnsOnlyCurrentUserDocuments() {
        DocumentServiceImpl service = service();
        AgentDocument document = document(10L, "quarterly.md", "elvin");
        when(mapper.selectPage(any(Page.class), any(Wrapper.class)))
                .thenReturn(page(document));
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of());

        PageResult<DocumentSummaryVO> result = service.listMine("elvin", null, null, 1, 20);

        assertEquals(1, result.getRecords().size());
        DocumentSummaryVO summary = result.getRecords().get(0);
        assertEquals("quarterly.md", summary.getTitle());
        assertEquals("elvin", summary.getCreatedBy());
        assertEquals(9, summary.getContentLength());
        assertEquals("# quarter", summary.getPreview());
    }

    @Test
    void listTeamRunsUnderTenantOnlyScopeAndRestoresIt() {
        DocumentServiceImpl service = service();
        TenantScope saved = new TenantScope(
                1L, "elvin", 9L, Set.of(9L), true, Set.of(9L));
        TenantScopeHolder.start(saved);
        when(mapper.selectPage(any(Page.class), any(Wrapper.class))).thenAnswer(invocation -> {
            TenantScope active = TenantScopeHolder.get();
            assertEquals(9L, active.currentTenantId());
            assertFalse(active.selfOnly(), "team query must not apply created_by isolation");
            return page(document(11L, "team.md", "testx0002"));
        });
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of());

        PageResult<DocumentSummaryVO> result = service.listTeam("elvin", 9L, null, 1, 20);

        assertEquals(1, result.getRecords().size());
        assertTrue(TenantScopeHolder.get().selfOnly(), "previous scope must be restored");
        assertEquals("elvin", TenantScopeHolder.get().username());
    }

    @Test
    void nonAdminRequestingSharedScopeGetsPrivateDocument() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        DocumentVO vo = new DocumentVO();
        vo.setTitle("private.md");
        vo.setContent("body");
        vo.setCreatedBy("elvin");
        vo.setOwnerScope("ENTERPRISE");
        given(mapper.insert(any(AgentDocument.class))).willAnswer(invocation -> {
            AgentDocument entity = invocation.getArgument(0);
            entity.setId(88L);
            return 1;
        });

        service.create(vo);

        ArgumentCaptor<AgentDocument> captor = ArgumentCaptor.forClass(AgentDocument.class);
        verify(mapper).insert(captor.capture());
        assertEquals("USER", captor.getValue().getOwnerScope());
    }

    @Test
    void enterpriseAdminCanCreateEnterpriseSharedDocument() {
        DocumentServiceImpl service = service();
        TenantScopeHolder.start(new TenantScope(
                1L, "enterprise-admin", 2L, Set.of(2L), false, Set.of(2L), true,
                TenantKind.ENTERPRISE, 2L, "/1/2/", 1));
        AuthContext.setUsername("enterprise-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        DocumentVO vo = new DocumentVO();
        vo.setTitle("handbook.md");
        vo.setContent("body");
        vo.setCreatedBy("enterprise-admin");
        vo.setOwnerScope("ENTERPRISE");
        given(mapper.insert(any(AgentDocument.class))).willAnswer(invocation -> {
            AgentDocument entity = invocation.getArgument(0);
            entity.setId(89L);
            return 1;
        });

        service.create(vo);

        ArgumentCaptor<AgentDocument> captor = ArgumentCaptor.forClass(AgentDocument.class);
        verify(mapper).insert(captor.capture());
        assertEquals("ENTERPRISE", captor.getValue().getOwnerScope());
    }

    @Test
    void orgMemberCanListInheritedEnterpriseSharedDocuments() {
        DocumentServiceImpl service = service();
        TenantScope saved = new TenantScope(
                7L, "org-member", 10L, Set.of(10L), true, Set.of(10L), true,
                TenantKind.ORGANIZATION, 2L, "/1/2/10/", 2);
        TenantScopeHolder.start(saved);
        when(mapper.selectPage(any(Page.class), any(Wrapper.class))).thenAnswer(invocation -> {
            TenantScope active = TenantScopeHolder.get();
            assertFalse(active.selfOnly());
            assertTrue(active.visibleTenantIds().containsAll(Set.of(1L, 2L, 10L)));
            AgentDocument shared = document(12L, "handbook.md", "enterprise-admin");
            shared.setOwnerScope("ENTERPRISE");
            return page(shared);
        });
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of());

        PageResult<DocumentSummaryVO> result = service.listTeam(
                "org-member", 10L, null, 1, 20);

        assertEquals(1, result.getRecords().size());
        assertTrue(TenantScopeHolder.get().selfOnly());
    }

    @Test
    void nonOwnerCannotReadAnotherUsersPrivateDocument() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        TenantContext.set(9L);
        AgentDocument privateDoc = document(20L, "private.md", "other");
        privateDoc.setOwnerScope("USER");
        when(mapper.selectById(20L)).thenReturn(privateDoc);

        assertEquals(null, service.getById(20L));
    }

    @Test
    void nonOwnerCannotShareTeamDocument() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        AgentDocument sharedDoc = document(21L, "team.md", "enterprise-admin");
        sharedDoc.setOwnerScope("ENTERPRISE");
        when(mapper.selectById(21L)).thenReturn(sharedDoc);

        assertThrows(BizException.class, () -> service.createShareToken(21L));
    }

    @Test
    void getByIdReadsAcrossTenantAndRestoresScope() {
        DocumentServiceImpl service = service();
        TenantScope saved = new TenantScope(
                1L, "elvin", 9L, Set.of(9L), true, Set.of(9L));
        TenantScopeHolder.start(saved);
        TenantContext.set(9L);
        AuthContext.setUsername("elvin");
        when(mapper.selectById(10L)).thenAnswer(invocation -> {
            assertFalse(TenantScopeHolder.get().selfOnly(),
                    "wiki page detail must be tenant-scoped");
            return document(10L, "team.md", "testx0002");
        });

        assertNotNull(service.getById(10L));
        assertTrue(TenantScopeHolder.get().selfOnly(), "previous scope must be restored");
    }

    @Test
    void nonOwnerCannotUpdateTeamDocument() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        AuthContext.setSuperAdmin(false);
        when(mapper.selectById(10L)).thenReturn(document(10L, "team.md", "testx0002"));

        assertThrows(BizException.class,
                () -> service.update(10L, "changed", "body"));
    }

    @Test
    void ownerCanUpdateOwnDocument() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        AuthContext.setSuperAdmin(false);
        when(mapper.selectById(10L)).thenReturn(document(10L, "mine.md", "elvin"));

        service.update(10L, "changed", "body");
    }

    @Test
    void duplicateFolderNameIsRejected() {
        DocumentServiceImpl service = service();
        AuthContext.setUserId(1L);
        given(folderMapper.selectCount(any())).willReturn(1L);
        CreateDocumentFolderDTO dto = new CreateDocumentFolderDTO();
        dto.setName("合同");

        assertThrows(BizException.class, () -> service.createFolder("elvin", 9L, dto));
        verify(folderMapper, never()).insert(any(AgentDocumentFolder.class));
    }

    @Test
    void teamPageCanBeCommentedByAnotherTenantMember() {
        DocumentServiceImpl service = service();
        AuthContext.setUserId(2L);
        AuthContext.setUsername("elvin");
        AuthContext.setDisplayName("Elvin");
        TenantContext.set(9L);
        when(mapper.selectById(10L)).thenReturn(document(10L, "team.md", "testx0002"));
        given(commentMapper.insert(any(AgentDocumentComment.class))).willAnswer(invocation -> {
            AgentDocumentComment comment = invocation.getArgument(0);
            comment.setId(99L);
            return 1;
        });
        CreateDocumentCommentDTO dto = new CreateDocumentCommentDTO();
        dto.setContent("这个字段要加校验");

        DocumentCommentVO comment = service.createComment(10L, dto);

        assertEquals(99L, comment.getId());
        assertEquals("Elvin", comment.getAuthorName());
        assertTrue(comment.isMine());
        assertFalse(comment.isCanModerate());
    }

    @Test
    void nonAuthorCannotEditComment() {
        DocumentServiceImpl service = service();
        AuthContext.setUserId(2L);
        AuthContext.setUsername("elvin");
        AgentDocumentComment comment = comment(5L, 10L, "testx0002");
        when(commentMapper.selectById(5L)).thenReturn(comment);
        UpdateDocumentCommentDTO dto = new UpdateDocumentCommentDTO();
        dto.setContent("changed");

        assertThrows(BizException.class, () -> service.updateComment(5L, dto));
    }

    @Test
    void resolvingRequiresPageOwnerOrAdmin() {
        DocumentServiceImpl service = service();
        AuthContext.setUserId(2L);
        AuthContext.setUsername("elvin");
        TenantContext.set(9L);
        AgentDocumentComment comment = comment(5L, 10L, "testx0002");
        when(commentMapper.selectById(5L)).thenReturn(comment);
        when(mapper.selectById(10L)).thenReturn(document(10L, "team.md", "testx0002"));

        assertThrows(BizException.class, () -> service.setCommentResolved(5L, true));
    }

    @Test
    void pageByInstanceAndCreator_filtersByInstanceCreatorKeywordAndClampsPage() {
        DocumentServiceImpl service = service();
        AgentDocument document = document(10L, "report.md", "elvin");
        document.setInstanceId(42L);
        Page<AgentDocument> page = new Page<>(1, 100, 1);
        page.setRecords(List.of(document));
        when(mapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(page);
        DocumentCommentCount count = new DocumentCommentCount();
        count.setDocumentId(10L);
        count.setCommentCount(3L);
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of(count));

        PageResult<DocumentSummaryVO> result = service.pageByInstanceAndCreator(
                42L, "elvin", "report", 0, 500);

        assertEquals(1, result.getRecords().size());
        assertEquals(3L, result.getRecords().get(0).getCommentCount());
        assertEquals(1L, result.getPage());
        assertEquals(100L, result.getPageSize());

        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        assertTrue(sql.contains("instance_id"));
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("title"));
        assertTrue(sql.contains("content"));
        assertTrue(sql.toLowerCase().contains("order by"));
        assertTrue(sql.toLowerCase().contains("updated_at"));
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(params.contains(42L));
        assertTrue(params.contains("elvin"));
        assertTrue(params.contains("%report%"));
    }

    @Test
    void pageByInstanceAndCreator_requiresInstanceAndCreator() {
        DocumentServiceImpl service = service();

        BizException missingInstance = assertThrows(BizException.class,
                () -> service.pageByInstanceAndCreator(null, "elvin", null, 1, 20));
        assertThrows(BizException.class,
                () -> service.pageByInstanceAndCreator(42L, " ", null, 1, 20));
        assertNotNull(missingInstance.getErrorCode());
    }

    @Test
    void pageBySession_nonAdminRestrictsToCreatorOrSharedScope() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("elvin");
        AuthContext.setSuperAdmin(false);
        Page<AgentDocument> page = new Page<>(1, 100, 1);
        page.setRecords(List.of(document(11L, "session.md", "elvin")));
        when(mapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(page);
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of());

        PageResult<DocumentSummaryVO> result = service.pageBySession(
                77L, "elvin", "notes", 0, 500);

        assertEquals(1, result.getRecords().size());
        assertEquals(1L, result.getPage());
        assertEquals(100L, result.getPageSize());

        ArgumentCaptor<Page> pageCaptor = ArgumentCaptor.forClass(Page.class);
        ArgumentCaptor<Wrapper> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mapper).selectPage(pageCaptor.capture(), wrapperCaptor.capture());
        assertEquals(1L, pageCaptor.getValue().getCurrent());
        assertEquals(100L, pageCaptor.getValue().getSize());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        assertTrue(sql.contains("session_id"));
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("title"));
        assertTrue(sql.contains("content"));
        assertTrue(sql.toLowerCase().contains("order by"));
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(params.contains(77L));
        assertTrue(params.contains("elvin"));
        assertTrue(params.contains("%notes%"));
        String renderedParams = params.toString();
        for (String scope : ResourceScope.sharedScopes()) {
            assertTrue(renderedParams.contains(scope), "missing shared scope " + scope);
        }
    }

    @Test
    void pageBySession_superAdminSeesAllDocumentsInSession() {
        DocumentServiceImpl service = service();
        AuthContext.setUsername("root");
        AuthContext.setSuperAdmin(true);
        Page<AgentDocument> page = new Page<>(1, 20, 1);
        page.setRecords(List.of(document(12L, "session.md", "someone-else")));
        when(mapper.selectPage(any(Page.class), any(Wrapper.class))).thenReturn(page);
        given(commentMapper.countByDocumentIds(any())).willReturn(List.of());

        PageResult<DocumentSummaryVO> result = service.pageBySession(77L, "root", null, 1, 20);

        assertEquals(1, result.getRecords().size());

        ArgumentCaptor<Wrapper> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mapper).selectPage(any(Page.class), wrapperCaptor.capture());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        assertTrue(sql.contains("session_id"));
        assertFalse(sql.contains("created_by"));
        assertFalse(sql.contains("owner_scope"));
        Collection<Object> params = ((AbstractWrapper<?, ?, ?>) wrapperCaptor.getValue())
                .getParamNameValuePairs().values();
        assertTrue(params.contains(77L));
        assertFalse(params.contains("root"));
    }

    @Test
    void pageBySession_requiresSessionAndUsername() {
        DocumentServiceImpl service = service();

        BizException missingSession = assertThrows(BizException.class,
                () -> service.pageBySession(null, "elvin", null, 1, 20));
        assertThrows(BizException.class,
                () -> service.pageBySession(77L, " ", null, 1, 20));
        assertNotNull(missingSession.getErrorCode());
    }

    private DocumentServiceImpl service() {
        return new DocumentServiceImpl(mapper, folderMapper, commentMapper, instanceSpi);
    }

    private static Page<AgentDocument> page(AgentDocument document) {
        Page<AgentDocument> page = new Page<>(1, 20);
        page.setRecords(List.of(document));
        page.setTotal(1);
        return page;
    }

    private static AgentDocument document(Long id, String title, String createdBy) {
        AgentDocument document = new AgentDocument();
        document.setId(id);
        document.setTitle(title);
        document.setCreatedBy(createdBy);
        document.setContent("# quarter");
        document.setContentType("markdown");
        document.setVersion(1);
        document.setOwnerScope("TENANT");
        return document;
    }

    private static AgentDocumentComment comment(Long id, Long documentId, String createdBy) {
        AgentDocumentComment comment = new AgentDocumentComment();
        comment.setId(id);
        comment.setDocumentId(documentId);
        comment.setCreatedBy(createdBy);
        comment.setAuthorName(createdBy);
        comment.setContent("comment");
        comment.setStatus("OPEN");
        return comment;
    }
}
