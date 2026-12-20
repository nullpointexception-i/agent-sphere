import {
  buildMessageNavTurns,
  markdownToPreviewText,
  resolveMessageNavActiveKey,
} from '@/features/chat/messageNav';

describe('message navigation model', () => {
  it('pairs each user message with the final assistant reply per run', () => {
    const turns = buildMessageNavTurns([
      {
        seq: 1,
        runId: 10,
        kind: 'user',
        content: { text: 'First question' },
      },
      {
        seq: 2,
        runId: 10,
        kind: 'assistant',
        content: { thinking: 'Working on it' },
      },
      {
        seq: 3,
        runId: 10,
        kind: 'assistant',
        content: { text: 'Final answer' },
      },
      {
        seq: 4,
        runId: 11,
        kind: 'user',
        content: { text: 'Second question' },
      },
      {
        seq: 5,
        runId: 11,
        kind: 'assistant',
        content: { text: 'Second final answer' },
      },
    ]);

    expect(turns).toHaveLength(2);
    expect(turns[0]).toMatchObject({
      key: 'run:10',
      userText: 'First question',
      replyText: 'Final answer',
    });
    expect(turns[1]).toMatchObject({
      key: 'run:11',
      userText: 'Second question',
      replyText: 'Second final answer',
    });
  });

  it('keeps image-only user turns and skips runs without a loaded user row', () => {
    const turns = buildMessageNavTurns([
      {
        seq: 1,
        runId: 21,
        kind: 'user',
        content: { images: [{ fileKey: 'file-1' }] },
      },
      {
        seq: 2,
        runId: 21,
        kind: 'assistant',
        content: { text: 'Image reply' },
      },
      {
        seq: 3,
        runId: 22,
        kind: 'assistant',
        content: { text: 'Orphan reply' },
      },
    ]);

    expect(turns).toHaveLength(1);
    expect(turns[0]).toMatchObject({
      key: 'run:21',
      userText: '',
      hasImages: true,
      replyText: 'Image reply',
    });
  });

  it('tracks the active turn from viewport-intersecting boxes', () => {
    const turns = buildMessageNavTurns([
      { seq: 1, runId: 1, kind: 'user', content: { text: 'One' } },
      { seq: 2, runId: 1, kind: 'assistant', content: { text: 'One reply' } },
      { seq: 3, runId: 2, kind: 'user', content: { text: 'Two' } },
      { seq: 4, runId: 2, kind: 'assistant', content: { text: 'Two reply' } },
    ]);
    const activeKey = resolveMessageNavActiveKey(
      turns,
      [
        { key: 'run:1', top: 70, bottom: 130 },
        { key: 'run:1', top: 170, bottom: 220 },
        { key: 'run:2', top: 260, bottom: 320 },
        { key: 'run:2', top: 400, bottom: 450 },
      ],
      0,
      300,
    );

    expect(activeKey).toBe('run:1');
  });

  it('returns no active turn when boxes are outside the viewport', () => {
    const turns = buildMessageNavTurns([
      { seq: 1, runId: 1, kind: 'user', content: { text: 'One' } },
    ]);
    expect(
      resolveMessageNavActiveKey(
        turns,
        [{ key: 'run:1', top: 320, bottom: 380 }],
        0,
        300,
      ),
    ).toBeUndefined();
  });

  it('converts markdown replies into clean preview text', () => {
    expect(
      markdownToPreviewText(
        '**Summary**\n\n- First item\n- Second item\n\n| A | B |\n| --- | --- |\n| 1 | 2 |',
      ),
    ).toBe('Summary\n\nFirst item\nSecond item\n\nA · B\n1 · 2');
  });
});
