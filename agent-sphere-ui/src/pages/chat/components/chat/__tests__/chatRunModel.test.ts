import {
  CHAT_COMPOSER_ACTION,
  isChatRunActive,
  resolveChatComposerAction,
} from '../chatRunModel';

describe('chatRunModel', () => {
  it('treats active run statuses as running', () => {
    expect(isChatRunActive({ runStatus: 'PENDING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'RUNNING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'WAITING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'AWAITING_USER' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'running' })).toBe(true);
  });

  it('treats terminal or missing statuses as idle', () => {
    expect(isChatRunActive({})).toBe(false);
    expect(isChatRunActive({ runStatus: 'COMPLETED' })).toBe(false);
    expect(isChatRunActive({ runStatus: 'FAILED' })).toBe(false);
    expect(isChatRunActive({ runStatus: 'CANCELLED' })).toBe(false);
  });

  it('treats local submitting and an active runId as running', () => {
    expect(isChatRunActive({ sending: true })).toBe(true);
    expect(isChatRunActive({ runId: 12 })).toBe(true);
  });

  it('resolves running, stopping and send button actions', () => {
    expect(resolveChatComposerAction(false, false)).toBe(
      CHAT_COMPOSER_ACTION.SEND,
    );
    expect(resolveChatComposerAction(true, false)).toBe(
      CHAT_COMPOSER_ACTION.RUNNING,
    );
    expect(resolveChatComposerAction(true, true)).toBe(
      CHAT_COMPOSER_ACTION.STOPPING,
    );
  });
});
