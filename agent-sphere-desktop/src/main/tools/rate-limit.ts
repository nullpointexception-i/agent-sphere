/** Sliding-window limiter so a runaway model cannot pin the desktop. */
export class LocalRateLimiter {
  private readonly hits = new Map<string, number[]>();

  tryAcquire(key: string, limitPerMinute: number, now = Date.now()): boolean {
    if (limitPerMinute <= 0) return true;
    const windowStart = now - 60_000;
    const recent = (this.hits.get(key) ?? []).filter((at) => at > windowStart);
    if (recent.length >= limitPerMinute) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  reset(): void {
    this.hits.clear();
  }
}
