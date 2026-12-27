package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.domain.AgentDocument;
import com.buukle.agent.instance.domain.AgentDocumentComment;
import com.buukle.agent.instance.domain.AgentDocumentFolder;
import com.buukle.agent.instance.dtvo.dto.CreateDocumentCommentDTO;
import com.buukle.agent.instance.dtvo.dto.CreateDocumentFolderDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateDocumentCommentDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateDocumentFolderDTO;
import com.buukle.agent.instance.dtvo.vo.DocumentCommentVO;
import com.buukle.agent.instance.dtvo.vo.DocumentFolderVO;
import com.buukle.agent.instance.dtvo.vo.DocumentSummaryVO;
import com.buukle.agent.instance.dtvo.vo.DocumentVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.repository.AgentDocumentCommentMapper;
import com.buukle.agent.instance.repository.AgentDocumentFolderMapper;
import com.buukle.agent.instance.repository.AgentDocumentMapper;
import com.buukle.agent.instance.repository.DocumentCommentCount;
import com.buukle.agent.instance.spi.DocumentSpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class DocumentServiceImpl implements DocumentSpi {

    private static final int PREVIEW_CHARS = 240;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_FOLDER_DEPTH = 8;
    private static final String INSTANCE_ROOT_NAME = "分身文档";
    private static final String SYSTEM_KEY_INSTANCE_ROOT = "INSTANCE_ROOT";
    private static final String FOLDER_STATUS_ACTIVE = "ACTIVE";
    private static final String COMMENT_STATUS_OPEN = "OPEN";
    private static final String COMMENT_STATUS_RESOLVED = "RESOLVED";
    private static final String DELETE_MODE_PURGE = "purge";
    private static final long UNFILED_FOLDER_ID = 0L;

    private final AgentDocumentMapper mapper;
    private final AgentDocumentFolderMapper folderMapper;
    private final AgentDocumentCommentMapper commentMapper;
    private final InstanceSpi instanceSpi;
    private final SessionSpi sessionSpi;
    private final UserSpi userSpi;

    @Override
    @Transactional
    public Long create(DocumentVO vo) {
        AutoFolderContext context = resolveAutoFolderContext(vo);
        AgentDocument entity = toEntity(vo);
        if (context != null) {
            if (entity.getInstanceId() == null || entity.getInstanceId() <= 0) {
                entity.setInstanceId(context.instanceId());
            }
            if (entity.getCreatedBy() == null || entity.getCreatedBy().isBlank()) {
                entity.setCreatedBy(context.username());
            }
            entity.setTenantId(context.tenantId());
        }
        entity.setVersion(1);
        entity.setOwnerScope(resolveOwnerScope(vo.getOwnerScope()));
        if (entity.getFolderId() == null) {
            if (context != null) {
                entity.setFolderId(ensureInstanceFolder(context));
            } else {
                log.warn("Document auto-folder skipped: unresolved placement, sessionId={}, instanceId={}, createdBy={}",
                        vo.getSessionId(), vo.getInstanceId(), vo.getCreatedBy());
            }
        }
        mapper.insert(entity);
        return entity.getId();
    }

    /**
     * Resolves the document's instance-folder owner from durable rows (session/instance/user) instead of
     * relying on a complete request-scoped AuthContext. Background/virtual threads often carry only a username.
     */
    private AutoFolderContext resolveAutoFolderContext(DocumentVO vo) {
        SessionVO session = loadSessionForFolder(vo.getSessionId());
        Long instanceId = positiveId(vo.getInstanceId());
        if (instanceId == null && session != null) {
            instanceId = positiveId(session.getAgentInstanceId());
        }
        if (instanceId == null) {
            return null;
        }
        String username = firstNonBlank(vo.getCreatedBy(),
                session != null ? session.getCreatedBy() : null,
                AuthContext.getUsername());
        if (username == null) {
            return null;
        }
        Long ownerUserId = resolveOwnerUserId(username);
        if (ownerUserId == null) {
            return null;
        }
        Long tenantId = session != null ? session.getTenantId() : null;
        if (tenantId == null) {
            InstanceVO instance = loadInstanceForFolder(instanceId);
            if (instance != null) {
                tenantId = instance.getTenantId();
            }
        }
        if (tenantId == null) {
            tenantId = TenantContext.get();
        }
        if (tenantId == null) {
            tenantId = TenantScopeHolder.currentTenantId();
        }
        if (tenantId == null) {
            return null;
        }
        return new AutoFolderContext(instanceId, ownerUserId, tenantId, username);
    }

    private SessionVO loadSessionForFolder(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        try {
            return sessionSpi.getSessionShared(sessionId);
        } catch (RuntimeException e) {
            log.warn("Failed to load session {} for document auto-folder: {}", sessionId, e.getMessage());
            return null;
        }
    }

    private InstanceVO loadInstanceForFolder(Long instanceId) {
        try {
            return instanceSpi.getInstanceShared(instanceId);
        } catch (RuntimeException e) {
            log.debug("Failed to load instance {} for document auto-folder: {}", instanceId, e.getMessage());
            return null;
        }
    }

    private Long resolveOwnerUserId(String username) {
        if (Objects.equals(username, AuthContext.getUsername()) && AuthContext.getUserId() != null) {
            return AuthContext.getUserId();
        }
        try {
            return userSpi.findUserIdByUsername(username);
        } catch (RuntimeException e) {
            log.warn("Failed to resolve owner user for document auto-folder: username={}, error={}",
                    username, e.getMessage());
            return null;
        }
    }

    /** Documents land in the owning Instance's folder under "分身文档", regardless of businessType/role. */
    private Long ensureInstanceFolder(AutoFolderContext context) {
        Long userId = context.ownerUserId();
        Long tenantId = context.tenantId();
        Long instanceId = context.instanceId();
        String username = context.username();
        AgentDocumentFolder root = ensureInstanceRoot(userId, tenantId, username);
        if (root == null) {
            return null;
        }
        AgentDocumentFolder folder = findInstanceFolder(userId, instanceId, tenantId);
        if (folder != null) {
            return folder.getId();
        }
        folderMapper.insertInstanceFolder(tenantId, userId, root.getId(),
                instanceName(instanceId), instanceId, username);
        AgentDocumentFolder created = findInstanceFolder(userId, instanceId, tenantId);
        if (created == null) {
            log.warn("Instance folder was not visible after creation: ownerUserId={}, instanceId={}",
                    userId, instanceId);
            return null;
        }
        return created.getId();
    }

    private AgentDocumentFolder ensureInstanceRoot(Long userId, Long tenantId, String username) {
        AgentDocumentFolder root = findRoot(userId, tenantId);
        if (root != null) {
            return root;
        }
        folderMapper.insertInstanceRoot(tenantId, userId, INSTANCE_ROOT_NAME, username);
        AgentDocumentFolder created = findRoot(userId, tenantId);
        if (created == null) {
            log.warn("Instance root folder was not visible after creation: ownerUserId={}", userId);
        }
        return created;
    }

    private AgentDocumentFolder findInstanceFolder(Long userId, Long instanceId, Long tenantId) {
        return folderMapper.selectOne(
                new LambdaQueryWrapper<AgentDocumentFolder>()
                        .eq(AgentDocumentFolder::getOwnerUserId, userId)
                        .eq(tenantId != null, AgentDocumentFolder::getTenantId, tenantId)
                        .eq(AgentDocumentFolder::getInstanceId, instanceId)
                        .last("LIMIT 1"));
    }

    private String instanceName(Long instanceId) {
        try {
            KeyedList<Long, String> names = instanceSpi.instanceNames(List.of(instanceId));
            String name = names != null ? names.get(instanceId) : null;
            if (name != null && !name.isBlank()) {
                return name;
            }
        } catch (RuntimeException e) {
            log.debug("Failed to load instance name for folder {}: {}", instanceId, e.getMessage());
        }
        return "实例 " + instanceId;
    }

    private AgentDocumentFolder findRoot(Long userId, Long tenantId) {
        return folderMapper.selectOne(new LambdaQueryWrapper<AgentDocumentFolder>()
                .eq(AgentDocumentFolder::getOwnerUserId, userId)
                .eq(tenantId != null, AgentDocumentFolder::getTenantId, tenantId)
                .eq(AgentDocumentFolder::getSystemKey, SYSTEM_KEY_INSTANCE_ROOT)
                .last("LIMIT 1"));
    }

    private static Long positiveId(Long id) {
        return id != null && id > 0 ? id : null;
    }

    private static String firstNonBlank(String... values) {
        if (values == null) {
            return null;
        }
        for (String value : values) {
            String trimmed = trimToNull(value);
            if (trimmed != null) {
                return trimmed;
            }
        }
        return null;
    }

    private record AutoFolderContext(Long instanceId, Long ownerUserId, Long tenantId, String username) {
    }

    @Override
    public DocumentVO getById(Long id) {
        TenantScope saved = TenantScopeHolder.get();
        String username = AuthContext.getUsername();
        Long tenantId = TenantContext.get();
        try {
            // Shared wiki pages are readable across the inherited organization scope.
            TenantScope current = TenantScopeHolder.currentOrFallback();
            if (current != null) {
                TenantScopeHolder.start(ResourceScopeContext.widenForSharedRead(current));
            } else if (username != null && !username.isBlank() && tenantId != null) {
                TenantScopeHolder.start(TenantScope.tenantOnly(tenantId, username));
            }
            AgentDocument entity = mapper.selectById(id);
            if (entity == null || !isReadable(entity)) {
                return null;
            }
            return toVo(entity);
        } finally {
            restoreScope(saved);
        }
    }

    private boolean isReadable(AgentDocument entity) {
        String scope = ResourceScope.normalize(entity.getOwnerScope());
        if (ResourceScope.isShared(scope) || AuthContext.isSuperAdmin()) {
            return true;
        }
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            return true;
        }
        return Objects.equals(username, entity.getCreatedBy());
    }

    @Override
    public List<DocumentVO> listBySession(Long sessionId, int page, int size) {
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(page, size),
                new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getSessionId, sessionId)
                        .orderByDesc(AgentDocument::getUpdatedAt)
        );
        return p.getRecords().stream().map(this::toVo).toList();
    }

    @Override
    public List<DocumentVO> listByInstanceAndCreator(Long instanceId, String createdBy, int page, int size) {
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(page, size),
                new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getInstanceId, instanceId)
                        .eq(AgentDocument::getCreatedBy, createdBy)
                        .orderByDesc(AgentDocument::getUpdatedAt)
        );
        return p.getRecords().stream().map(this::toVo).toList();
    }

    @Override
    public PageResult<DocumentSummaryVO> pageByInstanceAndCreator(Long instanceId, String createdBy,
                                                                  String keyword, int page, int size) {
        if (instanceId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "instanceId is required");
        }
        if (createdBy == null || createdBy.isBlank()) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(safePage, safeSize),
                new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getInstanceId, instanceId)
                        .eq(AgentDocument::getCreatedBy, createdBy)
                        .and(keyword != null && !keyword.isBlank(), w -> w
                                .like(AgentDocument::getTitle, keyword)
                                .or()
                                .like(AgentDocument::getContent, keyword))
                        .orderByDesc(AgentDocument::getUpdatedAt)
                        .orderByDesc(AgentDocument::getId));
        List<DocumentSummaryVO> records = p.getRecords().stream().map(this::toSummary).toList();
        fillCommentCounts(records);
        return PageResult.of(records, p.getTotal(), safePage, safeSize);
    }

    @Override
    public PageResult<DocumentSummaryVO> pageBySession(Long sessionId, String username, String keyword,
                                                       int page, int size) {
        if (sessionId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sessionId is required");
        }
        if (username == null || username.isBlank()) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        LambdaQueryWrapper<AgentDocument> query = new LambdaQueryWrapper<AgentDocument>()
                .eq(AgentDocument::getSessionId, sessionId)
                .and(keyword != null && !keyword.isBlank(), w -> w
                        .like(AgentDocument::getTitle, keyword)
                        .or()
                        .like(AgentDocument::getContent, keyword))
                .orderByDesc(AgentDocument::getUpdatedAt)
                .orderByDesc(AgentDocument::getId);
        if (!AuthContext.isSuperAdmin()) {
            query.and(w -> w.eq(AgentDocument::getCreatedBy, username)
                    .or().in(AgentDocument::getOwnerScope, ResourceScope.sharedScopes()));
        }
        Page<AgentDocument> p = mapper.selectPage(new Page<>(safePage, safeSize), query);
        List<DocumentSummaryVO> records = p.getRecords().stream().map(this::toSummary).toList();
        fillCommentCounts(records);
        return PageResult.of(records, p.getTotal(), safePage, safeSize);
    }

    @Override
    public PageResult<DocumentVO> listAll(int page, int size) {
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(page, size),
                new LambdaQueryWrapper<AgentDocument>()
                        .orderByDesc(AgentDocument::getUpdatedAt)
        );
        List<DocumentVO> records = p.getRecords().stream().map(this::toVo).toList();
        return new PageResult<>(records, p.getTotal(), page, size);
    }

    @Override
    public PageResult<DocumentSummaryVO> listMine(String username, String keyword, Long folderId,
                                                  int page, int size) {
        if (username == null || username.isBlank()) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        LambdaQueryWrapper<AgentDocument> query = new LambdaQueryWrapper<AgentDocument>()
                .eq(AgentDocument::getCreatedBy, username)
                .and(keyword != null && !keyword.isBlank(),
                        w -> w.like(AgentDocument::getTitle, keyword)
                                .or().like(AgentDocument::getContent, keyword))
                .orderByDesc(AgentDocument::getUpdatedAt);
        if (folderId != null) {
            if (folderId == UNFILED_FOLDER_ID) {
                query.isNull(AgentDocument::getFolderId);
            } else {
                query.eq(AgentDocument::getFolderId, folderId);
            }
        }
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(Math.max(1, page), Math.max(1, size)), query);
        List<DocumentSummaryVO> records = p.getRecords().stream().map(this::toSummary).toList();
        fillCommentCounts(records);
        return PageResult.of(records, p.getTotal(), page, size);
    }

    @Override
    public PageResult<DocumentSummaryVO> listTeam(String username, Long tenantId, String keyword,
                                                  int page, int size) {
        if (username == null || username.isBlank()) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        if (tenantId == null) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        TenantScope saved = TenantScopeHolder.get();
        try {
            // Team docs cover inherited shared document scopes; personal USER docs stay private.
            TenantScope current = TenantScopeHolder.currentOrFallback();
            TenantScope readScope = current != null
                    ? ResourceScopeContext.widenForSharedRead(current)
                    : TenantScope.tenantOnly(tenantId, username);
            if (readScope != null) {
                TenantScopeHolder.start(readScope);
            }
            Page<AgentDocument> p = mapper.selectPage(
                    new Page<>(Math.max(1, page), Math.max(1, size)),
                    new LambdaQueryWrapper<AgentDocument>()
                            .in(AgentDocument::getOwnerScope, ResourceScope.sharedScopes())
                            .and(w -> w.ne(AgentDocument::getCreatedBy, username)
                                    .or().isNull(AgentDocument::getCreatedBy))
                            .and(keyword != null && !keyword.isBlank(),
                                    w -> w.like(AgentDocument::getTitle, keyword)
                                            .or().like(AgentDocument::getContent, keyword))
                            .orderByDesc(AgentDocument::getUpdatedAt)
            );
            List<DocumentSummaryVO> records = p.getRecords().stream().map(this::toSummary).toList();
            fillCommentCounts(records);
            return PageResult.of(records, p.getTotal(), page, size);
        } finally {
            restoreScope(saved);
        }
    }

    @Override
    @Transactional
    public void update(Long id, String title, String content) {
        AgentDocument existing = mapper.selectById(id);
        if (existing == null) {
            return;
        }
        assertCanWrite(existing);
        AgentDocument entity = new AgentDocument();
        entity.setId(id);
        entity.setTitle(title);
        entity.setContent(content);
        entity.setVersion((existing.getVersion() == null ? 0 : existing.getVersion()) + 1);
        mapper.updateById(entity);
    }

    @Override
    @Transactional
    public void delete(Long id) {
        AgentDocument existing = mapper.selectById(id);
        if (existing == null) {
            return;
        }
        assertCanWrite(existing);
        mapper.deleteById(id);
    }

    @Override
    @Transactional
    public void batchDelete(List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return;
        }
        for (AgentDocument existing : mapper.selectBatchIds(ids)) {
            assertCanWrite(existing);
        }
        mapper.deleteBatchIds(ids);
    }

    @Override
    public long countByInstanceAndCreator(Long instanceId, String createdBy) {
        return mapper.selectCount(new LambdaQueryWrapper<AgentDocument>()
                .eq(AgentDocument::getInstanceId, instanceId)
                .eq(AgentDocument::getCreatedBy, createdBy));
    }

    @Override
    public List<DocumentVO> searchByTitle(Long instanceId, String createdBy, String keyword, int page, int size) {
        Page<AgentDocument> p = mapper.selectPage(
                new Page<>(page, size),
                new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getInstanceId, instanceId)
                        .eq(AgentDocument::getCreatedBy, createdBy)
                        .like(AgentDocument::getTitle, keyword)
                        .orderByDesc(AgentDocument::getId)
        );
        return p.getRecords().stream().map(this::toVo).toList();
    }

    @Override
    public String createShareToken(Long documentId) {
        AgentDocument doc = mapper.selectById(documentId);
        if (doc == null) return null;
        assertCanWrite(doc);
        if (doc.getShareToken() != null) return doc.getShareToken();
        String token = UUID.randomUUID().toString().replace("-", "");
        AgentDocument update = new AgentDocument();
        update.setId(documentId);
        update.setShareToken(token);
        mapper.updateById(update);
        return token;
    }

    @Override
    public DocumentVO getByShareToken(String token) {
        AgentDocument doc = mapper.selectOne(
                new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getShareToken, token));
        return doc != null ? toVo(doc) : null;
    }

    // ---------------------------------------------------------------- folders

    @Override
    public List<DocumentFolderVO> listFolders(String username, Long tenantId) {
        Long ownerId = requireOwnerId();
        Long effectiveTenantId = tenantId != null ? tenantId : TenantScopeHolder.currentTenantId();
        List<AgentDocumentFolder> folders = folderMapper.selectList(
                new LambdaQueryWrapper<AgentDocumentFolder>()
                        .eq(AgentDocumentFolder::getOwnerUserId, ownerId)
                        .eq(effectiveTenantId != null, AgentDocumentFolder::getTenantId, effectiveTenantId)
                        .orderByAsc(AgentDocumentFolder::getSortOrder)
                        .orderByAsc(AgentDocumentFolder::getId));
        Set<Long> ids = folders.stream().map(AgentDocumentFolder::getId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        KeyedList<Long, Long> counts = documentCounts(username);
        return folders.stream().map(folder -> {
            DocumentFolderVO vo = toFolderVo(folder, counts);
            // Legacy cross-tenant links are detached so the folder remains visible as a root
            // inside its own tenant instead of disappearing with its hidden parent.
            if (vo.getParentId() != null && !ids.contains(vo.getParentId())) {
                vo.setParentId(null);
            }
            return vo;
        }).toList();
    }

    @Override
    @Transactional
    public DocumentFolderVO createFolder(String username, Long tenantId, CreateDocumentFolderDTO dto) {
        Long ownerId = requireOwnerId();
        String name = normalizeFolderName(dto.getName());
        Long parentId = dto.getParentId();
        AgentDocumentFolder parent = validateParent(ownerId, parentId);
        assertFolderNameAvailable(ownerId, parentId, name, null);
        int depth = parent == null ? 1 : depthOf(parent) + 1;
        if (depth > MAX_FOLDER_DEPTH) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "folder depth must not exceed " + MAX_FOLDER_DEPTH);
        }
        AgentDocumentFolder folder = new AgentDocumentFolder();
        folder.setTenantId(tenantId != null ? tenantId : TenantScopeHolder.currentTenantId());
        folder.setOwnerUserId(ownerId);
        folder.setParentId(parentId);
        folder.setName(name);
        folder.setSortOrder(0);
        folder.setStatus(FOLDER_STATUS_ACTIVE);
        folderMapper.insert(folder);
        return toFolderVo(folder, KeyedList.empty());
    }

    @Override
    @Transactional
    public DocumentFolderVO updateFolder(String username, Long folderId, UpdateDocumentFolderDTO dto) {
        Long ownerId = requireOwnerId();
        AgentDocumentFolder folder = requireOwnedFolder(ownerId, folderId);
        assertNotSystemFolder(folder);
        String name = folder.getName();
        if (dto.getName() != null && !dto.getName().isBlank()) {
            name = normalizeFolderName(dto.getName());
        }
        Long newParentId = folder.getParentId();
        if (Boolean.TRUE.equals(dto.getMoveToRoot())) {
            newParentId = null;
        } else if (dto.getParentId() != null) {
            newParentId = dto.getParentId();
        }
        boolean moved = !Objects.equals(newParentId, folder.getParentId());
        if (moved) {
            validateParent(ownerId, newParentId);
            assertNotDescendant(ownerId, folderId, newParentId);
            int newDepth = newParentId == null ? 0 : depthOf(requireOwnedFolder(ownerId, newParentId));
            if (newDepth + subtreeHeight(ownerId, folderId) > MAX_FOLDER_DEPTH) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "folder depth must not exceed " + MAX_FOLDER_DEPTH);
            }
        }
        if (!Objects.equals(name, folder.getName()) || moved) {
            assertFolderNameAvailable(ownerId, newParentId, name, folderId);
        }
        AgentDocumentFolder update = new AgentDocumentFolder();
        update.setId(folderId);
        update.setName(name);
        if (moved) {
            update.setParentId(newParentId);
        }
        folderMapper.updateById(update);
        folder.setName(name);
        folder.setParentId(newParentId);
        return toFolderVo(folder, KeyedList.empty());
    }

    @Override
    @Transactional
    public void deleteFolder(String username, Long folderId, String mode) {
        Long ownerId = requireOwnerId();
        AgentDocumentFolder folder = requireOwnedFolder(ownerId, folderId);
        assertNotSystemFolder(folder);
        List<Long> ids = new ArrayList<>();
        collectDescendants(ownerId, folderId, ids);
        if (DELETE_MODE_PURGE.equalsIgnoreCase(mode)) {
            for (Long id : ids) {
                mapper.delete(new LambdaQueryWrapper<AgentDocument>()
                        .eq(AgentDocument::getFolderId, id));
            }
            folderMapper.deleteBatchIds(ids);
            return;
        }
        Long parentId = folder.getParentId();
        List<AgentDocumentFolder> children = folderMapper.selectList(
                new LambdaQueryWrapper<AgentDocumentFolder>()
                        .eq(AgentDocumentFolder::getOwnerUserId, ownerId)
                        .eq(AgentDocumentFolder::getParentId, folderId));
        for (AgentDocumentFolder child : children) {
            AgentDocumentFolder move = new AgentDocumentFolder();
            move.setId(child.getId());
            move.setParentId(parentId);
            folderMapper.updateById(move);
        }
        AgentDocument update = new AgentDocument();
        update.setFolderId(parentId);
        mapper.update(update, new LambdaQueryWrapper<AgentDocument>()
                .eq(AgentDocument::getFolderId, folderId));
        folderMapper.deleteById(folderId);
    }

    @Override
    @Transactional
    public void moveDocument(Long id, Long folderId) {
        AgentDocument existing = mapper.selectById(id);
        if (existing == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "document not found");
        }
        assertCanWrite(existing);
        Long ownerId = requireOwnerId();
        if (folderId != null && folderId > 0) {
            requireOwnedFolder(ownerId, folderId);
        }
        AgentDocument update = new AgentDocument();
        update.setId(id);
        update.setFolderId(folderId == null || folderId <= 0 ? null : folderId);
        mapper.updateById(update);
    }

    private Long requireOwnerId() {
        Long ownerId = AuthContext.getUserId();
        if (ownerId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return ownerId;
    }

    private AgentDocumentFolder requireOwnedFolder(Long ownerId, Long folderId) {
        AgentDocumentFolder folder = folderMapper.selectById(folderId);
        if (folder == null || !Objects.equals(folder.getOwnerUserId(), ownerId)) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "folder not found");
        }
        Long currentTenantId = TenantScopeHolder.currentTenantId();
        if (currentTenantId != null && folder.getTenantId() != null
                && !Objects.equals(currentTenantId, folder.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "folder not found");
        }
        return folder;
    }

    private AgentDocumentFolder validateParent(Long ownerId, Long parentId) {
        return parentId == null ? null : requireOwnedFolder(ownerId, parentId);
    }

    private void assertNotSystemFolder(AgentDocumentFolder folder) {
        if (folder.getSystemKey() != null) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system folder cannot be changed");
        }
    }

    private void assertFolderNameAvailable(Long ownerId, Long parentId, String name,
                                           Long excludeFolderId) {
        Long currentTenantId = TenantScopeHolder.currentTenantId();
        Long count = folderMapper.selectCount(new LambdaQueryWrapper<AgentDocumentFolder>()
                .eq(AgentDocumentFolder::getOwnerUserId, ownerId)
                .eq(currentTenantId != null, AgentDocumentFolder::getTenantId, currentTenantId)
                .eq(parentId != null, AgentDocumentFolder::getParentId, parentId)
                .isNull(parentId == null, AgentDocumentFolder::getParentId)
                .eq(AgentDocumentFolder::getName, name)
                .isNull(AgentDocumentFolder::getInstanceId)
                .isNull(AgentDocumentFolder::getSystemKey)
                .ne(excludeFolderId != null, AgentDocumentFolder::getId, excludeFolderId));
        if (count != null && count > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "folder name already exists");
        }
    }

    private int depthOf(AgentDocumentFolder folder) {
        int depth = 0;
        AgentDocumentFolder current = folder;
        Set<Long> seen = new HashSet<>();
        while (current != null && seen.add(current.getId())) {
            depth++;
            current = current.getParentId() == null ? null
                    : folderMapper.selectById(current.getParentId());
        }
        return depth;
    }

    private int subtreeHeight(Long ownerId, Long folderId) {
        List<AgentDocumentFolder> children = folderMapper.selectList(
                new LambdaQueryWrapper<AgentDocumentFolder>()
                        .eq(AgentDocumentFolder::getOwnerUserId, ownerId)
                        .eq(AgentDocumentFolder::getParentId, folderId));
        int height = 1;
        for (AgentDocumentFolder child : children) {
            height = Math.max(height, 1 + subtreeHeight(ownerId, child.getId()));
        }
        return height;
    }

    private void assertNotDescendant(Long ownerId, Long folderId, Long newParentId) {
        if (newParentId == null) return;
        if (newParentId.equals(folderId)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "folder cannot contain itself");
        }
        Long cursor = newParentId;
        Set<Long> seen = new HashSet<>();
        while (cursor != null && seen.add(cursor)) {
            if (cursor.equals(folderId)) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "folder cannot move into its own descendant");
            }
            AgentDocumentFolder node = folderMapper.selectById(cursor);
            cursor = node == null ? null : node.getParentId();
        }
    }

    private void collectDescendants(Long ownerId, Long folderId, List<Long> result) {
        result.add(folderId);
        List<AgentDocumentFolder> children = folderMapper.selectList(
                new LambdaQueryWrapper<AgentDocumentFolder>()
                        .eq(AgentDocumentFolder::getOwnerUserId, ownerId)
                        .eq(AgentDocumentFolder::getParentId, folderId));
        for (AgentDocumentFolder child : children) {
            collectDescendants(ownerId, child.getId(), result);
        }
    }

    private KeyedList<Long, Long> documentCounts(String username) {
        Map<Long, Long> counts = new HashMap<>();
        if (username == null || username.isBlank()) return KeyedList.empty();
        List<AgentDocument> documents = mapper.selectList(
                new LambdaQueryWrapper<AgentDocument>()
                        .select(AgentDocument::getFolderId)
                        .eq(AgentDocument::getCreatedBy, username)
                        .isNotNull(AgentDocument::getFolderId));
        for (AgentDocument document : documents) {
            counts.merge(document.getFolderId(), 1L, Long::sum);
        }
        List<KeyedValue<Long, Long>> entries = new java.util.ArrayList<>(counts.size());
        for (Map.Entry<Long, Long> entry : counts.entrySet()) {
            entries.add(new KeyedValue<>(entry.getKey(), entry.getValue()));
        }
        return KeyedList.fromEntries(entries);
    }

    private DocumentFolderVO toFolderVo(AgentDocumentFolder folder, KeyedList<Long, Long> counts) {
        DocumentFolderVO vo = new DocumentFolderVO();
        vo.setId(folder.getId());
        vo.setParentId(folder.getParentId());
        vo.setName(folder.getName());
        vo.setInstanceId(folder.getInstanceId());
        vo.setSystemKey(folder.getSystemKey());
        vo.setSortOrder(folder.getSortOrder());
        Long documentCount = counts.get(folder.getId());
        vo.setDocumentCount(documentCount == null ? 0L : documentCount);
        return vo;
    }

    // --------------------------------------------------------------- comments

    @Override
    public List<DocumentCommentVO> listComments(Long documentId) {
        DocumentVO document = requireReadableDocument(documentId);
        List<AgentDocumentComment> comments = commentMapper.selectList(
                new LambdaQueryWrapper<AgentDocumentComment>()
                        .eq(AgentDocumentComment::getDocumentId, documentId)
                        .orderByAsc(AgentDocumentComment::getCreatedAt)
                        .orderByAsc(AgentDocumentComment::getId));
        return comments.stream().map(comment -> toCommentVo(comment, document)).toList();
    }

    @Override
    @Transactional
    public DocumentCommentVO createComment(Long documentId, CreateDocumentCommentDTO dto) {
        DocumentVO document = requireReadableDocument(documentId);
        Long parentId = dto.getParentId();
        if (parentId != null) {
            AgentDocumentComment parent = commentMapper.selectById(parentId);
            if (parent == null || !Objects.equals(parent.getDocumentId(), documentId)) {
                throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "comment not found");
            }
            if (parent.getParentId() != null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "replies are limited to one level");
            }
        }
        AgentDocumentComment comment = new AgentDocumentComment();
        comment.setDocumentId(documentId);
        comment.setParentId(parentId);
        comment.setAuthorUserId(AuthContext.getUserId());
        comment.setAuthorName(displayName());
        comment.setCreatedBy(AuthContext.getUsername());
        comment.setUpdatedBy(AuthContext.getUsername());
        comment.setContent(dto.getContent().trim());
        comment.setQuotedText(trimToNull(dto.getQuotedText()));
        comment.setStatus(COMMENT_STATUS_OPEN);
        commentMapper.insert(comment);
        return toCommentVo(comment, document);
    }

    @Override
    @Transactional
    public DocumentCommentVO updateComment(Long commentId, UpdateDocumentCommentDTO dto) {
        AgentDocumentComment comment = requireComment(commentId);
        if (!isCommentAuthor(comment) && !AuthContext.isSuperAdmin()) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        AgentDocumentComment update = new AgentDocumentComment();
        update.setId(commentId);
        update.setContent(dto.getContent().trim());
        commentMapper.updateById(update);
        comment.setContent(dto.getContent().trim());
        return toCommentVo(comment, requireReadableDocument(comment.getDocumentId()));
    }

    @Override
    @Transactional
    public void deleteComment(Long commentId) {
        AgentDocumentComment comment = requireComment(commentId);
        DocumentVO document = requireReadableDocument(comment.getDocumentId());
        if (!isCommentAuthor(comment) && !canModerate(document)) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        commentMapper.deleteById(commentId);
    }

    @Override
    @Transactional
    public DocumentCommentVO setCommentResolved(Long commentId, boolean resolved) {
        AgentDocumentComment comment = requireComment(commentId);
        DocumentVO document = requireReadableDocument(comment.getDocumentId());
        if (!canModerate(document)) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        AgentDocumentComment update = new AgentDocumentComment();
        update.setId(commentId);
        update.setStatus(resolved ? COMMENT_STATUS_RESOLVED : COMMENT_STATUS_OPEN);
        update.setResolvedBy(resolved ? AuthContext.getUserId() : null);
        update.setResolvedAt(resolved ? LocalDateTime.now() : null);
        commentMapper.updateById(update);
        comment.setStatus(update.getStatus());
        comment.setResolvedAt(update.getResolvedAt());
        return toCommentVo(comment, document);
    }

    private DocumentVO requireReadableDocument(Long documentId) {
        DocumentVO document = getById(documentId);
        if (document == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "document not found");
        }
        return document;
    }

    private AgentDocumentComment requireComment(Long commentId) {
        AgentDocumentComment comment = commentMapper.selectById(commentId);
        if (comment == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "comment not found");
        }
        Long currentTenantId = TenantScopeHolder.currentTenantId();
        if (currentTenantId != null && comment.getTenantId() != null
                && !Objects.equals(currentTenantId, comment.getTenantId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "comment not found");
        }
        return comment;
    }

    private boolean isCommentAuthor(AgentDocumentComment comment) {
        String username = AuthContext.getUsername();
        return username != null && username.equals(comment.getCreatedBy());
    }

    private boolean canModerate(DocumentVO document) {
        if (AuthContext.isSuperAdmin()) return true;
        String username = AuthContext.getUsername();
        if (username != null && username.equals(document.getCreatedBy())) return true;
        return AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT);
    }

    private DocumentCommentVO toCommentVo(AgentDocumentComment comment, DocumentVO document) {
        DocumentCommentVO vo = new DocumentCommentVO();
        vo.setId(comment.getId());
        vo.setDocumentId(comment.getDocumentId());
        vo.setParentId(comment.getParentId());
        vo.setAuthorName(comment.getAuthorName());
        vo.setContent(comment.getContent());
        vo.setQuotedText(comment.getQuotedText());
        vo.setStatus(comment.getStatus());
        vo.setResolvedAt(comment.getResolvedAt());
        vo.setCreatedAt(comment.getCreatedAt());
        vo.setUpdatedAt(comment.getUpdatedAt());
        vo.setMine(isCommentAuthor(comment));
        vo.setCanModerate(canModerate(document));
        return vo;
    }

    // ------------------------------------------------------------------ utils

    private void restoreScope(TenantScope saved) {
        if (saved != null) {
            TenantScopeHolder.start(saved);
        } else {
            TenantScopeHolder.clear();
        }
    }

    private void fillCommentCounts(List<DocumentSummaryVO> records) {
        if (records.isEmpty()) return;
        List<Long> ids = records.stream().map(DocumentSummaryVO::getId).toList();
        Map<Long, Long> counts = commentMapper.countByDocumentIds(ids).stream()
                .collect(Collectors.toMap(DocumentCommentCount::getDocumentId,
                        DocumentCommentCount::getCommentCount));
        for (DocumentSummaryVO record : records) {
            record.setCommentCount(counts.getOrDefault(record.getId(), 0L));
        }
    }

    private static String normalizeFolderName(String name) {
        String value = name == null ? "" : name.trim();
        if (value.isEmpty() || value.length() > 128) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid folder name");
        }
        return value;
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String displayName() {
        String name = AuthContext.getDisplayName();
        return name == null || name.isBlank() ? AuthContext.getUsername() : name;
    }

    private AgentDocument toEntity(DocumentVO vo) {
        AgentDocument e = new AgentDocument();
        e.setTitle(vo.getTitle());
        e.setContent(vo.getContent());
        e.setContentType(vo.getContentType() != null ? vo.getContentType() : "markdown");
        e.setSessionId(vo.getSessionId());
        e.setInstanceId(vo.getInstanceId());
        e.setRunId(vo.getRunId());
        e.setFolderId(vo.getFolderId());
        e.setOwnerScope(vo.getOwnerScope());
        e.setCreatedBy(vo.getCreatedBy());
        return e;
    }

    private DocumentVO toVo(AgentDocument e) {
        DocumentVO vo = new DocumentVO();
        vo.setId(e.getId());
        vo.setTitle(e.getTitle());
        vo.setContent(e.getContent());
        vo.setContentType(e.getContentType());
        vo.setVersion(e.getVersion());
        vo.setSessionId(e.getSessionId());
        vo.setInstanceId(e.getInstanceId());
        vo.setFolderId(e.getFolderId());
        vo.setRunId(e.getRunId());
        vo.setShareToken(e.getShareToken());
        vo.setOwnerScope(e.getOwnerScope());
        vo.setCreatedBy(e.getCreatedBy());
        vo.setUpdatedBy(e.getUpdatedBy());
        vo.setCreatedAt(e.getCreatedAt());
        vo.setUpdatedAt(e.getUpdatedAt());
        return vo;
    }

    private DocumentSummaryVO toSummary(AgentDocument e) {
        DocumentSummaryVO vo = new DocumentSummaryVO();
        vo.setId(e.getId());
        vo.setTitle(e.getTitle());
        vo.setContentType(e.getContentType());
        vo.setVersion(e.getVersion());
        vo.setSessionId(e.getSessionId());
        vo.setInstanceId(e.getInstanceId());
        vo.setFolderId(e.getFolderId());
        vo.setOwnerScope(e.getOwnerScope());
        vo.setCreatedBy(e.getCreatedBy());
        vo.setCreatedAt(e.getCreatedAt());
        vo.setUpdatedAt(e.getUpdatedAt());
        String content = e.getContent();
        vo.setContentLength(content == null ? 0 : content.length());
        vo.setPreview(content == null ? null
                : content.substring(0, Math.min(PREVIEW_CHARS, content.length())));
        vo.setCommentCount(0L);
        return vo;
    }

    private static String resolveOwnerScope(String requested) {
        if (requested == null || requested.isBlank()) {
            return ResourceScope.USER;
        }
        String raw = requested.trim().toUpperCase();
        if (ResourceScope.USER.equals(raw)) {
            return ResourceScope.USER;
        }
        boolean admin = AuthContext.isSuperAdmin()
                || AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT)
                || AuthContext.hasPermission(PermissionCodes.ADMIN_ENTERPRISE_READ)
                || AuthContext.hasPermission(PermissionCodes.ADMIN_ORGANIZATION_READ);
        if (!admin) {
            return ResourceScope.USER;
        }
        String resolved = ResourceScope.resolveRequested(raw, ResourceScopeContext.currentTenantKind());
        if (ResourceScope.USER.equals(resolved)) {
            return ResourceScope.USER;
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current != null && current.tenantKind() != null) {
            String kind = TenantKind.normalize(current.tenantKind());
            if (ResourceScope.ENTERPRISE.equals(resolved) && !TenantKind.ENTERPRISE.equals(kind)) {
                return ResourceScope.USER;
            }
            if (ResourceScope.ORGANIZATION.equals(resolved) && !TenantKind.ORGANIZATION.equals(kind)) {
                return ResourceScope.USER;
            }
            if (ResourceScope.PLATFORM.equals(resolved) && !TenantKind.PLATFORM.equals(kind)) {
                return ResourceScope.USER;
            }
        }
        return resolved;
    }

    /** Workspace team documents are read-only: only the creator (or a super admin) may write. */
    private void assertCanWrite(AgentDocument document) {
        if (document == null || AuthContext.isSuperAdmin()) {
            return;
        }
        String username = AuthContext.getUsername();
        // Internal runtime calls may not carry a username; they are not user edits.
        if (username == null || username.isBlank()) {
            return;
        }
        if (!Objects.equals(document.getCreatedBy(), username)) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
    }
}
