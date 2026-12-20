package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.event.BackgroundJobDetachedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Pushes a best-effort {@code local_tool_background} to the desktop run when a sync tool is detached. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DeviceToolBackgroundListener {

    private final DeviceToolRunService runService;
    private final DeviceConnectionStreamService streamService;

    @EventListener
    public void onDetached(BackgroundJobDetachedEvent event) {
        if (event == null || event.connectionId() == null
                || !BackgroundJobChannel.LOCAL_DEVICE.name().equalsIgnoreCase(event.channel())) {
            return;
        }
        try {
            AgentDeviceToolRun run = runService.findByRunAndCallId(event.runId(), event.callId());
            if (run == null || run.getId() == null) {
                log.debug("Local tool background event skipped (run missing): jobId={} agentRunId={} callId={}",
                        event.jobId(), event.runId(), event.callId());
                return;
            }
            LocalToolCallDTO payload = new LocalToolCallDTO();
            payload.setCommandId(event.jobId());
            payload.setRunId(run.getId());
            payload.setAgentRunId(event.runId());
            payload.setSessionId(event.sessionId());
            payload.setCallId(event.callId());
            payload.setConnectionId(event.connectionId());
            payload.setToolName(event.toolName());
            payload.setAsync(true);
            streamService.publish(event.connectionId(),
                    new DeviceConnectionStreamEvent(LocalToolConstants.EVENT_BACKGROUND, null, null, payload));
        } catch (Exception e) {
            log.warn("Local tool background push failed: jobId={} connectionId={} error={}",
                    event.jobId(), event.connectionId(), e.getMessage());
        }
    }
}
