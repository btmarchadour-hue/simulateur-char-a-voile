import crypto from 'node:crypto';

export function createCryptographicId(prefix: string, byteLength = 8): string {
  return `${prefix}_${crypto.randomBytes(byteLength).toString('hex')}`;
}

export function createSecretToken(byteLength = 16): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function safeTokenEqual(expected: string | undefined | null, provided: unknown): boolean {
  if (typeof expected !== 'string' || typeof provided !== 'string') return false;
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Lightweight per-socket sliding-window rate limiter to protect WebSocket rooms
 * against chat flooding, state spam, or room-creation abuse.
 */
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  public allow(key: string, maxRequests: number, windowMs: number, now = Date.now()): boolean {
    const cutoff = now - windowMs;
    const prev = this.buckets.get(key);
    if (!prev) {
      this.buckets.set(key, [now]);
      return true;
    }
    let keepIdx = 0;
    while (keepIdx < prev.length && prev[keepIdx] <= cutoff) {
      keepIdx++;
    }
    if (keepIdx > 0) {
      prev.splice(0, keepIdx);
    }
    if (prev.length >= maxRequests) {
      return false;
    }
    prev.push(now);
    return true;
  }

  public reset(): void {
    this.buckets.clear();
  }
}

/**
 * Validates that a reported race finish time is physically plausible relative to the
 * server's authoritative start clock and number of laps.
 */
export function validateRaceFinishTime(
  raceStartedAtMs: number | null,
  reportedTimeSec: number,
  laps: number,
  nowMs = Date.now(),
): { valid: boolean; finishTimeSec: number } {
  const safeLaps = Math.max(1, Math.min(10, Math.round(laps || 1)));
  const minPlausibleSec = Math.max(5, safeLaps * 5);

  if (!raceStartedAtMs || !Number.isFinite(raceStartedAtMs)) {
    return { valid: false, finishTimeSec: 0 };
  }

  const authoritativeElapsed = Math.max(0, (nowMs - raceStartedAtMs) / 1000);
  if (authoritativeElapsed < minPlausibleSec) {
    return { valid: false, finishTimeSec: authoritativeElapsed };
  }

  const finishTimeSec =
    Number.isFinite(reportedTimeSec) &&
    reportedTimeSec >= minPlausibleSec &&
    Math.abs(reportedTimeSec - authoritativeElapsed) < 6
      ? Math.round(reportedTimeSec * 100) / 100
      : Math.round(authoritativeElapsed * 100) / 100;

  return { valid: true, finishTimeSec };
}
