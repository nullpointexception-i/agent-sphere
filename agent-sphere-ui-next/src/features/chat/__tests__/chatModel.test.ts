import { APPROVAL_SCOPE, TOOL_APPROVAL_DECISION } from '@/constants/status';
import { DOCK_LAYOUT } from '@/constants/ui';
import {
  CHAT_DEVICE_AUTO_VALUE,
  CHAT_MESSAGE_MAX_LENGTH,
} from '@/features/chat/constants';
import {
  approvalDecisionOptions,
  buildClarificationOptions,
  clampDockWidth,
  defaultApprovalDecision,
  deviceSelectValue,
  isHistoryUpNavigationAllowed,
  localizedToolName,
  parseClarificationOptions,
  parseDeviceSelectValue,
  parsePositiveInt,
  pendingApprovalCalls,
  validateChatAttachment,
} from '@/features/chat/model';

describe('chat model helpers', () => {
  it('chooses localized tool names by locale with fallbacks', () => {
    const input = {
      displayNameCn: 'Chinese label',
      displayNameEn: 'Browser',
      toolName: 'builtin_5',
    };
    expect(localizedToolName('zh-CN', input)).toBe('Chinese label');
    expect(localizedToolName('en-US', input)).toBe('Browser');
    expect(localizedToolName('en-US', { toolName: 'builtin_5' })).toBe(
      'builtin_5',
    );
    expect(localizedToolName('en-US', null)).toBe('');
  });

  it('filters pending approval calls and restricts decisions by scope', () => {
    const approval = {
      toolCalls: [
        { callId: 'a', pending: undefined },
        { callId: 'b', pending: true },
        { callId: 'c', pending: false },
        { callId: 'd', pending: 'false' },
      ],
    };
    expect(pendingApprovalCalls(approval).map((call) => call.callId)).toEqual([
      'a',
      'b',
    ]);
    expect(approvalDecisionOptions(APPROVAL_SCOPE.SESSION)).toEqual([
      TOOL_APPROVAL_DECISION.DENY,
      TOOL_APPROVAL_DECISION.ALLOW_ONCE,
      TOOL_APPROVAL_DECISION.ALLOW_RUN,
      TOOL_APPROVAL_DECISION.ALLOW_SESSION,
    ]);
    expect(approvalDecisionOptions(APPROVAL_SCOPE.RUN)).toEqual([
      TOOL_APPROVAL_DECISION.DENY,
      TOOL_APPROVAL_DECISION.ALLOW_ONCE,
      TOOL_APPROVAL_DECISION.ALLOW_RUN,
    ]);
    expect(approvalDecisionOptions(APPROVAL_SCOPE.ONCE)).toEqual([
      TOOL_APPROVAL_DECISION.DENY,
      TOOL_APPROVAL_DECISION.ALLOW_ONCE,
    ]);
    expect(defaultApprovalDecision()).toBe(TOOL_APPROVAL_DECISION.DENY);
  });

  it('clamps dock widths to layout bounds', () => {
    expect(clampDockWidth(100, 1600)).toBe(DOCK_LAYOUT.MIN_WIDTH);
    expect(clampDockWidth(5000, 1600)).toBe(
      Math.min(DOCK_LAYOUT.MAX_WIDTH, 1600 * DOCK_LAYOUT.MAX_RATIO),
    );
    expect(clampDockWidth(400, 1600)).toBe(400);
    expect(clampDockWidth(Number.NaN, 1600)).toBe(DOCK_LAYOUT.DEFAULT_WIDTH);
    expect(clampDockWidth(500, 300)).toBe(DOCK_LAYOUT.MIN_WIDTH);
  });

  it('validates chat attachment type and size', () => {
    expect(validateChatAttachment({ type: 'image/png', size: 1024 })).toBe(
      'ok',
    );
    expect(
      validateChatAttachment({ type: 'application/pdf', size: 1024 }),
    ).toBe('type');
    expect(
      validateChatAttachment({ type: 'image/jpeg', size: 6 * 1024 * 1024 }),
    ).toBe('size');
    expect(validateChatAttachment(null)).toBe('type');
  });

  it('converts device auto sentinel values', () => {
    expect(deviceSelectValue(undefined)).toBe(CHAT_DEVICE_AUTO_VALUE);
    expect(deviceSelectValue(12)).toBe(12);
    expect(parseDeviceSelectValue(CHAT_DEVICE_AUTO_VALUE)).toBeUndefined();
    expect(
      parseDeviceSelectValue(String(CHAT_DEVICE_AUTO_VALUE)),
    ).toBeUndefined();
    expect(parseDeviceSelectValue(12)).toBe(12);
    expect(parseDeviceSelectValue('12')).toBe(12);
    expect(parseDeviceSelectValue(null)).toBeUndefined();
  });

  it('parses clarification options and confirm choices', () => {
    expect(parseClarificationOptions('["A","B"]')).toEqual([
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
    ]);
    expect(
      parseClarificationOptions([
        { value: 'x', label: 'X label' },
        { id: 2, text: 'Two' },
        { key: 'k' },
      ]),
    ).toEqual([
      { value: 'x', label: 'X label' },
      { value: '2', label: 'Two' },
      { value: 'k', label: 'k' },
    ]);
    expect(parseClarificationOptions('not-json')).toEqual([]);
    expect(
      buildClarificationOptions(
        { type: 'confirm', options: '["unused"]' },
        'Confirm',
        'Cancel',
      ),
    ).toEqual([
      { value: 'confirmed', label: 'Confirm' },
      { value: 'cancelled', label: 'Cancel' },
    ]);
  });

  it('handles history navigation and positive id parsing', () => {
    expect(isHistoryUpNavigationAllowed('', 0, 0)).toBe(true);
    expect(isHistoryUpNavigationAllowed('draft', 0, 0)).toBe(true);
    expect(isHistoryUpNavigationAllowed('draft', 2, 2)).toBe(false);
    expect(parsePositiveInt('42')).toBe(42);
    expect(parsePositiveInt(0)).toBeUndefined();
    expect(parsePositiveInt('abc')).toBeUndefined();
    expect(CHAT_MESSAGE_MAX_LENGTH).toBe(5000);
  });
});
