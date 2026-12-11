import { advance } from './loop.ts';
import {
  BUILDINGS,
  canAfford,
  createRealm,
  grant,
  orderCost,
  population,
  refuse,
  CORE_GOODS,
  type Realm,
  type Resource,
  YEAR_SECONDS,
} from './realm.ts';

/**
 * Headless balance runner (§18): plays a run with a named petition policy and
 * records the realm at the end of each year, so changes to the numbers in
 * docs/design.md can be compared run against run. Pure, like the rest of core;
 * scripts/sim.mjs prints the table.
 *
 * The player only answers petitions; people pick their own jobs (§4) and build
 * their own Houses, Farms and camps (§6), and no command is given (§9).
 */

/** How the scripted lord answers every open petition (§8). */
export const POLICIES = ['grant-affordable', 'grant-all', 'refuse-all'] as const;

export type Policy = (typeof POLICIES)[number];

export interface YearRow {
  year: number;
  stores: Record<Resource, number>;
  population: number;
  mood: number;
  /** Buildings standing plus Storehouse levels: what the realm has built so far. */
  built: number;
}

export const SIM_LIMITS = {
  defaultYears: 100,
  maxYears: 10_000,
  defaultSeed: 1,
  defaultPolicy: 'grant-affordable' satisfies Policy,
  /** Years with no new building, Storehouse level or population peak that count as a stall. */
  stallYears: 20,
} as const;

/** Buildings standing plus Storehouse levels. */
function builtCount(realm: Realm): number {
  return BUILDINGS.reduce((n, b) => n + realm.buildings[b], realm.storehouse);
}

function row(realm: Realm, year: number): YearRow {
  return {
    year,
    stores: { ...realm.stores },
    population: population(realm),
    mood: realm.mood,
    built: builtCount(realm),
  };
}

/**
 * Answers every open petition by `policy` (§8): grant-all grants each one that
 * can be granted (its cost is paid when work starts, §6); grant-affordable
 * grants only those whose cost the stores already hold and leaves the rest
 * waiting; refuse-all refuses each one.
 */
export function decide(realm: Realm, policy: Policy): Realm {
  let next = realm;
  for (const { building } of realm.petitions) {
    if (policy === 'refuse-all') next = refuse(next, building);
    else if (policy === 'grant-all' || canAfford(next, orderCost(next, building)))
      next = grant(next, building);
  }
  return next;
}

/**
 * Plays `years` years from a fresh realm on `seed`, answering petitions by
 * `policy` once a second, and returns one row per year, taken at the end of
 * that year.
 */
export function simulate(years: number, seed: number, policy: Policy): YearRow[] {
  let realm = createRealm(seed);
  const rows: YearRow[] = [];
  for (let y = 0; y < years; y++) {
    for (let s = 0; s < YEAR_SECONDS; s++) realm = advance(decide(realm, policy), 1).realm;
    rows.push(row(realm, y + 1));
  }
  return rows;
}

/**
 * The first year that ends a stall (§16): the realm fell, or SIM_LIMITS.stallYears
 * years passed with no new building, Storehouse level or population peak.
 * Null when the run never stalls.
 */
export function stallYear(rows: readonly YearRow[]): number | null {
  let peak = { built: -1, population: -1 };
  let since = 0;
  for (const r of rows) {
    if (r.population === 0) return r.year;
    const progress = r.built > peak.built || r.population > peak.population;
    peak = {
      built: Math.max(peak.built, r.built),
      population: Math.max(peak.population, r.population),
    };
    since = progress ? 0 : since + 1;
    if (since >= SIM_LIMITS.stallYears) return r.year;
  }
  return null;
}

const COLUMNS: { title: string; cell: (r: YearRow) => string }[] = [
  { title: 'Year', cell: (r) => String(r.year) },
  ...CORE_GOODS.map((k) => ({
    title: k[0]!.toUpperCase() + k.slice(1),
    cell: (r: YearRow) => String(Math.floor(r.stores[k])),
  })),
  { title: 'Pop', cell: (r) => String(r.population) },
  { title: 'Mood', cell: (r) => String(Math.floor(r.mood)) },
  { title: 'Built', cell: (r) => String(r.built) },
];

/** The rows as a right-aligned plain-text table, one line per year under a header. */
export function formatTable(rows: readonly YearRow[]): string {
  const cells = [COLUMNS.map((c) => c.title), ...rows.map((r) => COLUMNS.map((c) => c.cell(r)))];
  const widths = COLUMNS.map((_, i) => Math.max(...cells.map((line) => line[i]!.length)));
  return cells.map((line) => line.map((s, i) => s.padStart(widths[i]!)).join('  ')).join('\n');
}

/** One line under the table: how the run ended (§16). */
export function verdict(rows: readonly YearRow[]): string {
  const last = rows.at(-1);
  if (!last) return 'No years played.';
  if (last.population === 0) return `Fallen in year ${last.year}.`;
  const stall = stallYear(rows);
  return stall === null
    ? `Never stalled: ${last.population} people, ${last.built} built.`
    : `Stalled by year ${stall}: no new building or people for ${SIM_LIMITS.stallYears} years.`;
}

type Args = { years: number; seed: number; policy: Policy };

const USAGE = `Usage: npm run sim -- [--years N] [--seed N] [--policy ${POLICIES.join('|')}]`;

/**
 * Reads `--years N`, `--seed N` and `--policy NAME` from command-line
 * arguments. Numbers must be plain digits (years 1..10 000, seed 0..2³²−1)
 * and the policy one of POLICIES exactly; anything else, an unknown or
 * repeated flag, or a missing value is an error message rather than a guess.
 */
export function parseArgs(args: readonly string[]): Args | { error: string } {
  const out: Args = {
    years: SIM_LIMITS.defaultYears,
    seed: SIM_LIMITS.defaultSeed,
    policy: SIM_LIMITS.defaultPolicy,
  };
  const max = { years: SIM_LIMITS.maxYears, seed: 0xffff_ffff };
  const min = { years: 1, seed: 0 };
  const seen = new Set<string>();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const key =
      flag === '--years'
        ? 'years'
        : flag === '--seed'
          ? 'seed'
          : flag === '--policy'
            ? 'policy'
            : null;
    if (key === null) return { error: `Unknown argument. ${USAGE}` };
    if (seen.has(key)) return { error: `--${key} is given more than once.` };
    seen.add(key);
    const value = args[i + 1] ?? '';
    if (key === 'policy') {
      const policy = POLICIES.find((p) => p === value);
      if (!policy) return { error: `--policy must be one of: ${POLICIES.join(', ')}.` };
      out.policy = policy;
      continue;
    }
    const n = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
    if (!(n >= min[key] && n <= max[key]))
      return { error: `--${key} must be a whole number from ${min[key]} to ${max[key]}.` };
    out[key] = n;
  }
  return out;
}
