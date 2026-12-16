package com.buukle.agent.runtime.orchestration.chrome;

import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Action-specific background task summaries shown on the timeline card. */
class ChromeCallbackRelayTest {

    private static final String GET_CONTENT_RECOVERY = "{\"failKey\":\"1831|4354|null|getContent|\"}";

    @Test
    void navigateSummaryIncludesTheUrl() {
        ObjectNode data = JsonUtils.getMapper().createObjectNode();
        data.put("url", "https://example.com/page");
        ChromeCallbackDTO body = new ChromeCallbackDTO();
        body.setSuccess(true);
        body.setMethod("navigate");
        body.setData(data);

        assertEquals("Opened https://example.com/page", ChromeCallbackRelay.buildResultSummary(body, null));
    }

    @Test
    void getContentSummaryUsesRecoveryActionAndPageTitle() {
        ObjectNode data = JsonUtils.getMapper().createObjectNode();
        data.put("_title", "Example Domain");
        ChromeCallbackDTO body = new ChromeCallbackDTO();
        body.setSuccess(true);
        body.setData(data);

        assertEquals("Page read: Example Domain",
                ChromeCallbackRelay.buildResultSummary(body, GET_CONTENT_RECOVERY));
    }

    @Test
    void getContentSummaryIgnoresDesktopExecutionMethodAndUsesRecoveryAction() {
        ObjectNode data = JsonUtils.getMapper().createObjectNode();
        data.put("_title", "Example Domain");
        ChromeCallbackDTO body = new ChromeCallbackDTO();
        body.setSuccess(true);
        body.setMethod("dom");
        body.setData(data);

        assertEquals("Page read: Example Domain",
                ChromeCallbackRelay.buildResultSummary(body, GET_CONTENT_RECOVERY));
    }

    @Test
    void screenshotSummaryIncludesDimensionsAndFormat() {
        ObjectNode data = JsonUtils.getMapper().createObjectNode();
        ObjectNode shot = data.putObject("screenshot");
        shot.put("width", 1264);
        shot.put("height", 675);
        shot.put("contentType", "image/png");
        ChromeCallbackDTO body = new ChromeCallbackDTO();
        body.setSuccess(true);
        body.setMethod("screenshot");
        body.setData(data);

        assertEquals("Screenshot 1264x675 (PNG)", ChromeCallbackRelay.buildResultSummary(body, null));
    }

    @Test
    void failureSummaryUsesTheError() {
        ChromeCallbackDTO body = ChromeCallbackDTO.fail("cmd-1", "detached frame");

        assertEquals("detached frame", ChromeCallbackRelay.buildResultSummary(body, null));
    }

    @Test
    void unknownActionFallsBackToTheGenericLabel() {
        ObjectNode data = JsonUtils.getMapper().createObjectNode();
        data.put("unchanged", true);
        ChromeCallbackDTO body = new ChromeCallbackDTO();
        body.setSuccess(true);
        body.setData(data);

        assertEquals("Chrome action completed", ChromeCallbackRelay.buildResultSummary(body, null));
    }
}
