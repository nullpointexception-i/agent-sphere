import {
  approvalDecisionOptions,
  type CollabCardView,
  cardStatusLabelId,
  cardStatusTone,
  parseCardContent,
  parseClarificationAnswer,
  parseClarificationOptions,
  parseDecisions,
  parseToolCalls,
  toolCallArgsLabel,
} from '../cardModel';
import {
  COLLAB_CARD_ARGS_MAX_LENGTH,
  COLLAB_CARD_STATUS,
  COLLAB_CARD_TYPE,
} from '../constants';

describe('collab card model', () => {
  it('parses structured card content and rejects plain text', () => {
    expect(
      parseCardContent({
        type: 'CARD',
        content: { cardType: COLLAB_CARD_TYPE.ROUTER_APPROVAL, title: 'T' },
      }),
    ).toEqual({ cardType: COLLAB_CARD_TYPE.ROUTER_APPROVAL, title: 'T' });
    expect(
      parseCardContent({
        type: 'CARD',
        content: JSON.stringify({ cardType: COLLAB_CARD_TYPE.TASK_RESULT }),
      }),
    ).toEqual({ cardType: COLLAB_CARD_TYPE.TASK_RESULT });
    expect(
      parseCardContent({ type: 'TEXT', content: { text: 'hello' } }),
    ).toBeNull();
    expect(parseCardContent({ type: 'CARD', content: 'not-json' })).toBeNull();
    expect(parseCardContent(null)).toBeNull();
  });

  it('maps card statuses to labels and tones', () => {
    expect(cardStatusLabelId(COLLAB_CARD_STATUS.PENDING)).toBe(
      'collab.card.status.pending',
    );
    expect(cardStatusLabelId(COLLAB_CARD_STATUS.ANSWERED)).toBe(
      'collab.card.status.answered',
    );
    expect(cardStatusLabelId('unknown')).toBe('collab.card.status.unknown');
    expect(cardStatusTone(COLLAB_CARD_STATUS.PENDING)).toBe('pending');
    expect(cardStatusTone(COLLAB_CARD_STATUS.DONE)).toBe('done');
    expect(cardStatusTone(COLLAB_CARD_STATUS.FAILED)).toBe('failed');
    expect(cardStatusTone(COLLAB_CARD_STATUS.BLOCKED)).toBe('blocked');
  });

  it('builds approval decisions per scope', () => {
    expect(approvalDecisionOptions('SESSION')).toEqual([
      'DENY',
      'ALLOW_ONCE',
      'ALLOW_RUN',
      'ALLOW_SESSION',
    ]);
    expect(approvalDecisionOptions('RUN')).toEqual([
      'DENY',
      'ALLOW_ONCE',
      'ALLOW_RUN',
    ]);
    expect(approvalDecisionOptions('ONCE')).toEqual(['DENY', 'ALLOW_ONCE']);
    expect(approvalDecisionOptions(undefined)).toEqual(['DENY', 'ALLOW_ONCE']);
  });

  it('parses tool calls, arguments and resolved decisions', () => {
    const card = {
      toolCalls: [
        { callId: 'a', displayName: 'Run', arguments: { cmd: 'ls' } },
        { callId: 'b', toolName: 'read', arguments: 'x'.repeat(260) },
        null,
      ],
      decisions: [{ callId: 'a', decision: 'ALLOW_ONCE' }],
    } as unknown as CollabCardView;
    const calls = parseToolCalls(card);
    expect(calls).toHaveLength(2);
    expect(toolCallArgsLabel(calls[0])).toBe('{"cmd":"ls"}');
    expect(toolCallArgsLabel(calls[1])).toHaveLength(
      COLLAB_CARD_ARGS_MAX_LENGTH + 3,
    );
    expect(toolCallArgsLabel({})).toBe('');
    expect(parseDecisions(card)).toEqual({ a: 'ALLOW_ONCE' });
  });

  it('parses clarification options and answers', () => {
    expect(
      parseClarificationOptions('["A","B",{"label":"C"},{"label":"A"}]'),
    ).toEqual([
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
      { value: 'C', label: 'C' },
    ]);
    expect(parseClarificationOptions('bad-json')).toEqual([]);
    expect(parseClarificationAnswer({ answer: { answer: 'yes' } })).toBe('yes');
    expect(parseClarificationAnswer({ answer: 'plain' })).toBe('plain');
    expect(parseClarificationAnswer({})).toBeNull();
  });
});
