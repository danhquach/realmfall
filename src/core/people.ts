/** People, jobs, food and the per-second rates of every store (docs/design.md §3, §4). */
import { type Job, JOBS, type Realm, type Resource } from './model.ts';

/** Per-second values from docs/design.md §3. Starting points for balancing. */
export const RATES = {
  farmerGrain: 1.5,
  woodcutterWood: 0.8,
  minerOre: 0.4,
  /** Food each person eats, in food units (§3). */
  eats: 0.5,
} as const;

/** Food units in one grain and one flour (§3). */
export const FOOD_VALUE = { grain: 1, flour: 3 } as const;

/** docs/design.md §3 and §4. */
export const PEOPLE = {
  baseHousing: 15,
  hutHousing: 5,
  growthEvery: 4,
  /** Growth needs grain plus flour over this (§4). */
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

/** Food the realm eats per second, in food units (§3). */
export function foodNeeded(realm: Realm): number {
  return population(realm) * RATES.eats;
}

/**
 * Grain and flour eaten per second over a step of `dt` seconds (§3): flour
 * first, as far as the flour in store lasts the step, and the rest from grain.
 */
export function eating(realm: Realm, dt = 1): { grain: number; flour: number } {
  const need = foodNeeded(realm);
  // A zero step still eats from a non-empty flour store first.
  const flour = Math.min(
    need / FOOD_VALUE.flour,
    realm.stores.flour / Math.max(dt, Number.MIN_VALUE),
  );
  return { flour, grain: (need - flour * FOOD_VALUE.flour) / FOOD_VALUE.grain };
}

/**
 * Starvation shortfall s (§4): while grain and flour are both at 0, the share
 * of food needed (in food units) that production doesn't cover, from 0 (fed)
 * to 1 (nothing made). 0 while any grain or flour is left.
 *
 * TODO(#108 Mill and flour): add the millers' flour to the food made (§4 Starvation).
 */
export function shortfall(realm: Realm): number {
  if (realm.stores.grain > 0 || realm.stores.flour > 0) return 0;
  const needed = foodNeeded(realm);
  const made = realm.jobs.farmer * RATES.farmerGrain * FOOD_VALUE.grain;
  return needed > made ? (needed - made) / needed : 0;
}

/**
 * Net change per second of every store over a step of `dt` seconds (§3, §4):
 * people eat flour first, then grain; wood and ore shrink by (1 − s) while
 * starving, farming does not.
 */
export function rates(realm: Realm, dt = 1): Record<Resource, number> {
  const fed = 1 - shortfall(realm);
  const eaten = eating(realm, dt);
  return {
    grain: realm.jobs.farmer * RATES.farmerGrain - eaten.grain,
    flour: -eaten.flour,
    wood: realm.jobs.woodcutter * RATES.woodcutterWood * fed,
    ore: realm.jobs.miner * RATES.minerOre * fed,
    tools: 0,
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
