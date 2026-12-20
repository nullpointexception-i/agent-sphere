import {
  INPUT_MESSAGE_STATUS,
  TIMELINE_KIND,
  TIMELINE_STATE,
} from '@/constants/timeline';
import {
  PENDING_INPUT_STATUS,
  resolvePendingInputView,
} from '@/features/chat/pendingInputModel';

function userRow(overrides: Record<string, any> = {}) {
  return {
    seq: 10,
    kind: TIMELINE_KIND.USER,
    state: TIMELINE_STATE.PENDING,
    content: {
      text: 'Steer message',
      messageId: 'message-1',
      mode: 'APPEND',
      inputStatus: INPUT_MESSAGE_STATUS.PENDING,
    },
    ...overrides,
  };
}

describe('pending input model', () => {
  it('shows append guidance as pending and withdrawable', () => {
    const view = resolvePendingInputView(userRow());
    expect(view).not.toBeNull();
    expect(view?.status).toBe(PENDING_INPUT_STATUS.PENDING);
    expect(view?.statusLabelKey).toBe('chat.pendingInput.pending');
    expect(view?.modeLabelKey).toBe('chat.activeInputModeAppend');
    expect(view?.withdrawable).toBe(true);
    expect(view?.messageId).toBe('message-1');
  });

  it('uses interrupt mode and delivering tone while dispatching', () => {
    const view = resolvePendingInputView(
      userRow({
        state: TIMELINE_STATE.IN_PROGRESS,
        content: {
          text: 'Stop and retry',
          messageId: 'message-2',
          mode: 'INTERRUPT',
          inputStatus: INPUT_MESSAGE_STATUS.DISPATCHING,
        },
      }),
    );
    expect(view?.status).toBe(PENDING_INPUT_STATUS.DELIVERING);
    expect(view?.modeLabelKey).toBe('chat.activeInputModeInterrupt');
    expect(view?.statusTone).toBe('amber');
    expect(view?.withdrawable).toBe(false);
  });

  it('shows failed and cancelled states without withdraw', () => {
    const failed = resolvePendingInputView(
      userRow({
        state: TIMELINE_STATE.FAILED,
        content: {
          inputStatus: INPUT_MESSAGE_STATUS.FAILED,
          messageId: 'message-3',
        },
      }),
    );
    expect(failed?.status).toBe(PENDING_INPUT_STATUS.FAILED);
    expect(failed?.withdrawable).toBe(false);

    const cancelled = resolvePendingInputView(
      userRow({
        state: TIMELINE_STATE.CANCELLED,
        content: {
          inputStatus: INPUT_MESSAGE_STATUS.WITHDRAWN,
          messageId: 'message-4',
        },
      }),
    );
    expect(cancelled?.status).toBe(PENDING_INPUT_STATUS.CANCELLED);
    expect(cancelled?.withdrawable).toBe(false);
  });

  it('hides metadata for consumed or ordinary user messages', () => {
    expect(
      resolvePendingInputView(
        userRow({
          state: TIMELINE_STATE.COMPLETED,
          content: { inputStatus: INPUT_MESSAGE_STATUS.CONSUMED },
        }),
      ),
    ).toBeNull();
    expect(
      resolvePendingInputView(
        userRow({
          content: { text: 'Plain message' },
        }),
      ),
    ).toBeNull();
    expect(
      resolvePendingInputView({
        seq: 11,
        kind: TIMELINE_KIND.ASSISTANT,
        content: { reply: 'hello' },
      }),
    ).toBeNull();
  });
});
