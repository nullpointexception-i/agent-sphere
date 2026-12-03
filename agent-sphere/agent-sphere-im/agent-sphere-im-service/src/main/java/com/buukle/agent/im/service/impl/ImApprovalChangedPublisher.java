package com.buukle.agent.im.service.impl;

import com.buukle.agent.common.notification.ApprovalChangedPort;
import com.buukle.agent.common.notification.NotificationSourceTypes;
import com.buukle.agent.im.dtvo.enums.ImStreamEventType;
import com.buukle.agent.im.dtvo.vo.ImStreamEvent;
import com.buukle.agent.im.service.ImConversationService;
import com.buukle.agent.im.service.ImStreamService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Publishes approval changes on the existing user-scoped SSE stream. */
@Component
@RequiredArgsConstructor
public class ImApprovalChangedPublisher implements ApprovalChangedPort {

    private static final String TARGET_SESSION = "SESSION";
    private static final String TARGET_CONVERSATION = "CONVERSATION";

    private final ImStreamService streamService;
    private final ImConversationService conversationService;

    @Override
    public void publishApprovalChanged(Long userId, String approvalId, String status, String source,
                                       Long sessionId, String sessionType, Long threadId) {
        if (userId == null || approvalId == null) {
            return;
        }
        Long conversationId = threadId == null
                ? null : conversationService.findConversationIdByThread(threadId);
        String targetType = conversationId != null ? TARGET_CONVERSATION : TARGET_SESSION;
        Long targetId = conversationId != null ? conversationId : sessionId;
        streamService.publish(userId, ImStreamEvent.builder()
                .type(ImStreamEventType.APPROVAL_CHANGED)
                .resourceType(NotificationSourceTypes.TOOL_APPROVAL)
                .resourceId(approvalId)
                .resourceStatus(status)
                .source(source)
                .sessionId(sessionId)
                .sessionType(sessionType)
                .threadId(threadId)
                .targetType(targetType)
                .targetId(targetId)
                .timestamp(System.currentTimeMillis())
                .build());
    }
}
