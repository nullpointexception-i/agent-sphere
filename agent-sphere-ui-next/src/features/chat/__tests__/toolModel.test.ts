import {
  extractTodoView,
  formatDuration,
  formatWaitClock,
  formatWaitDuration,
  isActiveToolState,
  isWaitToolContent,
  parseWaitView,
  toolCallReason,
  waitPhase,
} from '@/features/chat/toolModel';

describe('tool model helpers', () => {
  it('recognizes wait tool rows and active tool states', () => {
    expect(isWaitToolContent({ toolName: 'builtin_10' })).toBe(true);
    expect(isWaitToolContent({ displayName: 'Wait' })).toBe(true);
    expect(isWaitToolContent({ displayNameEn: 'Waiting' })).toBe(true);
    expect(isWaitToolContent({ toolName: 'builtin_5' })).toBe(false);
    expect(isWaitToolContent(null)).toBe(false);

    expect(isActiveToolState('running')).toBe(true);
    expect(isActiveToolState('PENDING')).toBe(true);
    expect(isActiveToolState('SUCCEEDED')).toBe(false);
    expect(isActiveToolState(null)).toBe(false);
  });

  it('parses wait metadata from meta, args, and artifact', () => {
    const view = parseWaitView({
      args: '{"ms":3000}',
      artifact:
        '{"elapsed_ms":3000,"resumed_at_ms":1797712642961,"resumed_at":"2026-12-20T04:37:22"}',
      meta: {
        durationMs: 3000,
        elapsedMs: 2500,
        resumedAtMs: 1797712642961,
        startedAtMs: 1797712639883,
        waitMs: 3000,
      },
    });
    expect(view.waitMs).toBe(3000);
    expect(view.elapsedMs).toBe(2500);
    expect(view.startedAtMs).toBe(1797712639883);
    expect(view.resumedAtMs).toBe(1797712642961);
    expect(view.resumedAtRaw).toBe('2026-12-20T04:37:22');

    const fallback = parseWaitView({
      args: '{"ms":"1500"}',
      artifact: '{"elapsed_ms":"1200"}',
    });
    expect(fallback.waitMs).toBe(1500);
    expect(fallback.elapsedMs).toBe(1200);
    expect(fallback.error).toBeNull();
  });

  it('classifies wait phases from tool states', () => {
    expect(waitPhase('RUNNING')).toBe('waiting');
    expect(waitPhase('PENDING')).toBe('waiting');
    expect(waitPhase('SUCCEEDED')).toBe('completed');
    expect(waitPhase('failed')).toBe('failed');
    expect(waitPhase('TIMEOUT')).toBe('failed');
    expect(waitPhase('CANCELLED')).toBe('cancelled');
  });

  it('formats wait durations and tool durations', () => {
    expect(formatWaitDuration(null)).toBeNull();
    expect(formatWaitDuration(0)).toBe('1s');
    expect(formatWaitDuration(30_000)).toBe('30s');
    expect(formatWaitDuration(90_000)).toBe('1m30s');
    expect(formatWaitDuration(120_000)).toBe('2m');
    expect(formatWaitClock('invalid', null)).toBeNull();

    expect(formatDuration(undefined)).toBe('');
    expect(formatDuration(500)).toBe('<1s');
    expect(formatDuration(12_000)).toBe('12s');
    expect(formatDuration(125_000)).toBe('2m5s');
  });

  it('extracts the tool call reason from meta or legacy args', () => {
    expect(toolCallReason({ meta: { reason: '  Search\n latest  ' } })).toBe(
      'Search latest',
    );
    expect(
      toolCallReason({
        args: JSON.stringify({ _reason: '  Read page after navigation ' }),
      }),
    ).toBe('Read page after navigation');
    expect(
      toolCallReason({
        meta: { reason: '  ' },
        args: JSON.stringify({ _reason: 'Fallback reason' }),
      }),
    ).toBe('Fallback reason');
    expect(toolCallReason({ meta: {}, args: '{}' })).toBe('');
    expect(toolCallReason(null)).toBe('');
  });

  it('extracts and sorts todo progress from tool payloads', () => {
    const view = extractTodoView({
      toolName: 'builtin_3',
      args: JSON.stringify({
        todos: [
          {
            content: 'Low item',
            status: 'pending',
            priority: 'low',
          },
          {
            content: 'High item',
            status: 'completed',
            priority: 'high',
            skillId: 7,
            stepId: 'step1',
          },
          {
            content: 'Middle item',
            status: 'in_progress',
            priority: 'medium',
          },
        ],
      }),
    });
    expect(view?.total).toBe(3);
    expect(view?.done).toBe(1);
    expect(view?.items.map((item) => item.content)).toEqual([
      'High item',
      'Middle item',
      'Low item',
    ]);
    expect(view?.items[0].skillId).toBe(7);
    expect(view?.items[0].stepId).toBe('step1');
  });

  it('supports compressed todo artifact counts and empty todo tools', () => {
    const compressed = extractTodoView({
      toolName: 'builtin_3',
      artifact: JSON.stringify({
        todos: {
          items: [{ content: 'Done item', status: 'completed' }],
          _count: 4,
        },
      }),
    });
    expect(compressed?.done).toBe(1);
    expect(compressed?.total).toBe(4);

    const empty = extractTodoView({
      toolName: 'builtin_3',
      args: '{}',
    });
    expect(empty).toEqual({ items: [], done: 0, total: 0 });
    expect(extractTodoView({ toolName: 'builtin_5' })).toBeNull();
    expect(
      extractTodoView({ displayNameEn: 'Todo Write', args: '{}' }),
    ).not.toBeNull();
  });
});
