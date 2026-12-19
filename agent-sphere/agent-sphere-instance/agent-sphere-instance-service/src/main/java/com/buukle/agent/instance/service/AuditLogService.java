package com.buukle.agent.instance.service;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.event.AuditEvent;
import com.buukle.agent.common.util.RequestUtils;
import com.buukle.agent.instance.domain.AgentAuditLog;
import com.buukle.agent.instance.dtvo.dto.FrontendTrackDTO;
import com.buukle.agent.instance.repository.AgentAuditLogMapper;
import lombok.RequiredArgsConstructor;
import org.redisson.api.RAtomicLong;
import org.redisson.api.RedissonClient;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private static final int MAX_FE_PER_WINDOW = 50;
    private static final int FE_WINDOW_SECONDS = 10;
    private static final String FE_RATE_KEY_PREFIX = "fe:";
    private static final String RESOURCE_TYPE_FRONTEND = "Frontend";
    // Data minimization (round-3 F12): persist only structural identifiers (element path, tag,
    // position), never free-form element or selected text, so clicked business values such as
    // product codes and amounts cannot reach the audit table through frontend telemetry.
    private static final String FRONTEND_DETAIL_FORMAT = "%s | %s | pos=%s,%s";

    private final AgentAuditLogMapper auditLogMapper;
    private final RedissonClient redissonClient;

    @Async("auditTaskExecutor")
    @EventListener
    public void handleAuditEvent(AuditEvent event) {
        AgentAuditLog entity = new AgentAuditLog();
        entity.setUserId(event.getUserId());
        entity.setUsername(event.getUsername());
        entity.setAction(event.getAction());
        entity.setResourceType(event.getResourceType());
        entity.setResourceId(event.getResourceId());
        entity.setDetail(event.getDetail());
        entity.setSuccess(event.isSuccess());
        entity.setErrorMessage(event.getErrorMessage());
        entity.setCreatedAt(LocalDateTime.now());

        String ip = event.getIpAddress();
        String ua = event.getUserAgent();
        if (ip == null || ua == null) {
            try {
                var attr = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
                if (attr != null) {
                    if (ip == null) ip = RequestUtils.resolveClientIp(attr.getRequest());
                    if (ua == null) ua = RequestUtils.resolveUserAgent(attr.getRequest());
                }
            } catch (Exception ignored) {
            }
        }
        entity.setIpAddress(ip);
        entity.setUserAgent(ua);

        auditLogMapper.insert(entity);
    }

    public void recordFrontendEvents(List<FrontendTrackDTO> events) {
        if (events == null || events.isEmpty()) return;

        Long userId = AuthContext.getUserId();
        if (userId != null) {
            String key = FE_RATE_KEY_PREFIX + userId;
            // Rate limiting shared across replicas: Redis INCR + EXPIRE (sliding window, 10s)
            RAtomicLong counter = redissonClient.getAtomicLong(key);
            long count = counter.incrementAndGet();
            if (count == 1) {
                counter.expire(Duration.ofSeconds(FE_WINDOW_SECONDS));
            }
            if (count > MAX_FE_PER_WINDOW) {
                return;
            }
        }

        String ip = null;
        String ua = null;
        try {
            var attr = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attr != null) {
                ip = RequestUtils.resolveClientIp(attr.getRequest());
                ua = RequestUtils.resolveUserAgent(attr.getRequest());
            }
        } catch (Exception ignored) {
        }

        for (FrontendTrackDTO event : events) {
            AgentAuditLog entity = new AgentAuditLog();
            entity.setUserId(AuthContext.getUserId());
            entity.setUsername(AuthContext.getUsername());
            entity.setAction(event.getEventType());
            entity.setResourceType(RESOURCE_TYPE_FRONTEND);
            entity.setResourceId(event.getPage());
            entity.setDetail(FRONTEND_DETAIL_FORMAT.formatted(
                    event.getElementPath() != null ? event.getElementPath() : "",
                    event.getElementTag() != null ? event.getElementTag() : "",
                    event.getPositionX() != null ? event.getPositionX() : "",
                    event.getPositionY() != null ? event.getPositionY() : ""
            ));
            entity.setIpAddress(ip);
            entity.setUserAgent(ua);
            entity.setSuccess(true);
            entity.setCreatedAt(LocalDateTime.now());
            auditLogMapper.insert(entity);
        }
    }
}
