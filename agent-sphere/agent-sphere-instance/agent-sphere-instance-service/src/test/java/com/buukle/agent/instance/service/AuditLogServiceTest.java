package com.buukle.agent.instance.service;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.instance.domain.AgentAuditLog;
import com.buukle.agent.instance.dtvo.dto.FrontendTrackDTO;
import com.buukle.agent.instance.repository.AgentAuditLogMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Frontend telemetry must never persist business values.
 *
 * <p>Round-3 F12: a click on an embedded micro-app element carried the clicked product code and
 * amount into {@code sys_audit_log.detail} through the host CLICK telemetry. The persisted detail
 * keeps only structural identifiers (element path, tag, position); free-form element/selected text
 * is dropped so no business value reaches AS persistence regardless of what a client sends.
 */
@ExtendWith(MockitoExtension.class)
class AuditLogServiceTest {

    private static final String PRODUCT_CODE = "HA004044";
    private static final String AMOUNT = "22,565";

    @Mock
    private AgentAuditLogMapper auditLogMapper;
    @Mock
    private RedissonClient redissonClient;

    private AuditLogService service;

    @BeforeEach
    void setUp() {
        // No authenticated caller in this unit seam: the rate-limit branch is skipped.
        AuthContext.setUserId(null);
        AuthContext.setUsername(null);
        service = new AuditLogService(auditLogMapper, redissonClient);
    }

    @AfterEach
    void tearDown() {
        AuthContext.setUserId(null);
        AuthContext.setUsername(null);
    }

    @Test
    void clickTelemetryPersistsNoBusinessText() {
        FrontendTrackDTO event = new FrontendTrackDTO();
        event.setEventType("CLICK");
        event.setPage("/workspace");
        event.setElementPath("div.ant-modal-body > table > tbody > tr > td > button");
        event.setElementTag("BUTTON");
        event.setElementText(PRODUCT_CODE + " · " + AMOUNT + " 元");
        event.setPositionX(120);
        event.setPositionY(340);

        service.recordFrontendEvents(List.of(event));

        ArgumentCaptor<AgentAuditLog> captor = ArgumentCaptor.forClass(AgentAuditLog.class);
        verify(auditLogMapper).insert(captor.capture());
        String detail = captor.getValue().getDetail();
        assertFalse(detail.contains(PRODUCT_CODE), "product code must not reach persistence");
        assertFalse(detail.contains(AMOUNT), "amount must not reach persistence");
        assertFalse(detail.contains("text="), "free-form element text must not be persisted");
        // Structural, non-business identifiers are retained for telemetry.
        assertTrue(detail.contains("BUTTON"));
        assertTrue(detail.contains("pos=120,340"));
        verifyNoInteractions(redissonClient);
    }

    @Test
    void selectedTextIsNeverPersisted() {
        FrontendTrackDTO event = new FrontendTrackDTO();
        event.setEventType("SELECT");
        event.setPage("/workspace");
        event.setSelectedText(PRODUCT_CODE + " " + AMOUNT);

        service.recordFrontendEvents(List.of(event));

        ArgumentCaptor<AgentAuditLog> captor = ArgumentCaptor.forClass(AgentAuditLog.class);
        verify(auditLogMapper).insert(captor.capture());
        String detail = captor.getValue().getDetail();
        assertFalse(detail.contains(PRODUCT_CODE));
        assertFalse(detail.contains(AMOUNT));
    }
}
