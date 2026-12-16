package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.BrowserBookmarkSaveDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryBatchUploadDTO;
import com.buukle.agent.device.service.DeviceBrowserDataService;
import com.buukle.agent.device.service.DeviceConnectionAuthInterceptor;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Connection-token authenticated browser history/bookmarks for the desktop embedded browser. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/browser")
@RequiredArgsConstructor
public class DeviceBrowserDataController extends BaseController {

    private final DeviceBrowserDataService browserDataService;

    @PostMapping("/history/batch")
    public ResponseEntity<?> uploadHistory(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @Valid @RequestBody BrowserHistoryBatchUploadDTO dto) {
        return ok(browserDataService.uploadHistory(connectionId, dto));
    }

    @GetMapping("/history")
    public ResponseEntity<?> history(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long deviceId,
            @RequestParam(required = false, defaultValue = "50") int limit,
            @RequestParam(required = false) Long beforeVisitedAt,
            @RequestParam(required = false) Long beforeId) {
        return ok(browserDataService.listHistory(keyword, deviceId, limit, beforeVisitedAt, beforeId));
    }

    @DeleteMapping("/history/{clientEntryId}")
    public ResponseEntity<?> deleteHistory(@PathVariable String clientEntryId) {
        browserDataService.deleteHistory(clientEntryId);
        return ok(null);
    }

    @DeleteMapping("/history")
    public ResponseEntity<?> clearHistory(@RequestParam(required = false) Long beforeVisitedAt) {
        return ok(browserDataService.clearHistory(beforeVisitedAt));
    }

    @GetMapping("/bookmarks")
    public ResponseEntity<?> bookmarks(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String folder) {
        return ok(browserDataService.listBookmarks(keyword, folder));
    }

    @PostMapping("/bookmarks")
    public ResponseEntity<?> saveBookmark(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @RequestBody BrowserBookmarkSaveDTO dto) {
        return ok(browserDataService.saveBookmark(connectionId, dto));
    }

    @PatchMapping("/bookmarks")
    public ResponseEntity<?> updateBookmark(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @RequestBody BrowserBookmarkSaveDTO dto) {
        return ok(browserDataService.saveBookmark(connectionId, dto));
    }

    @DeleteMapping("/bookmarks/{clientBookmarkId}")
    public ResponseEntity<?> deleteBookmark(@PathVariable String clientBookmarkId) {
        browserDataService.deleteBookmark(clientBookmarkId);
        return ok(null);
    }
}
