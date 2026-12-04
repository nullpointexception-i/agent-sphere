package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.device.service.support.LocalToolPendingStore;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.service.DeviceToolRunService;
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

    public DeviceToolCallbackController(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            DeviceToolRunService runService) {
        this.eventBusClient = eventBusClient;
        this.runService = runService;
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
            // Redis unavailable: at least settle the local future and run record.
            runService.applyCallback(body);
            LocalToolPendingStore.complete(body.getCommandId(), body);
        }
        return ok("ok");
    }
}
