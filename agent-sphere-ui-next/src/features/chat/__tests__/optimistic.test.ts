import {
  isOptimisticMessageMatched,
  mergeOptimisticTimelineRows,
  type OptimisticUserMessage,
  removeSettledOptimisticMessages,
} from '@/features/chat/optimistic';

function userMessage(
  overrides: Partial<OptimisticUserMessage> = {},
): OptimisticUserMessage {
  return {
    id: 'optimistic-1',
    sessionId: 10,
    text: 'Hello',
    attachments: [],
    baselineSeq: 5,
    status: 'pending',
    createdAt: 1,
    ...overrides,
  };
}

describe('optimistic message model', () => {
  it('inserts the optimistic message before newer persisted rows', () => {
    const rows = [
      { seq: 4, kind: 'user', content: { text: 'Old user' } },
      { seq: 5, kind: 'assistant', content: { text: 'Old reply' } },
      { seq: 7, kind: 'assistant', content: { text: 'Reasoning' } },
    ];
    const merged = mergeOptimisticTimelineRows(
      rows,
      [userMessage({ baselineSeq: 5 })],
      10,
    );
    expect(merged.map((row) => row.seq ?? row.localKey)).toEqual([
      4,
      5,
      'optimistic-1',
      7,
    ]);
  });

  it('reconciles by timeline seq, run id, or text after baseline', () => {
    const message = userMessage({ baselineSeq: 10, runId: 22 });
    expect(
      isOptimisticMessageMatched(message, [
        { seq: 11, kind: 'user', content: { text: 'Hello' } },
      ]),
    ).toBe(true);
    expect(
      isOptimisticMessageMatched(message, [
        { seq: 9, kind: 'user', content: { text: 'Hello' } },
      ]),
    ).toBe(false);
    expect(
      isOptimisticMessageMatched(message, [
        { seq: 11, kind: 'user', runId: 22, content: { text: 'Other' } },
      ]),
    ).toBe(true);

    const settled = removeSettledOptimisticMessages(
      [message],
      [{ seq: 11, kind: 'user', content: { text: 'Hello' } }],
    );
    expect(settled).toEqual([]);
  });

  it('keeps optimistic rows hidden from other sessions', () => {
    const rows = [{ seq: 3, kind: 'assistant', content: { text: 'Hi' } }];
    expect(mergeOptimisticTimelineRows(rows, [userMessage()], 11)).toEqual(
      rows,
    );
  });
});
