import {
  approvalDecisionTone,
  buildApprovalResultRows,
} from '@/features/chat/approvalModel';

describe('approval timeline model', () => {
  const sampleContent = {
    decisions: [{ callId: 'call-2', decision: 'ALLOW_RUN' }],
    toolCalls: [
      {
        callId: 'call-1',
        displayName: 'Todo',
        displayNameEn: 'Todo Write',
        pending: false,
      },
      {
        callId: 'call-2',
        displayName: 'Automation',
        displayNameEn: 'Periodic Automation',
        action: 'CREATE',
        pending: true,
        toolName: 'builtin_27',
      },
    ],
  };

  it('joins decisions to pending tool calls and ignores auto-approved calls', () => {
    const rows = buildApprovalResultRows(sampleContent);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      callId: 'call-2',
      action: 'CREATE',
      decision: 'ALLOW_RUN',
      pending: false,
      toolFields: {
        displayNameCn: 'Automation',
        displayNameEn: 'Periodic Automation',
        toolName: 'builtin_27',
      },
    });
  });

  it('parses JSON-encoded tool calls and decision payloads', () => {
    const rows = buildApprovalResultRows({
      toolCalls: JSON.stringify(sampleContent.toolCalls),
      decisions: JSON.stringify([{ callId: 'call-2', decision: 'deny' }]),
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].decision).toBe('DENY');
    expect(approvalDecisionTone(rows[0].decision)).toBe('red');
  });

  it('keeps undecided pending calls and unmatched decisions', () => {
    const rows = buildApprovalResultRows({
      toolCalls: [
        { callId: 'pending-call', pending: true, displayName: 'Shell' },
        { callId: 'auto', pending: false, displayName: 'Todo' },
      ],
      decisions: [{ callId: 'external-call', decision: 'ALLOW_SESSION' }],
    });
    expect(rows.map((row) => row.callId)).toEqual([
      'pending-call',
      'external-call',
    ]);
    expect(rows[0]).toMatchObject({ decision: null, pending: true });
    expect(rows[1]).toMatchObject({ decision: 'ALLOW_SESSION' });
  });

  it('returns no rows for malformed payloads', () => {
    expect(buildApprovalResultRows(null)).toEqual([]);
    expect(
      buildApprovalResultRows({
        toolCalls: 'not-json',
        decisions: {},
      }),
    ).toEqual([]);
    expect(approvalDecisionTone(null)).toBe('amber');
    expect(approvalDecisionTone('ALLOW_ONCE')).toBe('green');
  });
});
