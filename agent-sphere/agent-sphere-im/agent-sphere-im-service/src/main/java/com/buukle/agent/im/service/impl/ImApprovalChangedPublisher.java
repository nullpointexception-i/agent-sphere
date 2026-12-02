package com.buukle.agent.im.service.impl;

import com.buukle.agent.common.notification.ApprovalChangedPort;
import com.buukle.agent.common.notification.NotificationSourceTypes;
import com.buukle.agent.im.dtvo.enums.ImStreamEventType;
import com.buukle.agent.im.dtvo.vo.ImStreamEvent;
import com.buukle.agent.im.service.ImStreamService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Publishes approval changes on the existing user-scoped SSE stream. */
@Component
@RequiredArgsConstructor
public class ImApprovalChangedPublisher implements ApprovalChangedPort {

    private final ImStreamService streamService;

    @Override
    public void publishApprovalChanged(Long userId, String approvalId, String status, String source) {
        if (userId == null || approvalId == null) {
            return;
        }
        streamService.publish(userId, ImStreamEvent.builder()
                .type(ImStreamEventType.APPROVAL_CHANGED)
                .resourceType(NotificationSourceTypes.TOOL_APPROVAL)
                .resourceId(approvalId)
                .resourceStatus(status)
                .source(source)
                .timestamp(System.currentTimeMillis())
                .build());
    }
}
