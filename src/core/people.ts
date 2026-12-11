/** People, jobs, food and the per-second rates of every store (docs/design.md §3, §4). */
import { type Job, JOBS, type Realm, type Resource } from './model.ts';

/** Per-second values from docs/design.md §3. Starting points for balancing. */
export const RATES = {
  farmerFood: 1.5,
  woodcutterWood: 0.8,
  minerIron: 0.4,
  civilianEats: 0.5,
} as const;

/** docs/design.md §3 and §4. */
export const PEOPLE = {
  baseHousing: 15,
  hutHousing: 5,
  growthEvery: 4,
  growthMinFood: 5,
  hungerPerLeaver: 4,
} as const;

/** Every peasant with a job, builders included (§4, §5). */
export function workers(realm: Realm): number {
  return JOBS.reduce((sum, job) => sum + realm.jobs[job], 0);
}

export function population(realm: Realm): number {
  return realm.idle + workers(realm);
}

/** Whole, non-negative count; anything else (NaN, negative, fractional part) is trimmed. */
export function wholeCount(count: number): number {
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

/** Moves up to `count` idle peasants into `job`; asks beyond the idle pool are capped. */
export function assign(realm: Realm, job: Job, count = 1): Realm {
  const n = Math.min(wholeCount(count), realm.idle);
  if (n === 0) return realm;
  return { ...realm, idle: realm.idle - n, jobs: { ...realm.jobs, [job]: realm.jobs[job] + n } };
}

/** Moves up to `count` workers from `job` back to idle; asks beyond the job's headcount are capped. */
export function unassign(realm: Realm, job: Job, count = 1): Realm {
  const n = Math.min(wholeCount(count), realm.jobs[job]);
  if (n === 0) return realm;
  return { ...realm, idle: realm.idle + n, jobs: { ...realm.jobs, [job]: realm.jobs[job] - n } };
}

/**
 * Starvation shortfall s (§4): while food is at 0, the share of food eaten that
 * production doesn't cover, from 0 (fed) to 1 (no food at all). 0 while any
 * food is left.
 */
export function shortfall(realm: Realm): number {
  if (realm.stores.food > 0) return 0;
  const eaten = population(realm) * RATES.civilianEats;
  const produced = realm.jobs.farmer * RATES.farmerFood;
  return eaten > produced ? (eaten - produced) / eaten : 0;
}

/** Net change per second of every store (§3, §4): wood and iron shrink by (1 − s) while starving. */
export function rates(realm: Realm): Record<Resource, number> {
  const fed = 1 - shortfall(realm);
  return {
    food: realm.jobs.farmer * RATES.farmerFood - population(realm) * RATES.civilianEats,
    wood: realm.jobs.woodcutter * RATES.woodcutterWood * fed,
    iron: realm.jobs.miner * RATES.minerIron * fed,
  };
}

/**
 * Removes one starving person (§4): idle peasants first, then builders, miners,
 * woodcutters and farmers (so farmers stay longest).
 */
export function loseOne(realm: Realm): Realm {
  if (realm.idle > 0) return { ...realm, idle: realm.idle - 1 };
  for (const job of ['builder', 'miner', 'woodcutter', 'farmer'] as const) {
    if (realm.jobs[job] > 0)
      return { ...realm, jobs: { ...realm.jobs, [job]: realm.jobs[job] - 1 } };
  }
  return realm;
}
