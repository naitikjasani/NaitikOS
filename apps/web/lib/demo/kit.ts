/**
 * What every part of the demo story shares: the fictional person's zone, a
 * seeded generator, and a clock that counts back from today.
 */

import { isoFromMillis, systemClock } from '@naitikos/core';
import { uuidV7 } from '@naitikos/shared';

import type { OfflineEnvelope } from '../platform/capture';

export const ZONE = 'Asia/Kolkata';
const ZONE_OFFSET_MINUTES = 330; // IST has no daylight saving.
export const DAY_MS = 86_400_000;
export const ENVELOPE: OfflineEnvelope = { deviceId: 'demo-phone' };

/* ------------------------------------------------------------------ */
/* Deterministic helpers                                               */
/* ------------------------------------------------------------------ */

/** mulberry32: small, fast, and the same sequence on every instance. */
export function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type Clock = {
  /** The instant `daysAgo` days before today, at hh:mm IST. Null if in the future. */
  at(daysAgo: number, hour: number, minute?: number): number | null;
  /** The same instant whether or not it has happened yet: for appointments and plans. */
  on(daysAgo: number, hour: number, minute?: number): string;
  /** The IST calendar day `daysAgo` days before today, as YYYY-MM-DD. */
  dayKey(daysAgo: number): string;
  /** The IST ISO weekday (Monday = 1 … Sunday = 7) `daysAgo` days before today. */
  weekday(daysAgo: number): number;
};

export function clockFrom(now: Date): Clock {
  const offset = ZONE_OFFSET_MINUTES * 60_000;
  const todayStartUtc = Math.floor((now.getTime() + offset) / DAY_MS) * DAY_MS - offset;
  return {
    at(daysAgo, hour, minute = 0) {
      const instant = todayStartUtc - daysAgo * DAY_MS + (hour * 60 + minute) * 60_000;
      return instant <= now.getTime() ? instant : null;
    },
    on(daysAgo, hour, minute = 0) {
      return isoFromMillis(todayStartUtc - daysAgo * DAY_MS + (hour * 60 + minute) * 60_000);
    },
    dayKey(daysAgo) {
      return isoFromMillis(todayStartUtc - daysAgo * DAY_MS + offset).slice(0, 10);
    },
    weekday(daysAgo) {
      // 1970-01-01 was a Thursday (ISO 4).
      const epochDay = Math.floor((todayStartUtc - daysAgo * DAY_MS + offset) / DAY_MS);
      return ((epochDay + 3) % 7) + 1;
    },
  };
}

export function must<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }, what: string): T {
  if (!result.ok) throw new Error(`Demo seed failed at ${what}: ${result.error.message}`);
  return result.value;
}

export const id = (): string => uuidV7(systemClock.nowMillis());
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
export const fixed = (value: number, digits = 1): string => value.toFixed(digits);

/** The Saturday of the weekend trip: three weeks back, so it sits inside every 30-day window. */
export function tripSaturday(clock: Clock): number {
  let daysAgo = 20;
  while (clock.weekday(daysAgo) !== 6) daysAgo += 1;
  return daysAgo;
}
