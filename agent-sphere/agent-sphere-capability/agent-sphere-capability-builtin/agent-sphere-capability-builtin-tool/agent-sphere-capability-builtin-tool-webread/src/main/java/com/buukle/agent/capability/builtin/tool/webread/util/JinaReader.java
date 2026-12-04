package com.buukle.agent.capability.builtin.tool.webread.util;

import com.buukle.agent.capability.builtin.tool.webread.dtvo.dto.JinaReaderResponseDto;
import com.buukle.agent.capability.builtin.tool.webread.dtvo.vo.WebReadResultVO;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.config.SystemConfigKeys;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.constant.HttpHeaders;
import com.buukle.agent.util.json.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Jina Reader utility - calls the Jina Reader API to obtain Markdown
 * <p>
 * Get your Jina AI API key for free: https://jina.ai/?sui=apikey
 */
@Slf4j
@Component
public class JinaReader {

    private static final String HEADER_AUTHORIZATION = HttpHeaders.AUTHORIZATION;
    private static final String HEADER_CONTENT_TYPE = HttpHeaders.CONTENT_TYPE;
    private static final String HEADER_ACCEPT = HttpHeaders.ACCEPT;
    private static final String HEADER_ENGINE = "X-Engine";
    private static final String HEADER_RETURN_FORMAT = "X-Return-Format";
    private static final String HEADER_TIMEOUT = "X-Timeout";

    private static final String BEARER_PREFIX = HttpHeaders.BEARER_PREFIX;
    private static final String APPLICATION_JSON = HttpHeaders.APPLICATION_JSON;
    private static final String RETURN_FORMAT_MARKDOWN = "markdown";

    private static final String FIELD_URL = "url";

    private static final int STATUS_OK = 200;
    private static final int STATUS_ERROR = 500;

    private static final String MSG_MISSING_DATA = "Jina API response missing data field";
    private static final String MSG_API_STATUS = "Jina API returned status: ";
    private static final String MSG_API_ERROR = "Jina API error: ";

    private final HttpClient httpClient;
    private final String readerUrl;
    private final String engine;
    private final int readTimeout;
    private final int timeoutBuffer;
    private final SystemConfigSpi systemConfigSpi;

    public JinaReader(AgentRuntimeProperties properties, SystemConfigSpi systemConfigSpi) {
        var config = properties.getTool().getWebReadAdvanced();
        this.readerUrl = config.getJinaReaderUrl();
        this.engine = config.getJinaEngine();
        this.readTimeout = Math.max(10, config.getJinaReadTimeout());
        this.timeoutBuffer = Math.max(5, config.getJinaTimeoutBuffer());
        this.systemConfigSpi = systemConfigSpi;

        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(Math.max(5, config.getJinaConnectTimeout())))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    /**
     * Reads URL content through the Jina Reader API and converts it to Markdown
     *
     * @param url            URL to read
     * @param timeoutSeconds timeout in seconds
     * @return WebReadResultVO
     */
    public WebReadResultVO readUrl(String url, int timeoutSeconds) {
        if (timeoutSeconds <= 0) {
            timeoutSeconds = readTimeout;
        }

        String apiKey = systemConfigSpi.get(SystemConfigKeys.JINA_API_KEY, "");

        try {
            String jsonBody = JsonUtils.toJson(new JinaRequest(url));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(readerUrl))
                    .header(HEADER_AUTHORIZATION, BEARER_PREFIX + apiKey)
                    .header(HEADER_CONTENT_TYPE, APPLICATION_JSON)
                    .header(HEADER_ACCEPT, APPLICATION_JSON)
                    .header(HEADER_ENGINE, engine)
                    .header(HEADER_RETURN_FORMAT, RETURN_FORMAT_MARKDOWN)
                    .header(HEADER_TIMEOUT, String.valueOf(timeoutSeconds))
                    .timeout(Duration.ofSeconds(timeoutSeconds + timeoutBuffer))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() != STATUS_OK) {
                return new WebReadResultVO(response.statusCode(), "", "",
                        MSG_API_STATUS + response.statusCode());
            }

            JinaReaderResponseDto dto = JsonUtils.parse(response.body(), JinaReaderResponseDto.class);
            if (dto == null || dto.getData() == null) {
                return new WebReadResultVO(STATUS_ERROR, "", "", MSG_MISSING_DATA);
            }

            String markdown = dto.getData().getContent() != null ? dto.getData().getContent() : "";
            String title = dto.getData().getTitle() != null ? dto.getData().getTitle() : "";

            return new WebReadResultVO(STATUS_OK, markdown, title, null);
        } catch (Exception e) {
            log.warn("Jina API call failed for url: {}", url, e);
            return new WebReadResultVO(STATUS_ERROR, "", "", MSG_API_ERROR + e.getMessage());
        }
    }

    private record JinaRequest(String url) {
    }
}
