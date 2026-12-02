package com.buukle.agent.superagent.service.event;

/** Fired after a work item has been committed as QUEUED; wakes the Worker scheduler immediately. */
public record WorkerWorkItemQueuedEvent(Long workItemId) {
}
