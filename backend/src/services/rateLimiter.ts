import { redisConnection } from "../lib/redis";
import { env } from "../config/env";

/**
 * Redis-backed, per-sender, per-hour-window rate limiter.
 *
 * Key shape: rate:{senderId}:{hourWindowEpoch}
 * Using INCR + EXPIRE (set only on first increment) gives us an
 * atomic counter that's safe across multiple worker processes/instances -
 * we never rely on in-memory counts.
 */

function hourWindowStart(date: Date): number {
  const d = new Date(date);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

export function currentHourWindow(): number {
  return hourWindowStart(new Date());
}

export function nextHourWindow(fromWindow: number): number {
  return fromWindow + 60 * 60 * 1000;
}

function rateKey(senderId: string, windowStart: number): string {
  return `rate:${senderId}:${windowStart}`;
}

/**
 * Atomically tries to reserve one "send slot" for this sender in the
 * given hour window. Returns true if under the limit (and the slot is
 * now consumed), false if the hourly cap has been reached.
 */
export async function tryConsumeRateSlot(
  senderId: string,
  windowStart: number,
  limitOverride?: number
): Promise<boolean> {
  const limit = limitOverride ?? env.maxEmailsPerHour;
  const key = rateKey(senderId, windowStart);

  const count = await redisConnection.incr(key);
  if (count === 1) {
    // First increment in this window - set expiry so keys don't leak.
    await redisConnection.expire(key, 60 * 60 * 2); // 2h safety margin
  }

  if (count > limit) {
    // Over the limit - release our increment so the counter reflects
    // actual sends, not attempted sends.
    await redisConnection.decr(key);
    return false;
  }

  return true;
}
