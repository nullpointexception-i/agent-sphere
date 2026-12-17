import {
  buildContextSegments,
  buildContextTrend,
  contextCategoriesInGroup,
  contextUsedTotal,
  formatTrendTime,
  normalizeContextCategories,
} from '../contextCompositionModel';

describe('contextCompositionModel', () => {
  it('normalizes categories: merges duplicates, drops unknown/zero and sorts desc', () => {
    const categories = normalizeContextCategories([
      { key: 'messages', tokens: 100 },
      { key: 'unknown', tokens: 500 },
      { key: 'tools', tokens: 0 },
      { key: 'messages', tokens: 50 },
      { key: 'system', tokens: 300 },
    ]);
    expect(categories).toEqual([
      { key: 'system', tokens: 300 },
      { key: 'messages', tokens: 150 },
    ]);
  });

  it('splits categories into context-used and setup groups', () => {
    const categories = normalizeContextCategories([
      { key: 'messages', tokens: 400 },
      { key: 'toolResults', tokens: 200 },
      { key: 'system', tokens: 300 },
      { key: 'tools', tokens: 100 },
    ]);
    expect(
      contextCategoriesInGroup(categories, 'used').map((c) => c.key),
    ).toEqual(['messages', 'toolResults']);
    expect(
      contextCategoriesInGroup(categories, 'setup').map((c) => c.key),
    ).toEqual(['system', 'tools']);
    expect(contextUsedTotal(categories)).toBe(600);
  });

  it('builds segments relative to the context window', () => {
    const categories = normalizeContextCategories([
      { key: 'messages', tokens: 600 },
      { key: 'system', tokens: 200 },
      { key: 'tools', tokens: 200 },
    ]);
    const segments = buildContextSegments(categories, 2000, 1000);
    expect(segments.map((s) => s.widthPercent)).toEqual([30, 10, 10]);
    expect(segments.map((s) => s.usedPercent)).toEqual([60, 20, 20]);
    expect(segments[0].color).toBeTruthy();
  });

  it('clamps segments to 100% when context exceeds the configured window or window is missing', () => {
    const categories = normalizeContextCategories([
      { key: 'messages', tokens: 60 },
      { key: 'system', tokens: 40 },
    ]);
    const over = buildContextSegments(categories, 50, 100);
    expect(over.reduce((sum, s) => sum + s.widthPercent, 0)).toBe(100);

    const noMax = buildContextSegments(categories, null, 100);
    expect(noMax.reduce((sum, s) => sum + s.widthPercent, 0)).toBe(100);
    expect(noMax[0].widthPercent).toBe(60);
  });

  it('returns no segments when there is nothing to draw', () => {
    expect(buildContextSegments([], 1000, 0)).toEqual([]);
  });

  it('builds a chronological trend with deltas and bar heights', () => {
    const trend = buildContextTrend([
      {
        interactionId: 1,
        promptTokens: 1000,
        createdAt: '2026-01-01 10:00:00',
      },
      { interactionId: 2, promptTokens: null },
      {
        interactionId: 3,
        promptTokens: 4000,
        createdAt: '2026-01-01 10:05:00',
      },
      {
        interactionId: 4,
        promptTokens: 3000,
        createdAt: '2026-01-01 10:10:00',
      },
    ]);
    expect(trend).toHaveLength(3);
    expect(trend[0].deltaTokens).toBeNull();
    expect(trend[1].deltaTokens).toBe(3000);
    expect(trend[2].deltaTokens).toBe(-1000);
    expect(trend[1].heightPercent).toBe(100);
    expect(trend[0].heightPercent).toBeGreaterThan(0);
  });

  it('returns an empty trend for missing history', () => {
    expect(buildContextTrend(undefined)).toEqual([]);
    expect(buildContextTrend([{ promptTokens: 0 }])).toEqual([]);
  });

  it('formats trend timestamps compactly', () => {
    expect(formatTrendTime('2026-01-02 03:04:05')).toBe('01-02 03:04');
    expect(formatTrendTime('2026-01-02T03:04:05')).toBe('01-02 03:04');
    expect(formatTrendTime(null)).toBe('-');
  });
});
