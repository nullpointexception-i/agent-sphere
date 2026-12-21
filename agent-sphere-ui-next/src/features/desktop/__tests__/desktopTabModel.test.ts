import { comparableUrl, isAuthRoute } from '@/features/desktop/desktopTabModel';

describe('desktopTabModel', () => {
  it('normalizes equivalent URLs for bookmark matching', () => {
    expect(comparableUrl('https://example.com')).toBe(
      comparableUrl('https://example.com/'),
    );
    expect(comparableUrl('https://example.com/a?x=1')).toBe(
      comparableUrl('https://example.com/a?x=1'),
    );
  });

  it('keeps distinct URLs and empty values distinct', () => {
    expect(comparableUrl('https://example.com/a')).not.toBe(
      comparableUrl('https://example.com/b'),
    );
    expect(comparableUrl('')).toBe('');
    expect(comparableUrl(undefined)).toBe('');
  });

  it('detects auth routes', () => {
    expect(isAuthRoute('/user/login')).toBe(true);
    expect(isAuthRoute('/user/register')).toBe(true);
    expect(isAuthRoute('/user')).toBe(true);
    expect(isAuthRoute('/chat-lite')).toBe(false);
    expect(isAuthRoute('')).toBe(false);
  });
});
