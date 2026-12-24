package com.buukle.agent.instance.service.util;

import com.buukle.agent.instance.dtvo.vo.RunAttachment;

import java.util.List;

/**
 * Legacy entry point for browser screenshot references.
 *
 * @deprecated use {@link TimelineImageRefExtractor#extract(String)} which covers all timeline images.
 */
@Deprecated
public final class ScreenshotRefParser {

    private ScreenshotRefParser() {
    }

    /** Kept as a thin delegate so existing callers/tests continue to work. */
    @Deprecated
    public static List<RunAttachment> extractScreenshotImages(String artifact) {
        return TimelineImageRefExtractor.extract(artifact);
    }
}
