package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.event.BackgroundJobCancelledEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Pushes a best-effort {@code local_tool_cancel} to the desktop run when a local-tool job is cancelled. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DeviceToolCancelListener {

    private final DeviceToolRunService runService;
    private final DeviceConnectionStreamService streamService;

    @EventListener
    public void onCancelled(BackgroundJobCancelledEvent event) {
        if (event == null || event.connectionId() == null
                || !BackgroundJobChannel.LOCAL_DEVICE.name().equalsIgnoreCase(event.channel())) {
            return;
        }
        try {
            AgentDeviceToolRun run = runService.findByRunAndCallId(event.runId(), event.callId());
            if (run == null || run.getId() == null) {
                log.debug("Local tool cancel skipped (run missing): jobId={} agentRunId={} callId={}",
                        event.jobId(), event.runId(), event.callId());
                return;
            }
            runService.cancel(run.getId());
            LocalToolCallDTO cancel = new LocalToolCallDTO();
            cancel.setCommandId(event.jobId());
            cancel.setRunId(run.getId());
            cancel.setAgentRunId(event.runId());
            cancel.setSessionId(event.sessionId());
            cancel.setCallId(event.callId());
            cancel.setConnectionId(event.connectionId());
            cancel.setToolName(event.toolName());
            streamService.publish(event.connectionId(),
                    new DeviceConnectionStreamEvent(LocalToolConstants.EVENT_CANCEL, null, null, cancel));
        } catch (Exception e) {
            log.warn("Local tool cancel push failed: jobId={} connectionId={} error={}",
                    event.jobId(), event.connectionId(), e.getMessage());
        }
    }
}
