package com.buukle.agent.common.chrome;

/** Renders a Chrome callback into the model-visible tool result JSON (implemented by the Chrome builtin tool). */
public interface ChromeCallbackResultSpi {

    /**
     * @param callback callback received from the extension
     * @param recoveryJson job recovery metadata stored at dispatch time (may carry the consecutive-failure key)
     * @return tool result JSON string matching the synchronous ChromeResultVO shape
     */
    String renderCallbackResult(ChromeCallbackDTO callback, String recoveryJson);
}
