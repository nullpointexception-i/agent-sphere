package com.buukle.agent.instance.spi;

import com.buukle.agent.instance.dtvo.dto.TimelineRefQuery;

/**
 * Unified Timeline (flattened display index) contract:
 * session-level seq allocation, row recording/closing, keyset paged reads (body resolution).
 */
public interface AgentTimelineSpi {

    /** Allocate a session-level monotonic seq (Redis INCR, never reset). */
    long nextSeq(Long sessionId);

    /**
     * Record one timeline row (returns the allocated seq).
     */
    long record(Long sessionId, Long runId, String kind, String subtype, String state, String title,
                Long refRunId, Long refInteractionId, Long refToolCallId,
                Long refSubAgentRunId, Long refClarificationId);

    /** Record a tool approval row (refApprovalId points to agent_tool_approval.id). */
    long recordApproval(Long sessionId, Long runId, String kind, String subtype, String state, String title,
                        Long refRunId, Long refApprovalId);

    /**
     * Update a row's state/title (idempotent; skipped when state is empty).
     */
    void update(Long sessionId, Long seq, String state, String subtype, String title);

    /** Backfill the LLM interaction record id referenced by a row (the recorder fills it in after each turn's LLM call is persisted; one row per turn). */
    void updateRefInteractionId(Long sessionId, Long seq, Long interactionId);

    /** Backfill the compaction record id of a COMPACTION row (body resolved from agent_compact_record.summary_after). */
    void updateRefCompactId(Long sessionId, Long seq, Long compactRecordId);

    /**
     * Find the seq of the most recent row by run + kind + ref; returns null when absent.
     *
     * <p>Used by TimelineRecorder as a DB fallback when the in-process Map misses: across
     * replicas/restarts it still converges PENDING→ANSWERED and RUNNING→COMPLETED onto the same row.
     */
    Long findLatestSeq(TimelineRefQuery query);

    /** Find the state of the most recent row by run + kind + ref; returns null when absent. */
    String findLatestState(TimelineRefQuery query);

    /** Update the header row state for a sub-agent run id (closes it when sub_agent_run ends). */
    void updateBySubAgentRun(Long subAgentRunId, String state);

    /** Record a USER row backed by an active-run input message (body/status resolved from agent_input_message). */
    long recordInputMessage(Long sessionId, Long anchorRunId, String subtype, String state, Long refInputMessageId);

    /** Update an active-run input USER row in place (state/subtype/title and optional consumed run id). */
    void updateInputMessage(Long sessionId, Long seq, String state, String subtype, String title, Long runId);

    /**
     * Create or reuse the assistant row for an LLM interaction record.
     *
     * <p>(ref_run_id, ref_interaction_id) is unique: after a restart/across replicas the same turn is
     * reused directly instead of creating a second empty bubble.
     */
    long recordAssistantByInteraction(Long sessionId, Long runId, Long interactionId);

    /** Close all assistant rows of this run that are still RUNNING (terminal-state fallback). */
    int closeRunningAssistant(Long sessionId, Long runId, String state);

    /** Find the seq of the assistant row by ref_interaction_id; returns null when absent. */
    Long findSeqByInteraction(Long runId, Long interactionId);

    /**
     * Record a background job card row (kind=background_job) and return its seq.
     * A job owns exactly one timeline row, updated in place by {@link #updateBackgroundJob}.
     */
    long recordBackgroundJob(Long sessionId, Long runId, String state, String subtype, String title,
                             Long refToolCallId, String refJobId);

    /** Update the existing background job card row for a job id (idempotent). */
    void updateBackgroundJob(Long sessionId, String refJobId, String state, String subtype, String title);

    /**
     * Convert the running TOOL row of a tool call into its BACKGROUND_JOB card in place (same seq).
     * Falls back to creating a new background job row when the TOOL row is absent.
     */
    void promoteToolRowToBackgroundJob(Long sessionId, Long runId, Long refToolCallId, String refJobId,
                                       String state, String subtype, String title);

    /**
     * Keyset paging read: beforeSeq=scroll back (older), afterSeq=reconnect catch-up (newer), both empty=latest page;
     * returns the page (with bodies already resolved from ref).
     */
    com.buukle.agent.instance.dtvo.vo.SessionTimelinePageVO page(Long sessionId, Long beforeSeq, Long afterSeq, int limit);
}