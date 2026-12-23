package com.buukle.agent.tasks.service;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.buukle.agent.tasks.dtvo.TaskArtifactVO;
import com.buukle.agent.tasks.dtvo.TaskVO;

import java.time.LocalDateTime;

public interface AgentTaskService {
    TaskVO submit(CreateTaskDTO dto, CallerAuth auth);

    TaskVO get(Long id, Integer logOffset, Integer toolLogOffset, CallerAuth auth);

    void stop(Long id, CallerAuth auth);

    /** Current-user task page: fixed created_by + tenant isolation. */
    PageResult<TaskVO> pageMine(String keyword, String status, Long instanceId,
                                int page, int size, Long tenantId, String username);

    TaskVO getMine(Long id, Integer logOffset, Integer toolLogOffset,
                   String username, Long tenantId);

    void stopMine(Long id, String username, Long tenantId);

    Page<TaskVO> page(String keyword, String status, LocalDateTime startTime, LocalDateTime endTime, int page, int size);

    /** Task artifact page (ownership filtered by created_by tenant). */
    Page<TaskArtifactVO> pageArtifacts(String keyword, Long taskId, int page, int size);

    /** Task artifact detail. */
    TaskArtifactVO getArtifact(Long id);

    /**
     * Event-driven nudge: a run reached a terminal state, so poll the RUNNING task bound to it
     * immediately instead of waiting for the next sweep.
     */
    void wakeByRun(Long runId);
}
