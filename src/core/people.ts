/** People, jobs, food and the per-second rates of every store (docs/design.md §3, §4). */
import { type Job, JOBS, type Realm, type Resource } from './model.ts';
import { workSpeed } from './mood.ts';
import { storeCaps } from './stores.ts';
import { crewFor, equip, strength, TOOLS } from './tools.ts';

/** Per-second values from docs/design.md §3. Starting points for balancing. */
export const RATES = {
  farmerGrain: 1.5,
  woodcutterWood: 0.8,
  minerOre: 0.4,
  /** Grain one miller grinds into the same flour per second (§3). */
  millerGrain: 1.5,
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
  mill: 2,
  mine: 3,
  blacksmith: 1,
  buildersBase: 2,
  /** One more builder place per this many people. */
  buildersPer: 10,
  /** Farmers grow this many times the grain needed (§4 Jobs). */
  grainMargin: 1.1,
} as const;

/** People one Mill makes flour for: its miller places × grain ground × 3 food ÷ food eaten per person (§5): 18. */
export const MILL_COVERS = (PLACES.mill * RATES.millerGrain * FOOD_VALUE.flour) / RATES.eats;

/**
 * Worker places for `job` (§4, §5): 3 per Farm, 2 per Woodcutter's camp, 2 per Mill, 3 per Mine,
 * 1 per Blacksmith, and 2 + ⌊population / 10⌋ builders. Output only ever comes from filled places.
 */
export function places(realm: Realm, job: Job): number {
  switch (job) {
    case 'farmer':
      return realm.buildings.farm * PLACES.farm;
    case 'miller':
      return realm.buildings.mill * PLACES.mill;
    case 'woodcutter':
      return realm.buildings.camp * PLACES.camp;
    case 'miner':
      return realm.buildings.mine * PLACES.mine;
    case 'smith':
      return realm.buildings.blacksmith * PLACES.blacksmith;
    case 'builder':
      return PLACES.buildersBase + Math.floor(population(realm) / PLACES.buildersPer);
  }
}

/** Whole tools in the store: each equips one worker (§5 Tools). */
function wholeTools(realm: Realm): number {
  return Math.floor(realm.stores.tools);
}

/** How many workers of each job hold a tool now (§5 Tools): the whole tools, handed out in sort order. */
export function toolsHeld(realm: Realm): Record<Job, number> {
  return equip(realm.stores.tools, realm.jobs);
}

/** Workers holding a tool, so wearing it (§5). */
export function toolsInUse(realm: Realm): number {
  const held = toolsHeld(realm);
  return JOBS.reduce((sum, job) => sum + held[job], 0);
}

/** The tools line (§5 Tools): "12 of 30 workers have tools". */
export function toolsLine(realm: Realm): string {
  return `${toolsInUse(realm)} of ${workers(realm)} workers have tools`;
}

/** What `job`'s workers do in worker-equivalents: each one, plus 50% for each with a tool (§5 Tools). */
function power(realm: Realm, job: Job): number {
  return strength(realm.jobs[job], toolsHeld(realm)[job]);
}

/** Grain one farmer without a tool grows per second: 1.5 × the mood work speed (§4, §7). */
export function farmerOutput(realm: Realm): number {
  return RATES.farmerGrain * workSpeed(realm);
}

/** Grain per second all the farmers grow, tools included (§5 Tools). */
function farmed(realm: Realm): number {
  return power(realm, 'farmer') * farmerOutput(realm);
}

/** Grain one miller without a tool grinds into flour per second: 1.5 × the mood work speed (§3, §7). */
export function millerOutput(realm: Realm): number {
  return RATES.millerGrain * workSpeed(realm);
}

/**
 * Millers needed to make flour for everyone (§4 Jobs step 1): ⌈(population ÷ 6 +
 * Tavern flour) ÷ miller output⌉, before the mill places limit it. The tools in store
 * go to millers first (§5), so the first ones work 50% faster.
 *
 * TODO(#110 Storehouse and Tavern): add the flour the Taverns use, 0.2/s each (§7).
 */
export function millersNeeded(realm: Realm): number {
  const flour = foodNeeded(realm) / FOOD_VALUE.flour;
  // The epsilon keeps float noise (18 ÷ 6 ÷ 1.5) from asking for one more miller.
  return crewFor(flour, millerOutput(realm), wholeTools(realm));
}

/** Seconds as a divisor: a zero step still reads the stores as per-second amounts. */
function secs(dt: number): number {
  return Math.max(dt, Number.MIN_VALUE);
}

/**
 * Grain per second the millers grind over a step of `dt` seconds, given `grain` per
 * second of it to grind, with their output scaled by `fed` (§3, §4). The millers
 * work at full output unless something limits them:
 * - the grain: they can't grind more than there is (`grain`);
 * - the flour cap: flour that would be lost over the cap is not made, so at the cap
 *   they grind only what people eat, flour for 100% of the people (§3 Caps).
 * Their flour is made grain for grain, so this is also the flour made.
 */
function grindLimit(realm: Realm, dt: number, grain: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).flour - realm.stores.flour) / secs(dt));
  const eaten = foodNeeded(realm) / FOOD_VALUE.flour;
  return Math.max(
    0,
    Math.min(power(realm, 'miller') * millerOutput(realm) * fed, grain, room + eaten),
  );
}

/**
 * Grain per second the millers grind over a step of `dt` seconds (§3, §4): at full
 * output while fed, × (1 − s) while starving like every job but farming, never more
 * than the grain in store plus what the farmers grow, nor more flour than fits under the cap.
 * Millers take their grain before people do: flour is worth 3 food.
 */
export function grinding(realm: Realm, dt = 1): number {
  const grain = realm.stores.grain / secs(dt) + farmed(realm);
  return grindLimit(realm, dt, grain, 1 - shortfall(realm));
}

/**
 * Farmers needed to grow 1.1 × the grain needed each second when `millers` millers
 * grind at full output (§4 Jobs step 2): the grain eaten once the flour they make is
 * eaten, plus the grain they grind, before the farm places limit it. It reads no store
 * of food, so the same people always sort the same way. Output includes tools (§4, §5):
 * the whole tools in store go to the millers first, then the farmers, so the millers grind
 * and the farmers grow faster by the same 50% on the tools each holds.
 *
 * TODO(#110 Storehouse and Tavern): add the grain the Taverns use.
 */
function farmersFor(realm: Realm, millers: number): number {
  const need = foodNeeded(realm);
  const tools = wholeTools(realm);
  const ground = strength(millers, tools) * millerOutput(realm);
  const flour = Math.min(need / FOOD_VALUE.flour, ground);
  const grain =
    ((need - flour * FOOD_VALUE.flour) / FOOD_VALUE.grain + ground) * PLACES.grainMargin;
  return crewFor(grain, farmerOutput(realm), tools - Math.min(millers, tools));
}

/** Farmers needed for the millers the realm has now (see farmersFor()). */
export function farmersNeeded(realm: Realm): number {
  return farmersFor(realm, realm.jobs.miller);
}

/**
 * People sorted into places (§4 Jobs), food first; each step takes from the
 * people the earlier steps left over:
 * 1. millers: the largest number m, up to the mill places and the number needed, whose
 *    grain the farmers can grow: m × miller grain ≤ min(farmers needed for m millers, farm
 *    places, population − m) × farmer output, both with the tools they hold (§5). Flour is
 *    worth 3 food, so millers are always worth it while farmers can feed them, and a mill
 *    never takes the people who would grow its grain. No food store is read, so the sort
 *    can't flap as grain and flour change;
 * 2. farmers, enough for 1.1 × the grain needed (eaten and ground), up to the farm places;
 * 3. builders, every builder place, while `building` (a site can be worked);
 * 4. woodcutters, every camp place; 5. smiths, every smithy place, then miners, every mine place;
 * 6. farmers again, any farm places still empty; 7. the rest idle.
 * The same realm always gives the same assignment.
 *
 * TODO(#110 Storehouse and Tavern): Tavern keepers before smiths (§4 Jobs step 5).
 */
export function sortJobs(realm: Realm, building: boolean): Realm {
  const people = population(realm);
  let left = people;
  const take = (n: number) => {
    const got = Math.max(0, Math.min(left, n));
    left -= got;
    return got;
  };
  const farmPlaces = places(realm, 'farmer');
  const wanted = Math.min(places(realm, 'miller'), millersNeeded(realm));
  let m = Math.min(wanted, people);
  // The epsilon keeps float noise from refusing a miller the farmers feed exactly.
  const tools = wholeTools(realm);
  const fed = (k: number) =>
    strength(k, tools) * millerOutput(realm) <=
    strength(Math.min(farmersFor(realm, k), farmPlaces, people - k), tools - Math.min(k, tools)) *
      farmerOutput(realm) +
      1e-9;
  while (m > 0 && !fed(m)) m--;
  const miller = take(m);
  let farmer = take(Math.min(farmersFor(realm, miller), farmPlaces));
  const builder = building ? take(places(realm, 'builder')) : 0;
  const woodcutter = take(places(realm, 'woodcutter'));
  const smith = take(places(realm, 'smith'));
  const miner = take(places(realm, 'miner'));
  farmer = Math.min(farmPlaces, farmer + take(farmPlaces - farmer));
  return { ...realm, idle: left, jobs: { farmer, miller, woodcutter, miner, smith, builder } };
}

const JOB_WORDS: Record<Job, [string, string]> = {
  farmer: ['farmer', 'farmers'],
  miller: ['miller', 'millers'],
  woodcutter: ['woodcutter', 'woodcutters'],
  miner: ['miner', 'miners'],
  smith: ['smith', 'smiths'],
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
 * Grain and flour eaten per second over a step of `dt` seconds when the millers
 * make `ground` flour a second: flour first, as far as the flour in store plus
 * what is made lasts the step, and the rest from grain.
 */
function eatenWith(realm: Realm, dt: number, ground: number): { grain: number; flour: number } {
  const need = foodNeeded(realm);
  // A zero step still eats from a non-empty flour store first.
  const flour = Math.min(need / FOOD_VALUE.flour, realm.stores.flour / secs(dt) + ground);
  return { flour, grain: (need - flour * FOOD_VALUE.flour) / FOOD_VALUE.grain };
}

/**
 * Grain and flour eaten per second over a step of `dt` seconds (§3): flour
 * first, as far as the flour in store and the flour the millers make lasts the
 * step, and the rest from grain.
 */
export function eating(realm: Realm, dt = 1): { grain: number; flour: number } {
  return eatenWith(realm, dt, grinding(realm, dt));
}

/**
 * Starvation shortfall s (§4): while grain and flour are both at 0, the share
 * of food needed (in food units) that production doesn't cover, from 0 (fed)
 * to 1 (nothing made). 0 while any grain or flour is left. The food made is
 * what the farmers grow, with the grain the millers can grind of it worth 3
 * instead of 1 as flour. The millers count at full output: their (1 − s) penalty
 * applies to the flour they actually make, so s never depends on itself.
 */
export function shortfall(realm: Realm): number {
  if (realm.stores.grain > 0 || realm.stores.flour > 0) return 0;
  const needed = foodNeeded(realm);
  const grain = farmed(realm);
  const ground = grindLimit(realm, 1, grain, 1);
  const made = (grain - ground) * FOOD_VALUE.grain + ground * FOOD_VALUE.flour;
  return needed > made ? (needed - made) / needed : 0;
}

/**
 * Tools per second the smiths make over a step of `dt` seconds (§3, §5): one per 5 s each,
 * 50% faster with a tool, × (1 − s) while starving and the mood work speed. They can't use more
 * ore or wood than there is (the store plus what is dug and cut that second), so no store goes
 * below 0, and at the tools cap they make only what wears out, so no tool is lost to the cap.
 */
export function smithing(realm: Realm, dt = 1): number {
  const fed = (1 - shortfall(realm)) * workSpeed(realm);
  const ore = realm.stores.ore / secs(dt) + power(realm, 'miner') * RATES.minerOre * fed;
  const wood =
    realm.stores.wood / secs(dt) + power(realm, 'woodcutter') * RATES.woodcutterWood * fed;
  const wear = toolsInUse(realm) / TOOLS.wearSeconds;
  const room = Math.max(0, (storeCaps(realm).tools - realm.stores.tools) / secs(dt)) + wear;
  const made = (power(realm, 'smith') / TOOLS.smithSeconds) * fed;
  return Math.max(0, Math.min(made, ore / TOOLS.smithOre, wood / TOOLS.smithWood, room));
}

/**
 * Net change per second of every store over a step of `dt` seconds (§3, §4, §5):
 * people eat flour first, then grain; every job works at the mood work speed
 * (§7), 50% faster with a tool; wood, ore, tools and the millers' grinding also
 * shrink by (1 − s) while starving, farming does not. Millers turn grain into
 * flour grain for grain; smiths turn 1 ore and 1 wood into a tool; tools in use wear.
 */
export function rates(realm: Realm, dt = 1): Record<Resource, number> {
  const work = workSpeed(realm);
  const fed = (1 - shortfall(realm)) * work;
  const ground = grinding(realm, dt);
  const eaten = eatenWith(realm, dt, ground);
  const smithed = smithing(realm, dt);
  return {
    grain: farmed(realm) - eaten.grain - ground,
    flour: ground - eaten.flour,
    wood: power(realm, 'woodcutter') * RATES.woodcutterWood * fed - smithed * TOOLS.smithWood,
    ore: power(realm, 'miner') * RATES.minerOre * fed - smithed * TOOLS.smithOre,
    tools: smithed - toolsInUse(realm) / TOOLS.wearSeconds,
  };
}

/**
 * Removes one person who leaves (§4 Starvation): idle people first, then
 * miners, smiths, woodcutters, builders, millers and farmers, so farmers stay longest.
 *
 * TODO(#110 Storehouse and Tavern): Tavern keepers leave after smiths, before woodcutters.
 */
export function loseOne(realm: Realm): Realm {
  if (realm.idle > 0) return { ...realm, idle: realm.idle - 1 };
  for (const job of ['miner', 'smith', 'woodcutter', 'builder', 'miller', 'farmer'] as const) {
    if (realm.jobs[job] > 0)
      return { ...realm, jobs: { ...realm.jobs, [job]: realm.jobs[job] - 1 } };
  }
  return realm;
}
