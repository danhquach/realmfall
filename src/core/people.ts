/** People, jobs, food and the per-second rates of every store (docs/design.md §3, §4). */
import { type Job, JOBS, type Realm, type Resource } from './model.ts';
import { workSpeed } from './mood.ts';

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
  houseHousing: 5,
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

/** Worker places per workplace (§5), and the builder places of §4. */
export const PLACES = {
  farm: 3,
  camp: 2,
  buildersBase: 2,
  /** One more builder place per this many people. */
  buildersPer: 10,
  /** Farmers grow this many times the grain needed (§4 Jobs). */
  grainMargin: 1.1,
} as const;

/**
 * Worker places for `job` (§4, §5): 3 per Farm, 2 per Woodcutter's camp, and
 * 2 + ⌊population / 10⌋ builders. Output only ever comes from filled places.
 *
 * TODO(#109 Mine, Blacksmith and tools): 3 miner places per Mine (§5); until then no miners.
 */
export function places(realm: Realm, job: Job): number {
  switch (job) {
    case 'farmer':
      return realm.buildings.farm * PLACES.farm;
    case 'woodcutter':
      return realm.buildings.camp * PLACES.camp;
    case 'miner':
      return 0;
    case 'builder':
      return PLACES.buildersBase + Math.floor(population(realm) / PLACES.buildersPer);
  }
}

/** Grain one farmer grows per second: 1.5 × the mood work speed (§4, §7). */
export function farmerOutput(realm: Realm): number {
  return RATES.farmerGrain * workSpeed(realm);
}

/**
 * Farmers needed to grow 1.1 × the grain eaten this second (§4 Jobs), before
 * the farm places limit it.
 *
 * TODO(#108 Mill and flour): add the grain the millers grind; TODO(#110 Storehouse and Tavern):
 * the grain the Taverns use. Farmer output will include tools (#109).
 */
export function farmersNeeded(realm: Realm): number {
  const grain = eating(realm).grain * PLACES.grainMargin;
  // The epsilon keeps float noise (1.1 × 7.5 / 1.5) from asking for one more farmer.
  return Math.max(0, Math.ceil(grain / farmerOutput(realm) - 1e-9));
}

/**
 * People sorted into places (§4 Jobs), food first; each step takes from the
 * people the earlier steps left over:
 * 1. farmers, enough for 1.1 × the grain needed, up to the farm places;
 * 2. builders, every builder place, while `building` (a site can be worked);
 * 3. woodcutters, every camp place; 4. miners, every mine place;
 * 5. farmers again, any farm places still empty; 6. the rest idle.
 * The same realm always gives the same assignment.
 *
 * TODO(#108 Mill and flour): millers first, up to the mill places (§4 Jobs step 1).
 * TODO(#109, #110): smiths and Tavern keepers before miners (§4 Jobs step 5).
 */
export function sortJobs(realm: Realm, building: boolean): Realm {
  let left = population(realm);
  const take = (n: number) => {
    const got = Math.max(0, Math.min(left, n));
    left -= got;
    return got;
  };
  const farmPlaces = places(realm, 'farmer');
  let farmer = take(Math.min(farmersNeeded(realm), farmPlaces));
  const builder = building ? take(places(realm, 'builder')) : 0;
  const woodcutter = take(places(realm, 'woodcutter'));
  const miner = take(places(realm, 'miner'));
  farmer = Math.min(farmPlaces, farmer + take(farmPlaces - farmer));
  return { ...realm, idle: left, jobs: { farmer, woodcutter, miner, builder } };
}

const JOB_WORDS: Record<Job, [string, string]> = {
  farmer: ['farmer', 'farmers'],
  woodcutter: ['woodcutter', 'woodcutters'],
  miner: ['miner', 'miners'],
  builder: ['builder', 'builders'],
};

/** The People line (§4): who does what, "6 farmers, 2 woodcutters, 2 idle"; jobs no one has are left out. */
export function peopleLine(realm: Realm): string {
  const parts = JOBS.filter((j) => realm.jobs[j] > 0).map(
    (j) => `${realm.jobs[j]} ${JOB_WORDS[j][realm.jobs[j] === 1 ? 0 : 1]}`,
  );
  if (realm.idle > 0) parts.push(`${realm.idle} idle`);
  return parts.length > 0 ? parts.join(', ') : 'No one';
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
  const made = realm.jobs.farmer * farmerOutput(realm) * FOOD_VALUE.grain;
  return needed > made ? (needed - made) / needed : 0;
}

/**
 * Net change per second of every store over a step of `dt` seconds (§3, §4):
 * people eat flour first, then grain; every job works at the mood work speed
 * (§7); wood and ore also shrink by (1 − s) while starving, farming does not.
 */
export function rates(realm: Realm, dt = 1): Record<Resource, number> {
  const work = workSpeed(realm);
  const fed = (1 - shortfall(realm)) * work;
  const eaten = eating(realm, dt);
  return {
    grain: realm.jobs.farmer * farmerOutput(realm) - eaten.grain,
    flour: -eaten.flour,
    wood: realm.jobs.woodcutter * RATES.woodcutterWood * fed,
    ore: realm.jobs.miner * RATES.minerOre * fed,
    tools: 0,
  };
}

/**
 * Removes one person who leaves (§4 Starvation): idle people first, then
 * miners, woodcutters, builders and farmers, so farmers stay longest.
 *
 * TODO(#108, #109, #110): smiths and Tavern keepers after miners, millers before farmers.
 */
export function loseOne(realm: Realm): Realm {
  if (realm.idle > 0) return { ...realm, idle: realm.idle - 1 };
  for (const job of ['miner', 'woodcutter', 'builder', 'farmer'] as const) {
    if (realm.jobs[job] > 0)
      return { ...realm, jobs: { ...realm.jobs, [job]: realm.jobs[job] - 1 } };
  }
  return realm;
}
