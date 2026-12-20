import {
  cacheHitRate,
  contextPercent,
  formatDateTime,
  formatSignedTokens,
  formatTokens,
} from '@/utils/format';

describe('format helpers', () => {
  it('formats token counts', () => {
    expect(formatTokens(999)).toBe('999');
    expect(formatTokens(12400)).toBe('12.4k');
    expect(formatTokens(1200000)).toBe('1.2m');
    expect(formatTokens(null)).toBe('-');
  });

  it('computes cache hit rate and context percent', () => {
    expect(cacheHitRate({ cacheHitRate: 97.4 })).toBe(97.4);
    expect(cacheHitRate(null)).toBeNull();
    expect(contextPercent(100, 1000)).toBe(10);
    expect(contextPercent(null, 1000)).toBeNull();
  });

  it('formats signed tokens, cache ratios, and dates', () => {
    expect(formatSignedTokens(141)).toBe('+141');
    expect(formatSignedTokens(-1200)).toBe('-1.2k');
    expect(formatSignedTokens(null)).toBe('-');
    expect(cacheHitRate({ cacheHitTokens: 900, cacheMissTokens: 100 })).toBe(
      90,
    );
    expect(cacheHitRate({ cacheHitTokens: 0, cacheMissTokens: 0 })).toBeNull();
    expect(formatDateTime('2026-12-20 04:37:24')).toBe('2026-12-20 04:37:24');
    expect(formatDateTime('2026-12-20T04:37:24.123')).toBe(
      '2026-12-20 04:37:24',
    );
    expect(formatDateTime(null)).toBe('-');
  });
});
