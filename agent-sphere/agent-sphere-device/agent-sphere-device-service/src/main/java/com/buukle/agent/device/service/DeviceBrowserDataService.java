package com.buukle.agent.device.service;

import com.buukle.agent.device.dtvo.dto.BrowserBookmarkSaveDTO;
import com.buukle.agent.device.dtvo.dto.BrowserHistoryBatchUploadDTO;
import com.buukle.agent.device.dtvo.vo.BrowserBookmarkVO;
import com.buukle.agent.device.dtvo.vo.BrowserHistoryBatchResultVO;
import com.buukle.agent.device.dtvo.vo.BrowserHistoryEntryVO;

import java.util.List;

/** Server-side browser history/bookmarks for the current device connection owner. */
public interface DeviceBrowserDataService {

    BrowserHistoryBatchResultVO uploadHistory(Long connectionId, BrowserHistoryBatchUploadDTO dto);

    List<BrowserHistoryEntryVO> listHistory(String keyword, Long deviceId, int limit,
                                            Long beforeVisitedAt, Long beforeId);

    void deleteHistory(String clientEntryId);

    int clearHistory(Long beforeVisitedAt);

    List<BrowserBookmarkVO> listBookmarks(String keyword, String folder);

    BrowserBookmarkVO saveBookmark(Long connectionId, BrowserBookmarkSaveDTO dto);

    void deleteBookmark(String clientBookmarkId);
}
