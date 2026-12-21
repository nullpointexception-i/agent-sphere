import {
  appendLocalChunk,
  applyAgentStreamEvent,
  beginAgentStream,
  cancelAgentStream,
  failAgentStream,
  finalizeAgentStream,
  peekAgentStream,
  resetAgentStream,
} from '@/features/collab/agentStreamStore';

const CONVERSATION = 44;

function streamEvent(patch: Record<string, unknown>) {
  return { conversationId: CONVERSATION, ...patch };
}

describe('agentStreamStore', () => {
  beforeEach(() => {
    resetAgentStream(CONVERSATION);
  });

  it('starts in waiting phase after the user sends', () => {
    beginAgentStream(CONVERSATION);
    expect(peekAgentStream(CONVERSATION)?.phase).toBe('waiting');
  });

  it('accumulates thinking and reply deltas in order', () => {
    beginAgentStream(CONVERSATION);
    applyAgentStreamEvent(
      streamEvent({ phase: 'thinking', delta: 'plan', runId: 7, streamSeq: 1 }),
    );
    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'hello', runId: 7, streamSeq: 2 }),
    );
    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: '!', runId: 7, streamSeq: 3 }),
    );

    const state = peekAgentStream(CONVERSATION);
    expect(state?.phase).toBe('reply');
    expect(state?.thinking).toBe('plan');
    expect(state?.reply).toBe('hello!');
    expect(state?.runId).toBe(7);
  });

  it('ignores stale fragments by stream sequence and restarts on a new run', () => {
    beginAgentStream(CONVERSATION);
    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'old', runId: 7, streamSeq: 5 }),
    );
    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'dup', runId: 7, streamSeq: 5 }),
    );
    expect(peekAgentStream(CONVERSATION)?.reply).toBe('old');

    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'new', runId: 9, streamSeq: 1 }),
    );
    let state = peekAgentStream(CONVERSATION);
    expect(state?.runId).toBe(9);
    expect(state?.reply).toBe('');

    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'new', runId: 9, streamSeq: 2 }),
    );
    state = peekAgentStream(CONVERSATION);
    expect(state?.reply).toBe('new');
  });

  it('handles tool, awaiting and terminal statuses', () => {
    beginAgentStream(CONVERSATION);
    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'draft', runId: 7, streamSeq: 1 }),
    );
    applyAgentStreamEvent(
      streamEvent({
        phase: 'status',
        streamStatus: 'tool_pending',
        toolName: 'dispatch_worker',
        displayName: 'Dispatch',
        runId: 7,
      }),
    );
    expect(peekAgentStream(CONVERSATION)?.phase).toBe('tool');

    applyAgentStreamEvent(
      streamEvent({
        phase: 'status',
        streamStatus: 'awaiting_user',
        runId: 7,
      }),
    );
    expect(peekAgentStream(CONVERSATION)?.phase).toBe('awaiting');

    applyAgentStreamEvent(
      streamEvent({
        phase: 'status',
        streamStatus: 'failed',
        errorMessage: 'Timeout',
        runId: 7,
      }),
    );
    const state = peekAgentStream(CONVERSATION);
    expect(state?.phase).toBe('failed');
    expect(state?.errorMessage).toBe('Timeout');
  });

  it('renders local chunks before server events without rewinding', () => {
    appendLocalChunk(CONVERSATION, {
      taskId: 31,
      agentId: 14,
      phase: 'reply',
      delta: 'full local answer',
    });
    expect(peekAgentStream(CONVERSATION)?.reply).toBe('full local answer');

    applyAgentStreamEvent(
      streamEvent({ phase: 'reply', delta: 'full', runId: 7, streamSeq: 1 }),
    );
    expect(peekAgentStream(CONVERSATION)?.reply).toBe('full local answer');
  });

  it('ignores local chunks after finalization and replaces on a new task', () => {
    appendLocalChunk(CONVERSATION, {
      taskId: 31,
      phase: 'reply',
      delta: 'old task',
    });
    appendLocalChunk(CONVERSATION, {
      taskId: 32,
      phase: 'reply',
      delta: 'new task',
    });
    expect(peekAgentStream(CONVERSATION)?.taskId).toBe(32);

    finalizeAgentStream(CONVERSATION, 12);
    appendLocalChunk(CONVERSATION, {
      taskId: 32,
      phase: 'reply',
      delta: 'late',
    });
    expect(peekAgentStream(CONVERSATION)?.reply).toBe('new task');
  });

  it('supports explicit fail, cancel and reset', () => {
    beginAgentStream(CONVERSATION);
    failAgentStream(CONVERSATION, 'send failed');
    expect(peekAgentStream(CONVERSATION)?.phase).toBe('failed');

    resetAgentStream(CONVERSATION);
    expect(peekAgentStream(CONVERSATION)).toBeUndefined();

    beginAgentStream(CONVERSATION);
    cancelAgentStream(CONVERSATION);
    expect(peekAgentStream(CONVERSATION)?.phase).toBe('cancelled');
    expect(peekAgentStream(CONVERSATION)?.finalized).toBe(true);
  });
});
