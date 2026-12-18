package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.SubAgentMessageDTO;
import com.buukle.agent.instance.dtvo.vo.AgentSubAgentRunVO;
import com.buukle.agent.instance.dtvo.vo.SubAgentTimelineItemVO;

import java.util.List;

public interface AgentSubAgentRunSpi {
    AgentSubAgentRunVO start(Long sessionId, Long runId, Long parentRunId, String parentToolCallId,
                             String agentType, String agentRef, String displayName);

    /** Start a run with DAG/group correlation metadata. */
    AgentSubAgentRunVO start(Long sessionId, Long runId, Long parentRunId, String parentToolCallId,
                             String agentType, String agentRef, String displayName,
                             String groupId, String taskKey);

    void finish(Long id, String status);

    /** Persist the terminal outcome (status, final content, error attribution, duration). */
    void finishResult(Long id, String status, String resultText, String errorCategory,
                      String errorMessage, Long durationMs);

    void markRunning(Long id);

    void replaceMessages(Long subAgentRunId, List<SubAgentMessageDTO> messages);

    List<SubAgentMessageDTO> listMessages(Long subAgentRunId);

    AgentSubAgentRunVO getById(Long id);

    List<AgentSubAgentRunVO> listBySession(Long sessionId);

    List<AgentSubAgentRunVO> listByRun(Long runId);

    List<AgentSubAgentRunVO> listByGroup(String groupId);

    List<AgentSubAgentRunVO> listRunningBySession(Long sessionId);

    /** Chronological stream of interactions + tool_calls under this sub-agent run (ascending by created_at). */
    List<SubAgentTimelineItemVO> timeline(Long subAgentRunId);
}
