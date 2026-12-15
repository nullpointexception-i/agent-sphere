package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.instance.dtvo.dto.BackgroundJobNotificationPayload;
import com.buukle.agent.runtime.kernel.port.vo.PreparedAttachment;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The notification must carry the screenshot image (by fileKey) so the model sees it. */
class BackgroundNotificationDeliveryServiceTest {

    @Test
    void attachesScreenshotFileFromTheJobResult() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("{\"success\":true,\"data\":{\"screenshot\":"
                        + "{\"fileKey\":\"shot-1\",\"contentType\":\"image/png\"}}}")
                .build();

        List<PreparedAttachment> attachments =
                BackgroundNotificationDeliveryService.screenshotAttachments(payload);

        assertEquals(List.of(new PreparedAttachment("shot-1", "image/png")), attachments);
    }

    @Test
    void ignoresResultsWithoutAScreenshot() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("{\"success\":true,\"data\":{\"url\":\"https://example.com/\"}}")
                .build();

        assertTrue(BackgroundNotificationDeliveryService.screenshotAttachments(payload).isEmpty());
    }

    @Test
    void ignoresMalformedResults() {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId("job-1")
                .resultJson("not-json")
                .build();

        assertTrue(BackgroundNotificationDeliveryService.screenshotAttachments(payload).isEmpty());
    }
}
