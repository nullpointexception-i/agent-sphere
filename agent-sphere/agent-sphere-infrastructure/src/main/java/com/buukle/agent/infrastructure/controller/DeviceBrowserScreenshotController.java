package com.buukle.agent.infrastructure.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.infrastructure.controller.dtvo.ScreenshotUploadDTO;
import com.buukle.agent.infrastructure.service.ScreenshotFileService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Connection-token screenshot upload used by the desktop embedded browser (same storage bucket as extension screenshots). */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/browser")
@RequiredArgsConstructor
public class DeviceBrowserScreenshotController extends BaseController {

    private final ScreenshotFileService screenshotFileService;

    @PostMapping("/screenshot")
    public ResponseEntity<?> screenshot(@RequestBody ScreenshotUploadDTO body) {
        return ok(screenshotFileService.store(body.base64(), body.contentType()));
    }
}
