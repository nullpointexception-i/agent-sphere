package com.buukle.agent.device.controller;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.impl.DeviceToolResultFormatter;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Device-token callback endpoint for desktop local tools. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/tools")
public class DeviceToolCallbackController extends BaseController {

    private final RedissonClient eventBusClient;
    private final DeviceToolRunService runService;
    private final BackgroundJobSpi backgroundJobSpi;
    private final DeviceToolResultFormatter resultFormatter;

    public DeviceToolCallbackController(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            DeviceToolRunService runService,
            BackgroundJobSpi backgroundJobSpi,
            DeviceToolResultFormatter resultFormatter) {
        this.eventBusClient = eventBusClient;
        this.runService = runService;
        this.backgroundJobSpi = backgroundJobSpi;
        this.resultFormatter = resultFormatter;
    }

    @PostMapping("/callback")
    public ResponseEntity<?> callback(@RequestBody LocalToolCallbackDTO body) {
        if (body == null || body.getCommandId() == null) {
            return ok("ignored");
        }
        try {
            RTopic topic = eventBusClient.getTopic(LocalToolConstants.TOPIC_CALLBACK,
                    eventBusClient.getConfig().getCodec());
            topic.publish(body);
        } catch (Exception e) {
            // Redis unavailable: still settle the durable job locally.
            runService.applyCallback(body);
            boolean success = LocalToolConstants.STATUS_SUCCEEDED.equals(body.getStatus());
            if (!LocalToolConstants.STATUS_RUNNING.equals(body.getStatus()) || body.getJobId() == null) {
                backgroundJobSpi.settle(BackgroundJobResult.builder()
                        .jobId(body.getCommandId())
                        .status(success ? BackgroundJobStatus.SUCCEEDED.name() : BackgroundJobStatus.FAILED.name())
                        .resultJson(resultFormatter.render(body))
                        .resultSummary(success ? body.getSummary() : body.getErrorMessage())
                        .errorCode(success ? null : body.getErrorCode())
                        .errorMessage(success ? null : body.getErrorMessage())
                        .build());
            }
        }
        return ok("ok");
    }
}
