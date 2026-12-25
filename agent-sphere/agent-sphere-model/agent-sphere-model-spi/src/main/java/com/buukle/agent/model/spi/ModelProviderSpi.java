package com.buukle.agent.model.spi;

import com.buukle.agent.model.dtvo.complete.LLMEvent;
import com.buukle.agent.model.dtvo.complete.LlmStreamStats;
import com.buukle.agent.model.dtvo.dto.CreateModelProviderDTO;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.vo.ModelProviderVO;

import java.util.List;
import java.util.function.Consumer;

public interface ModelProviderSpi {
    ModelProviderVO createProvider(CreateModelProviderDTO dto);

    ModelProviderVO getProvider(Long id);

    /**
     * Internal/runtime provider lookup that bypasses personal-owner matching after the caller has
     * validated the route/instance. Still tenant-scoped. UI/admin paths must use {@link #getProvider(Long)}.
     */
    ModelProviderVO getProviderForRuntime(Long id);

    /**
     * Internal/runtime provider lookup without personal-page scoping. Personal UI dropdowns
     * must use the explicit scope query on the service instead.
     */
    List<ModelProviderVO> listProviders(String keyword);

    long countProviders();

    ModelProviderVO updateProvider(Long id, CreateModelProviderDTO dto);

    void deleteProvider(Long id);

    void setActiveKey(Long id, Long apiKeyId);

    /**
     * Streaming LLM call with structured LLMEvent emission.
     * Emits TextDelta, ReasoningDelta, ToolInputStart/Delta/End, ToolCall events during streaming.
     * Calls onDone when the stream completes.
     */
    void stream(String company, String baseUrl, String apiKey, String modelName,
                ChatCompletionRequestDTO request,
                Consumer<LLMEvent> onEvent, Runnable onDone);

    /**
     * Same as {@link #stream} but returns transport retry statistics.
     * Implementations that do not track retries can use the default.
     */
    default LlmStreamStats streamWithStats(String company, String baseUrl, String apiKey,
                                           String modelName,
                                           ChatCompletionRequestDTO request,
                                           Consumer<LLMEvent> onEvent, Runnable onDone) {
        stream(company, baseUrl, apiKey, modelName, request, onEvent, onDone);
        return LlmStreamStats.firstAttempt();
    }
}
