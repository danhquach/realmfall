import { advance } from './loop.ts';
import {
  assign,
  createRealm,
  FOOD_VALUE,
  housingCap,
  order,
  PEOPLE,
  population,
  queued,
  rates,
  RESOURCES,
  storeCaps,
  unassign,
  YEAR_SECONDS,
  type Construction,
  type Realm,
  type Resource,
} from './realm.ts';

/**
 * Headless balance runner (RF-060): plays a run with a fixed, simple strategy
 * and records the realm at the end of each year, so changes to the numbers in
 * docs/design.md can be compared run against run. Pure, like the rest of core;
 * scripts/sim.mjs prints the table.
 */

/** The scripted player's thresholds. Deliberately plain: a baseline, not an optimal player. */
export const STRATEGY = {
  /** Food per second (in food units) kept in hand before any idle peasant goes anywhere but the farms. */
  foodMargin: 1,
  /** A store this full (share of its cap) asks for the next Storehouse level. */
  storeFull: 0.9,
  /** Huts owned before their next level is worth buying. */
  upgradeAfter: 10,
  /** People per builder kept on the job (at least one). */
  peoplePerBuilder: 7,
} as const;

export interface YearRow {
  year: number;
  stores: Record<Resource, number>;
  population: number;
}

export const SIM_LIMITS = { defaultYears: 100, maxYears: 10_000, defaultSeed: 1 } as const;

function row(realm: Realm, year: number): YearRow {
  return {
    year,
    stores: { ...realm.stores },
    population: population(realm),
  };
}

/**
 * Orders, one of each at a time: a Hut when housing is one Hut from full, a
 * Storehouse level when a store is nearly capped, and the next Huts level once
 * STRATEGY.upgradeAfter Huts stand. Each is ordered only while none of its kind
 * is queued, so the queue never clogs.
 */
function buildUp(realm: Realm): Realm {
  const once = (c: Construction) => (queued(realm, c) === 0 ? order(realm, c) : realm);
  if (population(realm) + PEOPLE.hutHousing >= housingCap(realm)) realm = once('hut');
  if (realm.buildings.hut >= STRATEGY.upgradeAfter) realm = once('hutLevel');
  const caps = storeCaps(realm);
  if (RESOURCES.some((k) => realm.stores[k] >= caps[k] * STRATEGY.storeFull))
    realm = once('storehouse');
  return realm;
}

/**
 * Keeps one builder per STRATEGY.peoplePerBuilder people (at least one) while
 * anything is queued, and one otherwise; any surplus goes back to idle.
 */
function staffBuilders(realm: Realm): Realm {
  const busy = realm.queue.length > 0;
  const want = busy ? Math.max(1, Math.floor(population(realm) / STRATEGY.peoplePerBuilder)) : 1;
  const have = realm.jobs.builder;
  return want > have
    ? assign(realm, 'builder', want - have)
    : unassign(realm, 'builder', have - want);
}

/** Food made minus food eaten per second, in food units (§3). */
function foodRate(realm: Realm): number {
  const r = rates(realm);
  return r.grain * FOOD_VALUE.grain + r.flour * FOOD_VALUE.flour;
}

/** Puts every idle peasant to work: farms until food clears the margin, then wood and ore 2:1. */
function employ(realm: Realm): Realm {
  while (realm.idle > 0) {
    const job =
      foodRate(realm) < STRATEGY.foodMargin
        ? 'farmer'
        : realm.jobs.woodcutter <= realm.jobs.miner * 2
          ? 'woodcutter'
          : 'miner';
    realm = assign(realm, job);
  }
  return realm;
}

/** One year of decisions, made at the start of the year. */
export function decide(realm: Realm): Realm {
  realm = buildUp(realm);
  realm = staffBuilders(realm);
  return employ(realm);
}

/**
 * Plays `years` years from a fresh realm on `seed` and returns one row per
 * year, taken at the end of that year.
 */
export function simulate(years: number, seed: number): YearRow[] {
  let realm = createRealm(seed);
  const rows: YearRow[] = [];
  for (let y = 0; y < years; y++) {
    realm = advance(decide(realm), YEAR_SECONDS).realm;
    rows.push(row(realm, y + 1));
  }
  return rows;
}

const COLUMNS: { title: string; cell: (r: YearRow) => string }[] = [
  { title: 'Year', cell: (r) => String(r.year) },
  ...RESOURCES.map((k) => ({
    title: k[0]!.toUpperCase() + k.slice(1),
    cell: (r: YearRow) => String(Math.floor(r.stores[k])),
  })),
  { title: 'Pop', cell: (r) => String(r.population) },
];

/** The rows as a right-aligned plain-text table, one line per year under a header. */
export function formatTable(rows: readonly YearRow[]): string {
  const cells = [COLUMNS.map((c) => c.title), ...rows.map((r) => COLUMNS.map((c) => c.cell(r)))];
  const widths = COLUMNS.map((_, i) => Math.max(...cells.map((line) => line[i]!.length)));
  return cells.map((line) => line.map((s, i) => s.padStart(widths[i]!)).join('  ')).join('\n');
}

/**
 * Reads `--years N` and `--seed N` from command-line arguments. Values must be
 * plain digits (years 1..10 000, seed 0..2³²−1); anything else, an unknown
 * or repeated flag, or a missing value is an error message rather than a guess.
 */
export function parseArgs(
  args: readonly string[],
): { years: number; seed: number } | { error: string } {
  const out: { years: number; seed: number } = {
    years: SIM_LIMITS.defaultYears,
    seed: SIM_LIMITS.defaultSeed,
  };
  const max = { years: SIM_LIMITS.maxYears, seed: 0xffff_ffff };
  const min = { years: 1, seed: 0 };
  const seen = new Set<string>();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const key = flag === '--years' ? 'years' : flag === '--seed' ? 'seed' : null;
    if (key === null)
      return { error: `Unknown argument. Usage: npm run sim -- [--years N] [--seed N]` };
    if (seen.has(key)) return { error: `--${key} is given more than once.` };
    seen.add(key);
    const value = args[i + 1] ?? '';
    const n = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
    if (!(n >= min[key] && n <= max[key]))
      return { error: `--${key} must be a whole number from ${min[key]} to ${max[key]}.` };
    out[key] = n;
  }
  return out;
}
