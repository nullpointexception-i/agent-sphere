package com.buukle.agent.runtime.kernel.port;

import com.buukle.agent.instance.dtvo.vo.CapabilityFullVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.tool.catalog.RuntimeToolCatalog;
import com.buukle.agent.runtime.kernel.tool.catalog.ToolActivationRegistry;
import lombok.Builder;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

@Data
@Builder
public class KernelContext implements Serializable {
    private InstanceVO agentInstance;
    private SessionVO session;
    private RunVO run;
    private List<CapabilityFullVO> capabilities;
    /** Current active tools sent to the model. */
    private List<RuntimeTool> tools;
    /** Complete permission-filtered tool catalog for this run. */
    private RuntimeToolCatalog toolCatalog;
    /** Active tool state and load/unload persistence bridge. */
    private ToolActivationRegistry toolActivation;
    private ModelRouteFullVO modelRoute;
    private List<ModelRouteFullVO> fallbackRoutes;
    private String userMessage;
    /** Non-null when this wake resumes an approved L2 tool batch. */
    private String approvalResumeId;
    /** True when resuming an interrupted run after server restart. */
    private boolean recoveryResume;
    /** True when re-entering the loop after an LLM transient failure (WAITING + kind=LLM_RETRY). */
    private boolean retryResume;
    /** Reasoning effort fixed for this run (V118). */
    private String reasoningEffort;
    /** Reasoning budget fixed for this run (Qwen, V118). */
    private Integer reasoningBudgetTokens;
    /** Suspension claim being resumed; acknowledged only after the resumed turn is assembled (V218). */
    private Long resumeSuspensionId;
    /** Execution fence of the resumed run (V218). */
    private Long resumeFence;
    /** Active execution fence of this run, stamped on runtime events for stale-listener rejection. */
    private Long executionFence;
}
