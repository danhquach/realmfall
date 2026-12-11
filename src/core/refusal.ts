/** What a petition's answer does to mood, and when a refused one can return (docs/design.md §8). */
import { chronicle } from './chronicle.ts';
import { type Construction, type Realm, YEAR_SECONDS } from './model.ts';
import { bandLine, MOOD, moodBand } from './mood.ts';
import { population } from './people.ts';

/** The numbers of docs/design.md §7 and §8. */
export const PETITION = {
  /** A petition opens with one backer per this many people, rounded up: ⌈10%⌉ of the population (§8). */
  openPer: 10,
  /** Seconds between a backer gained or lost (§8). */
  backerEvery: 4,
  /** Granting lifts mood by this × the backer share (§8). */
  grantLift: 10,
  /** Refusing drops mood by this × the backer share (§8). */
  refuseDrop: 20,
  /** A waiting petition lowers the mood target by this × the backer share (§7). */
  waitingDrop: 20,
  /** A refused petition can't return for this many seconds: 5 years (§8). */
  coolOff: 5 * YEAR_SECONDS,
} as const;

/** The share of the realm's people who back a petition of `backers`; 0 for an empty realm. */
export function backerShare(realm: Realm, backers: number): number {
  const people = population(realm);
  return people > 0 ? Math.min(1, backers / people) : 0;
}

/**
 * Moves mood by `delta` at once, kept within its range, and writes a change of
 * band to the Chronicle as the per-step drift does (§7). Returns the realm and
 * the change actually made, which a clamp at 0 or 100 can make smaller than `delta`.
 */
export function shiftMood(realm: Realm, delta: number): { realm: Realm; moved: number } {
  const mood = Math.min(MOOD.max, Math.max(MOOD.min, realm.mood + delta));
  let next: Realm = { ...realm, mood };
  const was = moodBand(realm.mood);
  const now = moodBand(mood);
  if (now !== was) next = chronicle(next, 'realm', bandLine(was, now));
  return { realm: next, moved: mood - realm.mood };
}

/**
 * The price of a refusal (§8) on `building`'s petition that had `share` of the
 * people behind it: first any grant's `lift` is taken back, then mood drops by
 * 20 × share, and the 5-year cool-off starts. The caller writes the Chronicle
 * line that says why.
 */
export function refuseCost(
  realm: Realm,
  building: Construction,
  share: number,
  lift: number,
): Realm {
  const { realm: next } = shiftMood(realm, -lift - PETITION.refuseDrop * share);
  return {
    ...next,
    refusedUntil: { ...next.refusedUntil, [building]: next.time + PETITION.coolOff },
  };
}
