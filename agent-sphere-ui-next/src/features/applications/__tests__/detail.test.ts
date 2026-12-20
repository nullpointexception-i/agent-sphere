import { parsePositiveInt } from '@/features/applications/model';

describe('application detail helpers', () => {
  it('parses positive integers from raw query values', () => {
    expect(parsePositiveInt('42')).toBe(42);
    expect(parsePositiveInt(' 42 ')).toBe(42);
    expect(parsePositiveInt('007')).toBe(7);
  });

  it('rejects non-positive and non-numeric values', () => {
    expect(parsePositiveInt('0')).toBeUndefined();
    expect(parsePositiveInt('-3')).toBeUndefined();
    expect(parsePositiveInt('1.5')).toBeUndefined();
    expect(parsePositiveInt('abc')).toBeUndefined();
    expect(parsePositiveInt('12abc')).toBeUndefined();
    expect(parsePositiveInt('+7')).toBeUndefined();
    expect(parsePositiveInt('1e3')).toBeUndefined();
    expect(parsePositiveInt('9007199254740993')).toBeUndefined();
  });

  it('returns undefined for empty and missing values', () => {
    expect(parsePositiveInt('')).toBeUndefined();
    expect(parsePositiveInt('   ')).toBeUndefined();
    expect(parsePositiveInt(null)).toBeUndefined();
    expect(parsePositiveInt(undefined)).toBeUndefined();
  });
});
