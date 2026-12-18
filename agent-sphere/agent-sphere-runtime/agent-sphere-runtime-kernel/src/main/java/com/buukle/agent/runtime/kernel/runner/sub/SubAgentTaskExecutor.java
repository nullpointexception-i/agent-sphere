package com.buukle.agent.runtime.kernel.runner.sub;

import com.buukle.agent.runtime.kernel.port.SubRunExecutionContext;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;

import java.util.List;
import java.util.Map;

/** Executes one delegate task (builds its tool/system prompt/envelope and invokes the sub-runner). */
@FunctionalInterface
public interface SubAgentTaskExecutor {
    SubRunOutcome execute(DelegateTask task, Map<String, SubRunOutcome> upstream, Long subAgentRunId,
                          String displayName, SubRunExecutionContext parentCtx, List<RuntimeTool> tools);
}
