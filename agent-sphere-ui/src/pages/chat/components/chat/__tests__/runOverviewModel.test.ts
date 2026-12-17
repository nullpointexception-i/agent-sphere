import { runOverviewRefreshTargets } from '../runOverviewModel';

describe('runOverviewModel', () => {
  it('refreshes tool stats for tool lifecycle events', () => {
    expect(
      runOverviewRefreshTargets({ eventType: 'tool_call_started' }),
    ).toEqual(['toolStats']);
    expect(
      runOverviewRefreshTargets({
        eventType: 'reasoning_token',
        subType: 'tool_call_succeeded',
      }),
    ).toEqual(['toolStats']);
    expect(
      runOverviewRefreshTargets({ eventType: 'tool_call_failed' }),
    ).toEqual(['toolStats']);
  });

  it('refreshes tool stats and usage when a run ends', () => {
    expect(runOverviewRefreshTargets({ eventType: 'run_completed' })).toEqual([
      'toolStats',
      'usage',
    ]);
    expect(runOverviewRefreshTargets({ eventType: 'run_cancelled' })).toEqual([
      'toolStats',
      'usage',
    ]);
  });

  it('refreshes usage on the lightweight usage_updated event', () => {
    expect(runOverviewRefreshTargets({ eventType: 'usage_updated' })).toEqual([
      'usage',
    ]);
  });

  it('refreshes tool stats (and authorized tools) on approval events', () => {
    expect(
      runOverviewRefreshTargets({ eventType: 'TOOL_APPROVAL_PENDING' }),
    ).toEqual(['toolStats']);
    expect(
      runOverviewRefreshTargets({ eventType: 'TOOL_APPROVAL_RESPONDED' }),
    ).toEqual(['toolStats']);
    expect(
      runOverviewRefreshTargets({ eventType: 'TOOL_APPROVAL_DISMISSED' }),
    ).toEqual(['toolStats']);
    expect(
      runOverviewRefreshTargets({ eventType: 'approval_changed' }),
    ).toEqual(['toolStats']);
  });

  it('ignores unrelated events', () => {
    expect(runOverviewRefreshTargets({ eventType: 'content_token' })).toEqual(
      [],
    );
    expect(runOverviewRefreshTargets({ eventType: 'reasoning_token' })).toEqual(
      [],
    );
  });
});
