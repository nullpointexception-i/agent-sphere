import {
  CHAT_COMPOSER_ACTION,
  isChatRunActive,
  resolveChatComposerAction,
} from '../chatRunModel';

describe('chatRunModel', () => {
  it('treats active and parked run statuses as running', () => {
    expect(isChatRunActive({ runStatus: 'PENDING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'RUNNING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'WAITING' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'AWAITING_USER' })).toBe(true);
    expect(isChatRunActive({ runStatus: 'running' })).toBe(true);
  });

  it('treats terminal or missing statuses as idle', () => {
    expect(isChatRunActive({})).toBe(false);
    expect(isChatRunActive({ runStatus: null })).toBe(false);
    expect(isChatRunActive({ runStatus: 'COMPLETED' })).toBe(false);
    expect(isChatRunActive({ runStatus: 'FAILED' })).toBe(false);
    expect(isChatRunActive({ runStatus: 'CANCELLED' })).toBe(false);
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
    expect(resolveChatComposerAction(false, true)).toBe(
      CHAT_COMPOSER_ACTION.STOPPING,
    );
  });
});
