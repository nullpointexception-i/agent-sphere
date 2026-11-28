package com.buukle.agent.superagent.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.localtool.LocalToolCallbackDTO;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.common.localtool.LocalToolPendingStore;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.superagent.service.LocalToolRunService;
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
@RequestMapping(ApiPrefix.V1 + "/local-runtimes/me/tools")
public class LocalToolCallbackController extends BaseController {

    private final RedissonClient eventBusClient;
    private final LocalToolRunService runService;

    public LocalToolCallbackController(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            LocalToolRunService runService) {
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
