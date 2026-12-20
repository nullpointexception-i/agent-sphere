import {
  appendCompactionStreamDelta,
  appendStreamingDelta,
  applyCompactionStatus,
  COMPACTION_STATE,
  classifyStreamDelta,
  compactionSeq,
  compactionStatusState,
  isContentDeltaEvent,
  isTerminalRunEvent,
  mergeCompactionStreamRows,
  parseRuntimeEnvelope,
  parseStreamKey,
  pruneCompactionStreams,
  pruneStreamingDeltas,
} from '@/models/chatStream';
import {
  buildContextSegments,
  buildContextTrend,
  contextCategoriesInGroup,
  contextCategoryPercent,
  formatContextRecordedAt,
  formatTrendTime,
  normalizeContextCategories,
} from '@/models/context';
import {
  flattenTimelinePages,
  highestTimelineSeq,
  isBackgroundPromptRow,
  isInternalToolRow,
  mergeTimelinePages,
  rowImages,
  rowState,
  rowText,
  visibleTimelineRows,
} from '@/models/timeline';

describe('timeline model', () => {
  it('extracts text from different row content shapes', () => {
    expect(rowText({ content: { text: 'hello' } })).toBe('hello');
    expect(rowText({ content: { reply: 'assistant' } })).toBe('assistant');
    expect(rowText({ content: { replyContent: 'world' } })).toBe('world');
    expect(rowText({ content: {} })).toBe('');
  });

  it('extracts attachment images from row content', () => {
    expect(
      rowImages({
        content: {
          images: [
            { fileKey: 'k1', contentType: 'image/png' },
            { fileKey: 'k2' },
            'k3',
            { fileKey: '' },
          ],
        },
      }),
    ).toEqual([
      { fileKey: 'k1', contentType: 'image/png' },
      { fileKey: 'k2', contentType: undefined },
      { fileKey: 'k3' },
    ]);
  });

  it('filters internal tool rows and background prompts', () => {
    const rows = [
      { seq: 1, kind: 'user', content: { text: 'hi' } },
      { seq: 2, kind: 'tool', content: { toolName: 'builtin_12' } },
      {
        seq: 3,
        kind: 'user',
        content: { text: 'bg', promptSource: 'BACKGROUND' },
      },
      { seq: 4, kind: 'assistant', content: { text: 'done' } },
    ];
    expect(isInternalToolRow(rows[1])).toBe(true);
    expect(isBackgroundPromptRow(rows[2])).toBe(true);
    expect(visibleTimelineRows(rows).map((row) => row.seq)).toEqual([1, 4]);
  });

  it('hides waiting run status rows except LLM retry rows', () => {
    const rows = [
      { seq: 1, kind: 'run_status', state: 'WAITING' },
      { seq: 2, kind: 'run_status', state: 'RESUMED', subtype: 'RESUMED' },
      {
        seq: 3,
        kind: 'run_status',
        state: 'RESUMED',
        subtype: 'LLM_RETRY',
      },
      { seq: 4, kind: 'tool', state: 'RUNNING' },
    ];
    expect(visibleTimelineRows(rows).map((row) => row.seq)).toEqual([3, 4]);
  });

  it('resolves run status state from the row snapshot', () => {
    expect(
      rowState({ kind: 'run_status', state: 'RUNNING', content: {} }),
    ).toBe('RUNNING');
    expect(rowState({ kind: 'tool', content: { state: 'completed' } })).toBe(
      'completed',
    );
  });

  it('flattens pages sorted by seq and removes duplicate rows', () => {
    const pages = [
      {
        rows: [
          { seq: 4, content: { text: 'four latest' } },
          { seq: 3, content: { text: 'latest' } },
        ],
      },
      {
        rows: [{ seq: 3, content: { text: 'stale' } }, { seq: 2 }, { seq: 1 }],
      },
    ];
    const rows = flattenTimelinePages(pages);
    expect(rows.map((row) => row.seq)).toEqual([1, 2, 3, 4]);
    expect(rows[2].content?.text).toBe('latest');
    expect(rows[3].content?.text).toBe('four latest');
  });

  it('merges incoming rows in place and appends unseen rows to the latest page', () => {
    const pages = [
      {
        rows: [{ seq: 2, state: 'RUNNING', content: { text: 'old' } }],
        hasMore: true,
        oldestSeq: 2,
        newestSeq: 2,
      },
      { rows: [{ seq: 1 }], hasMore: false, oldestSeq: 1, newestSeq: 1 },
    ];
    const merged = mergeTimelinePages(pages, [
      { seq: 2, state: 'COMPLETED', content: { reply: 'final' } },
      { seq: 3, state: 'RUNNING', content: { reply: '' } },
      { seq: 4, state: 'COMPLETED', content: { reply: 'newest' } },
    ]);
    expect(merged[0].rows?.map((row) => row.seq)).toEqual([2, 3, 4]);
    expect(merged[0].rows?.[0]).toMatchObject({
      state: 'COMPLETED',
      content: { text: 'old', reply: 'final' },
    });
    expect(merged[0].newestSeq).toBe(4);
    expect(merged[1].rows?.map((row) => row.seq)).toEqual([1]);
    expect(highestTimelineSeq(merged[0].rows)).toBe(4);
  });
});

describe('runtime stream model', () => {
  it('parses event envelope and classifies content deltas', () => {
    const envelope = parseRuntimeEnvelope(
      JSON.stringify({ eventType: 'CONTENT', data: { delta: 'abc' } }),
      'message',
    );
    expect(envelope.eventType).toBe('CONTENT');
    expect(
      isContentDeltaEvent(envelope.eventType || '', envelope.data || {}),
    ).toBe(true);
    expect(
      isContentDeltaEvent('REASONING', { reasoningSubType: 'content' }),
    ).toBe(false);
    expect(isTerminalRunEvent('RUN_STATUS', { status: 'run_completed' })).toBe(
      true,
    );
    expect(isTerminalRunEvent('RUN_STATUS', { status: 'run_running' })).toBe(
      false,
    );
  });

  it('handles malformed envelopes without throwing', () => {
    const envelope = parseRuntimeEnvelope('not-json', 'heartbeat');
    expect(envelope.eventType).toBe('heartbeat');
    expect(envelope.data).toEqual({});
  });

  it('classifies main assistant content and reasoning deltas', () => {
    expect(
      classifyStreamDelta('content_token', {
        seq: 7,
        kind: 'assistant',
        response: 'hello',
      }),
    ).toEqual({
      kind: 'content',
      field: 'reply',
      key: 'seq-7',
      text: 'hello',
    });
    expect(
      classifyStreamDelta('reasoning_token', {
        seq: 7,
        kind: 'assistant',
        reasoningType: 'llm',
        response: 'thinking',
      }),
    ).toEqual({
      kind: 'reasoning',
      field: 'thinking',
      key: 'seq-7',
      text: 'thinking',
    });
  });

  it('ignores sub-agent, system reasoning, and marks compaction streams', () => {
    expect(
      classifyStreamDelta('content_token', {
        seq: 7,
        kind: 'assistant',
        subAgentRunId: 9,
        response: 'sub',
      }),
    ).toBeNull();
    expect(
      classifyStreamDelta('reasoning_token', {
        seq: 7,
        kind: 'assistant',
        reasoningType: 'system',
        response: 'status',
      }),
    ).toBeNull();
    expect(
      classifyStreamDelta('content_token', {
        seq: 12,
        kind: 'compaction',
        reasoningSubType: 'compaction_output',
        response: 'summary',
      })?.kind,
    ).toBe('compaction');
    expect(
      classifyStreamDelta('reasoning_token', {
        seq: 12,
        kind: 'compaction',
        reasoningSubType: 'compaction_running',
        response: 'Compacting',
      }),
    ).toBeNull();
    expect(
      isTerminalRunEvent('reasoning_token', {
        seq: 12,
        kind: 'compaction',
        reasoningSubType: 'compaction_completed',
      }),
    ).toBe(false);
  });

  it('tracks live compaction status and streamed summary tokens', () => {
    expect(
      compactionStatusState({ reasoningSubType: 'compaction_running' }),
    ).toBe(COMPACTION_STATE.RUNNING);
    expect(
      compactionStatusState({ reasoningSubType: 'compaction_completed' }),
    ).toBe(COMPACTION_STATE.COMPLETED);
    expect(
      compactionStatusState({ reasoningSubType: 'compaction_failed' }),
    ).toBe(COMPACTION_STATE.FAILED);
    expect(compactionSeq({ seq: 12 })).toBe(12);
    expect(compactionSeq({ seq: 0 })).toBeNull();

    let streams = applyCompactionStatus({}, 12, COMPACTION_STATE.RUNNING);
    streams = appendCompactionStreamDelta(streams, 12, 'part-one');
    streams = appendCompactionStreamDelta(streams, 12, 'part-two');
    expect(streams['12']).toMatchObject({
      seq: 12,
      state: COMPACTION_STATE.RUNNING,
      text: 'part-onepart-two',
    });

    const merged = mergeCompactionStreamRows(
      [{ seq: 1, kind: 'user', state: 'COMPLETED', content: { text: 'hi' } }],
      streams,
    );
    expect(merged.map((row) => row.seq)).toEqual([1, 12]);
    expect(merged[1]).toMatchObject({
      kind: 'compaction',
      state: COMPACTION_STATE.RUNNING,
      content: { state: COMPACTION_STATE.RUNNING, text: 'part-onepart-two' },
    });
    expect(pruneCompactionStreams(streams, merged)).toBe(streams);

    streams = applyCompactionStatus(streams, 12, COMPACTION_STATE.COMPLETED);
    const persisted = [
      {
        seq: 12,
        kind: 'compaction',
        state: 'COMPLETED',
        content: { state: 'COMPLETED', text: 'authoritative summary' },
      },
    ];
    const mergedCompleted = mergeCompactionStreamRows(persisted, streams);
    expect(mergedCompleted[0].content?.text).toBe('authoritative summary');
    expect(pruneCompactionStreams(streams, persisted)).toEqual({});
  });

  it('appends and prunes streaming deltas', () => {
    let state = appendStreamingDelta({}, 'seq-7', 'reply', 'hel');
    state = appendStreamingDelta(state, 'seq-7', 'reply', 'lo');
    state = appendStreamingDelta(state, 'seq-7', 'thinking', 'why');
    expect(state['seq-7']).toEqual({ reply: 'hello', thinking: 'why' });
    expect(parseStreamKey('seq-7')).toBe(7);
    expect(parseStreamKey('live')).toBeNull();

    const same = pruneStreamingDeltas(state, [
      { seq: 7, kind: 'assistant', content: { reply: '' } },
    ]);
    expect(same).toBe(state);

    const pruned = pruneStreamingDeltas(state, [
      { seq: 7, kind: 'assistant', content: { reply: 'authoritative' } },
    ]);
    expect(pruned).toEqual({});
  });
});

describe('context model', () => {
  it('merges duplicate categories and drops unknown or empty entries', () => {
    const categories = normalizeContextCategories([
      { key: 'messages', tokens: 100 },
      { key: 'messages', tokens: 50 },
      { key: 'tools', tokens: 200 },
      { key: 'secret', tokens: 999 },
      { key: 'summary', tokens: 0 },
    ]);
    expect(categories).toEqual([
      { key: 'tools', tokens: 200 },
      { key: 'messages', tokens: 150 },
    ]);
    expect(contextCategoryPercent(categories[0], 350)).toBe(57.1);
  });

  it('builds chronological trend points with deltas and turn numbers', () => {
    const points = buildContextTrend([
      {
        interactionId: 1,
        runId: 10,
        turnNo: 1,
        promptTokens: 100,
        createdAt: '2026-01-02 03:04:05',
      },
      {
        interactionId: 2,
        runId: 10,
        turnNo: 2,
        promptTokens: '150',
        createdAt: null,
      },
      { interactionId: 3, runId: 10, turnNo: 3, promptTokens: 0 },
    ]);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({
      turnNo: 1,
      promptTokens: 100,
      deltaTokens: null,
      heightPercent: 66.7,
    });
    expect(points[1]).toMatchObject({
      turnNo: 2,
      promptTokens: 150,
      deltaTokens: 50,
      heightPercent: 100,
    });
    expect(formatTrendTime('2026-01-02 03:04:05')).toBe('01-02 03:04');
    expect(formatTrendTime(null)).toBe('-');
    expect(formatContextRecordedAt('2026-12-20 04:46:41')).toBe(
      '2026-12-20 04:46:41',
    );
    expect(formatContextRecordedAt('2026-12-20T04:46:41.123')).toBe(
      '2026-12-20 04:46:41',
    );
  });

  it('groups categories and scales segments by the context window', () => {
    const categories = normalizeContextCategories([
      { key: 'tools', tokens: 200 },
      { key: 'messages', tokens: 100 },
      { key: 'system', tokens: 50 },
    ]);
    expect(
      contextCategoriesInGroup(categories, 'used').map((c) => c.key),
    ).toEqual(['messages']);
    expect(
      contextCategoriesInGroup(categories, 'setup').map((c) => c.key),
    ).toEqual(['tools', 'system']);
    const segments = buildContextSegments(categories, 1000, 350);
    expect(segments[0]).toMatchObject({
      key: 'tools',
      tokens: 200,
      widthPercent: 20,
      usedPercent: 57.1,
    });
  });
});
