package com.buukle.agent.device.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.TokenHasher;
import com.buukle.agent.device.domain.AgentDeviceBrowserBookmark;
import com.buukle.agent.device.domain.AgentDeviceBrowserHistory;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.dtvo.dto.BrowserBookmarkSaveDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryBatchUploadDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryUploadEntryDTO;
import com.buukle.agent.device.dtvo.enums.BrowserDataStatus;
import com.buukle.agent.device.dtvo.enums.BrowserHistorySource;
import com.buukle.agent.device.dtvo.enums.BrowserHistoryVisitor;
import com.buukle.agent.device.dtvo.vo.BrowserBookmarkVO;
import com.buukle.agent.device.dtvo.vo.BrowserHistoryBatchResultVO;
import com.buukle.agent.device.dtvo.vo.BrowserHistoryEntryVO;
import com.buukle.agent.device.repository.AgentDeviceBrowserBookmarkMapper;
import com.buukle.agent.device.repository.AgentDeviceBrowserHistoryMapper;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceBrowserDataService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceBrowserDataServiceImpl implements DeviceBrowserDataService {

    private static final int HISTORY_MAX_BATCH = 200;
    private static final int HISTORY_TITLE_MAX = 500;
    private static final int CLIENT_ID_MAX = 64;
    private static final int FAVICON_MAX_LENGTH = 16_384;
    private static final long MAX_FUTURE_VISITED_SKEW_MS = 86_400_000L;
    private static final int LIST_MAX = 100;
    private static final int DEFAULT_LIST = 50;
    private static final int FOLDER_MAX = 128;
    private static final String HTTP = "http";
    private static final String HTTPS = "https";

    private final AgentDeviceBrowserHistoryMapper historyMapper;
    private final AgentDeviceBrowserBookmarkMapper bookmarkMapper;
    private final AgentDeviceConnectionMapper connectionMapper;

    @Override
    @Transactional
    public BrowserHistoryBatchResultVO uploadHistory(Long connectionId, BrowserHistoryBatchUploadDTO dto) {
        BrowserHistoryBatchResultVO result = new BrowserHistoryBatchResultVO();
        if (dto == null || dto.getEntries() == null || dto.getEntries().isEmpty()) {
            return result;
        }
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        AgentDeviceConnection connection = connectionId == null ? null : connectionMapper.selectById(connectionId);
        Long deviceId = connection != null && connection.getDeviceId() != null ? connection.getDeviceId() : 0L;
        int processed = 0;
        long maxVisitedAt = Instant.now().toEpochMilli() + MAX_FUTURE_VISITED_SKEW_MS;
        for (BrowserHistoryUploadEntryDTO entry : dto.getEntries()) {
            if (processed++ >= HISTORY_MAX_BATCH) {
                result.getSkipped().add("batch_limit_exceeded");
                break;
            }
            if (entry == null) {
                continue;
            }
            String rawClientId = entry.getClientEntryId() == null ? "" : entry.getClientEntryId().trim();
            String skippedId = rawClientId.length() > CLIENT_ID_MAX
                    ? rawClientId.substring(0, CLIENT_ID_MAX) : rawClientId;
            String url = normalizeUrl(entry.getUrl());
            if (url == null) {
                if (!skippedId.isBlank()) {
                    result.getSkipped().add(skippedId);
                }
                continue;
            }
            if (rawClientId.length() > CLIENT_ID_MAX) {
                result.getSkipped().add(skippedId);
                continue;
            }
            Long visitedMs = entry.getVisitedAt();
            if (visitedMs != null && (visitedMs < 0 || visitedMs > maxVisitedAt)) {
                result.getSkipped().add(skippedId.isBlank() ? "invalid_visited_at" : skippedId);
                continue;
            }
            String clientEntryId = rawClientId.isEmpty() ? UUID.randomUUID().toString() : rawClientId;
            LocalDateTime visitedAt = visitedMs == null
                    ? LocalDateTime.now()
                    : LocalDateTime.ofInstant(Instant.ofEpochMilli(visitedMs), ZoneId.systemDefault());
            String title = cap(entry.getTitle(), HISTORY_TITLE_MAX);
            String favicon = normalizeFavicon(entry.getFaviconUrl());
            String visitor = entry.getVisitedBy() == null || entry.getVisitedBy().isBlank()
                    ? null
                    : BrowserHistoryVisitor.from(entry.getVisitedBy()).name();
            String hash = TokenHasher.sha256(url);
            AgentDeviceBrowserHistory existing = historyMapper.selectOne(
                    new LambdaQueryWrapper<AgentDeviceBrowserHistory>()
                            .eq(AgentDeviceBrowserHistory::getOwnerUserId, ownerId)
                            .eq(tenantId != null, AgentDeviceBrowserHistory::getTenantId, tenantId)
                            .eq(AgentDeviceBrowserHistory::getClientEntryId, clientEntryId)
                            .last("LIMIT 1"));
            if (existing != null) {
                existing.setUrl(url);
                existing.setUrlHash(hash);
                existing.setTitle(title);
                existing.setFaviconUrl(favicon);
                existing.setVisitedAt(visitedAt);
                existing.setDeviceId(deviceId);
                if (visitor != null) {
                    existing.setVisitedBy(visitor);
                }
                historyMapper.updateById(existing);
            } else {
                AgentDeviceBrowserHistory row = new AgentDeviceBrowserHistory();
                row.setOwnerUserId(ownerId);
                row.setTenantId(tenantId == null ? 0L : tenantId);
                row.setDeviceId(deviceId);
                row.setConnectionId(connectionId);
                row.setClientEntryId(clientEntryId);
                row.setUrl(url);
                row.setUrlHash(hash);
                row.setTitle(title);
                row.setFaviconUrl(favicon);
                row.setVisitedAt(visitedAt);
                row.setSource(BrowserHistorySource.DESKTOP_EMBEDDED.name());
                row.setVisitedBy(visitor == null ? BrowserHistoryVisitor.USER.name() : visitor);
                row.setStatus(BrowserDataStatus.ACTIVE.name());
                historyMapper.insert(row);
            }
            result.setAccepted(result.getAccepted() + 1);
        }
        return result;
    }

    @Override
    public List<BrowserHistoryEntryVO> listHistory(String keyword, Long deviceId, int limit,
                                                   Long beforeVisitedAt, Long beforeId) {
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        int size = limit <= 0 ? DEFAULT_LIST : Math.min(limit, LIST_MAX);
        LambdaQueryWrapper<AgentDeviceBrowserHistory> query = new LambdaQueryWrapper<AgentDeviceBrowserHistory>()
                .eq(AgentDeviceBrowserHistory::getOwnerUserId, ownerId)
                .eq(tenantId != null, AgentDeviceBrowserHistory::getTenantId, tenantId)
                .orderByDesc(AgentDeviceBrowserHistory::getVisitedAt)
                .orderByDesc(AgentDeviceBrowserHistory::getId)
                .last("LIMIT " + size);
        if (deviceId != null) {
            query.eq(AgentDeviceBrowserHistory::getDeviceId, deviceId);
        }
        if (keyword != null && !keyword.isBlank()) {
            String like = "%" + escapeLike(keyword.trim()) + "%";
            query.and(w -> w.like(AgentDeviceBrowserHistory::getUrl, like)
                    .or().like(AgentDeviceBrowserHistory::getTitle, like));
        }
        if (beforeVisitedAt != null) {
            LocalDateTime cutoff = LocalDateTime.ofInstant(
                    Instant.ofEpochMilli(beforeVisitedAt), ZoneId.systemDefault());
            if (beforeId != null) {
                query.and(w -> w.lt(AgentDeviceBrowserHistory::getVisitedAt, cutoff)
                        .or().eq(AgentDeviceBrowserHistory::getVisitedAt, cutoff)
                        .lt(AgentDeviceBrowserHistory::getId, beforeId));
            } else {
                query.lt(AgentDeviceBrowserHistory::getVisitedAt, cutoff);
            }
        }
        return historyMapper.selectList(query).stream().map(this::toHistoryVO).toList();
    }

    @Override
    public void deleteHistory(String clientEntryId) {
        if (clientEntryId == null || clientEntryId.isBlank()) {
            return;
        }
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        String actor = AuthContext.getUsername();
        historyMapper.update(null, new LambdaUpdateWrapper<AgentDeviceBrowserHistory>()
                .eq(AgentDeviceBrowserHistory::getOwnerUserId, ownerId)
                .eq(tenantId != null, AgentDeviceBrowserHistory::getTenantId, tenantId)
                .eq(AgentDeviceBrowserHistory::getClientEntryId, clientEntryId)
                .set(AgentDeviceBrowserHistory::getUpdatedAt, LocalDateTime.now())
                .set(actor != null && !actor.isBlank(), AgentDeviceBrowserHistory::getUpdatedBy, actor)
                .set(AgentDeviceBrowserHistory::getDeleteFlag, true));
    }

    @Override
    public int clearHistory(Long beforeVisitedAt) {
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        String actor = AuthContext.getUsername();
        LambdaUpdateWrapper<AgentDeviceBrowserHistory> update = new LambdaUpdateWrapper<AgentDeviceBrowserHistory>()
                .eq(AgentDeviceBrowserHistory::getOwnerUserId, ownerId)
                .eq(tenantId != null, AgentDeviceBrowserHistory::getTenantId, tenantId)
                .eq(AgentDeviceBrowserHistory::getDeleteFlag, false)
                .set(AgentDeviceBrowserHistory::getUpdatedAt, LocalDateTime.now())
                .set(actor != null && !actor.isBlank(), AgentDeviceBrowserHistory::getUpdatedBy, actor)
                .set(AgentDeviceBrowserHistory::getDeleteFlag, true);
        if (beforeVisitedAt != null) {
            LocalDateTime cutoff = LocalDateTime.ofInstant(
                    Instant.ofEpochMilli(beforeVisitedAt), ZoneId.systemDefault());
            update.le(AgentDeviceBrowserHistory::getVisitedAt, cutoff);
        }
        return historyMapper.update(null, update);
    }

    @Override
    public List<BrowserBookmarkVO> listBookmarks(String keyword, String folder) {
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        LambdaQueryWrapper<AgentDeviceBrowserBookmark> query = new LambdaQueryWrapper<AgentDeviceBrowserBookmark>()
                .eq(AgentDeviceBrowserBookmark::getOwnerUserId, ownerId)
                .eq(tenantId != null, AgentDeviceBrowserBookmark::getTenantId, tenantId)
                .orderByAsc(AgentDeviceBrowserBookmark::getSortOrder)
                .orderByDesc(AgentDeviceBrowserBookmark::getUpdatedAt)
                .last("LIMIT " + LIST_MAX);
        if (folder != null && !folder.isBlank()) {
            query.eq(AgentDeviceBrowserBookmark::getFolder, folder.trim());
        }
        if (keyword != null && !keyword.isBlank()) {
            String like = "%" + escapeLike(keyword.trim()) + "%";
            query.and(w -> w.like(AgentDeviceBrowserBookmark::getUrl, like)
                    .or().like(AgentDeviceBrowserBookmark::getTitle, like));
        }
        return bookmarkMapper.selectList(query).stream().map(this::toBookmarkVO).toList();
    }

    @Override
    @Transactional
    public BrowserBookmarkVO saveBookmark(Long connectionId, BrowserBookmarkSaveDTO dto) {
        if (dto == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "bookmark body is required");
        }
        String url = normalizeUrl(dto.getUrl());
        if (url == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "only http/https urls can be bookmarked");
        }
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        String hash = TokenHasher.sha256(url);
        String clientId = dto.getClientBookmarkId() == null || dto.getClientBookmarkId().isBlank()
                ? UUID.randomUUID().toString() : dto.getClientBookmarkId().trim();
        if (clientId.length() > CLIENT_ID_MAX) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "clientBookmarkId is too long");
        }
        AgentDeviceBrowserBookmark row = bookmarkMapper.selectOne(
                new LambdaQueryWrapper<AgentDeviceBrowserBookmark>()
                        .eq(AgentDeviceBrowserBookmark::getOwnerUserId, ownerId)
                        .eq(tenantId != null, AgentDeviceBrowserBookmark::getTenantId, tenantId)
                        .eq(AgentDeviceBrowserBookmark::getClientBookmarkId, clientId)
                        .last("LIMIT 1"));
        if (row == null) {
            row = bookmarkMapper.selectOne(new LambdaQueryWrapper<AgentDeviceBrowserBookmark>()
                    .eq(AgentDeviceBrowserBookmark::getOwnerUserId, ownerId)
                    .eq(tenantId != null, AgentDeviceBrowserBookmark::getTenantId, tenantId)
                    .eq(AgentDeviceBrowserBookmark::getUrlHash, hash)
                    .last("LIMIT 1"));
        }
        AgentDeviceConnection connection = connectionId == null ? null : connectionMapper.selectById(connectionId);
        Long deviceId = connection != null ? connection.getDeviceId() : null;
        if (row == null) {
            row = new AgentDeviceBrowserBookmark();
            row.setOwnerUserId(ownerId);
            row.setTenantId(tenantId == null ? 0L : tenantId);
            row.setDeviceId(deviceId);
            row.setConnectionId(connectionId);
            row.setClientBookmarkId(clientId);
            row.setUrl(url);
            row.setUrlHash(hash);
            row.setTitle(cap(dto.getTitle() == null ? url : dto.getTitle(), HISTORY_TITLE_MAX));
            row.setFaviconUrl(normalizeFavicon(dto.getFaviconUrl()));
            row.setFolder(cap(dto.getFolder(), FOLDER_MAX));
            row.setSortOrder(dto.getSortOrder() == null ? 0 : dto.getSortOrder());
            row.setStatus(BrowserDataStatus.ACTIVE.name());
            bookmarkMapper.insert(row);
        } else {
            row.setUrl(url);
            row.setUrlHash(hash);
            if (dto.getTitle() != null) {
                row.setTitle(cap(dto.getTitle(), HISTORY_TITLE_MAX));
            }
            if (dto.getFaviconUrl() != null) {
                row.setFaviconUrl(normalizeFavicon(dto.getFaviconUrl()));
            }
            if (dto.getFolder() != null) {
                row.setFolder(cap(dto.getFolder(), FOLDER_MAX));
            }
            if (dto.getSortOrder() != null) {
                row.setSortOrder(dto.getSortOrder());
            }
            if (deviceId != null) {
                row.setDeviceId(deviceId);
            }
            bookmarkMapper.updateById(row);
        }
        return toBookmarkVO(row);
    }

    @Override
    public void deleteBookmark(String clientBookmarkId) {
        if (clientBookmarkId == null || clientBookmarkId.isBlank()) {
            return;
        }
        Long ownerId = requireOwner();
        Long tenantId = currentTenant();
        String actor = AuthContext.getUsername();
        bookmarkMapper.update(null, new LambdaUpdateWrapper<AgentDeviceBrowserBookmark>()
                .eq(AgentDeviceBrowserBookmark::getOwnerUserId, ownerId)
                .eq(tenantId != null, AgentDeviceBrowserBookmark::getTenantId, tenantId)
                .eq(AgentDeviceBrowserBookmark::getClientBookmarkId, clientBookmarkId)
                .set(AgentDeviceBrowserBookmark::getUpdatedAt, LocalDateTime.now())
                .set(actor != null && !actor.isBlank(), AgentDeviceBrowserBookmark::getUpdatedBy, actor)
                .set(AgentDeviceBrowserBookmark::getDeleteFlag, true));
    }

    private static Long currentTenant() {
        Long tenantId = TenantContext.get();
        return tenantId == null ? null : tenantId;
    }

    private Long requireOwner() {
        Long owner = AuthContext.getUserId();
        if (owner == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return owner;
    }

    /**
     * Canonicalizes an http/https URL so history and bookmark deduplication is stable:
     * lowercase scheme/host, default ports removed, and an empty path normalized to "/".
     */
    private static String normalizeUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim();
        try {
            URI uri = URI.create(value);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if (!HTTP.equals(scheme) && !HTTPS.equals(scheme)) {
                return null;
            }
            String host = uri.getHost();
            if (host == null || host.isBlank()) {
                return null;
            }
            host = host.toLowerCase(Locale.ROOT);
            int port = uri.getPort();
            if ((HTTP.equals(scheme) && port == 80) || (HTTPS.equals(scheme) && port == 443)) {
                port = -1;
            }
            String rawPath = uri.getRawPath();
            String path = rawPath == null || rawPath.isEmpty() ? "/" : rawPath;
            // User-info (embedded credentials) is deliberately dropped: history/bookmarks must not store secrets.
            StringBuilder canonical = new StringBuilder(scheme).append("://");
            canonical.append(host);
            if (port > 0) {
                canonical.append(':').append(port);
            }
            canonical.append(path);
            if (uri.getRawQuery() != null) {
                canonical.append('?').append(uri.getRawQuery());
            }
            if (uri.getRawFragment() != null) {
                canonical.append('#').append(uri.getRawFragment());
            }
            return canonical.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static String normalizeFavicon(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim();
        if (value.length() > FAVICON_MAX_LENGTH) {
            return null;
        }
        if (value.startsWith("data:image/")) {
            return value;
        }
        return normalizeUrl(value);
    }

    /** Escape LIKE wildcards; PostgreSQL uses backslash as the default LIKE escape character. */
    private static String escapeLike(String keyword) {
        return keyword.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static String cap(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }

    private BrowserHistoryEntryVO toHistoryVO(AgentDeviceBrowserHistory row) {
        BrowserHistoryEntryVO vo = new BrowserHistoryEntryVO();
        vo.setId(row.getId());
        vo.setClientEntryId(row.getClientEntryId());
        vo.setUrl(row.getUrl());
        vo.setTitle(row.getTitle());
        vo.setFaviconUrl(row.getFaviconUrl());
        if (row.getVisitedAt() != null) {
            vo.setVisitedAt(row.getVisitedAt().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli());
        }
        vo.setDeviceId(row.getDeviceId());
        vo.setSource(row.getSource());
        vo.setVisitedBy(row.getVisitedBy() == null
                ? BrowserHistoryVisitor.USER.name() : row.getVisitedBy());
        return vo;
    }

    private BrowserBookmarkVO toBookmarkVO(AgentDeviceBrowserBookmark row) {
        BrowserBookmarkVO vo = new BrowserBookmarkVO();
        vo.setId(row.getId());
        vo.setClientBookmarkId(row.getClientBookmarkId());
        vo.setUrl(row.getUrl());
        vo.setTitle(row.getTitle());
        vo.setFaviconUrl(row.getFaviconUrl());
        vo.setFolder(row.getFolder());
        vo.setSortOrder(row.getSortOrder());
        if (row.getCreatedAt() != null) {
            vo.setCreatedAt(row.getCreatedAt().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli());
        }
        if (row.getUpdatedAt() != null) {
            vo.setUpdatedAt(row.getUpdatedAt().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli());
        }
        return vo;
    }
}
