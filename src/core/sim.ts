import { advance } from './loop.ts';
import {
  BUILDINGS,
  beats,
  canAfford,
  canOrder,
  conquerRival,
  createRealm,
  answerCard,
  CARDS,
  grant,
  optionBlock,
  order,
  orderCost,
  plunderRival,
  population,
  queued,
  recruits,
  refuse,
  RIVAL,
  rivalBlock,
  scoutRival,
  shownChance,
  storeCaps,
  soldiers,
  train,
  trainBlock,
  CORE_GOODS,
  MARKET,
  upkeepOwed,
  type Construction,
  type Realm,
  type Resource,
  type Unit,
  UNITS,
  YEAR_SECONDS,
} from './realm.ts';

/**
 * Headless balance runner (§18): plays a run with a named petition policy and
 * records the realm at the end of each year, so changes to the numbers in
 * docs/design.md can be compared run against run. Pure, like the rest of core;
 * scripts/sim.mjs prints the table.
 *
 * The player only answers petitions; people pick their own jobs (§4) and build
 * their own Houses, Wheat farms and camps (§6), and no command is given (§9), except by
 * the `defend` policy, which also raises an army and the Wall (§18, §22).
 */

/** How the scripted lord answers every open petition (§8); `defend` also commands (§18). */
export const POLICIES = [
  'grant-affordable',
  'grant-all',
  'judged',
  'refuse-all',
  'defend',
  'conquer',
] as const;

export type Policy = (typeof POLICIES)[number];

export interface YearRow {
  year: number;
  stores: Record<Resource, number>;
  population: number;
  mood: number;
  /** Buildings standing plus Storehouse and Wall levels: what the realm has built so far. */
  built: number;
  /** Invasions repelled and lost so far (§22). */
  repelled: number;
  lost: number;
  /** Rivals conquered so far (§23). */
  conquests: number;
}

export const SIM_LIMITS = {
  defaultYears: 100,
  maxYears: 10_000,
  defaultSeed: 1,
  defaultPolicy: 'grant-affordable' satisfies Policy,
  /** Years with no new building, Storehouse level or population peak that count as a stall. */
  stallYears: 20,
  /** A realm with no new peak is still growing, not stalled, while its people are this much above where they were stallYears before (a realm climbing back from a loss). */
  recoveryGrowth: 0.02,
} as const;

/** Buildings standing plus Storehouse and Wall levels. */
function builtCount(realm: Realm): number {
  return BUILDINGS.reduce((n, b) => n + realm.buildings[b], realm.storehouse + realm.wall);
}

function row(realm: Realm, year: number): YearRow {
  return {
    year,
    stores: { ...realm.stores },
    population: population(realm),
    mood: realm.mood,
    built: builtCount(realm),
    repelled: realm.invasions.repelled,
    lost: realm.invasions.lost,
    conquests: realm.conquests,
  };
}

/** Soldiers and recruits `defend` keeps at most, as a share of the population (§18). */
const DEFEND_SHARE = 1 / 6;

/** Orders `c` when it can be ordered, none is queued and its cost is in store. */
function orderWhenAffordable(realm: Realm, c: Construction): Realm {
  if (queued(realm, c) > 0 || !canOrder(realm, c) || !canAfford(realm, orderCost(realm, c)))
    return realm;
  return order(realm, c);
}

/** The unit `defend` trains now (§18): one that counters the announced invasion's most numerous type if its weapons are in store, else any it can. */
function defenderToTrain(realm: Realm): Unit | null {
  const units = realm.scouted?.units;
  const most = units && UNITS.reduce((a, b) => (units[b] > units[a] ? b : a));
  const ready = UNITS.filter((u) => trainBlock(realm, u) === null);
  return (
    ready.find((u) => most && beats(u, most)) ??
    (ready.includes('cavalry') ? 'cavalry' : ready[0]) ??
    null
  );
}

/**
 * The `defend` policy's commands (§18): a Barracks, then once it stands a Quarry, a Fletcher, an Armory, each once
 * paid for; a unit trained now and then while soldiers are under a sixth of the people; and the next Wall level.
 */
function defend(realm: Realm): Realm {
  let next = realm;
  for (const c of ['barracks', 'quarry', 'fletcher', 'armory'] as const)
    if (next.buildings[c] === 0 && (c === 'barracks' || next.buildings.barracks > 0))
      next = orderWhenAffordable(next, c);
  // Soldiers draw upkeep once a Market stands (§21): keep Markets enough for the gold they draw (§18).
  if (
    next.buildings.barracks > 0 &&
    (next.buildings.market === 0 || upkeepOwed(next) > next.buildings.market * MARKET.gold)
  )
    next = orderWhenAffordable(next, 'market');
  next = orderWhenAffordable(next, 'wall');
  // Cavalry last (§18): a Horse pasture, then a Stable, once the Wall's first level stands.
  if (next.wall > 0)
    for (const c of ['horsePasture', 'stable'] as const)
      if (next.buildings[c] === 0 && (c === 'horsePasture' || next.buildings.horsePasture > 0))
        next = orderWhenAffordable(next, c);
  if ((soldiers(next) + recruits(next)) / population(next) < DEFEND_SHARE) {
    const unit = defenderToTrain(next);
    if (unit) next = train(next, unit);
  }
  return next;
}

/** `conquer` rescouts a rival whose facts are older than this many years, and keeps this much grain after a scout (§18). */
const CONQUER = { staleYears: 5, grainReserve: 100, sure: 0.7 } as const;

/**
 * The `conquer` policy's commands (§18): `defend`'s, then the rivals, one action a second at most: scout a
 * rival whose facts are missing or old; attack one the scouted win chance says is beatable, plundering
 * while gold is under the tribute and the rival has not been plundered, conquering otherwise. It never
 * pays tribute: with a Market the gold is always there, and a rival paid off to peace keeps its full
 * army, so buying peace pushed the first conquest to year 96 on seed 3 (§18).
 */
function conquer(realm: Realm): Realm {
  const next = defend(realm);
  for (const r of next.rivals) {
    const chance = shownChance(next, r);
    const stale = !r.facts || next.year - r.facts.year > CONQUER.staleYears;
    if (
      stale &&
      next.stores.grain >= RIVAL.scoutGrain + CONQUER.grainReserve &&
      rivalBlock(next, r.id, 'scout') === null
    )
      return scoutRival(next, r.id);
    if (chance === null) continue;
    if (chance >= CONQUER.sure && rivalBlock(next, r.id, 'conquer') === null)
      return next.stores.gold < RIVAL.tributeGold && r.plundered === null
        ? plunderRival(next, r.id)
        : conquerRival(next, r.id);
  }
  return next;
}

/**
 * Whether `judged` thinks the realm needs what `building`'s petition asks for (§8, §18): food and mood
 * (Mill, Bakery, Tavern) always; ore only while the store is under a tenth of its cap; tools always (the
 * petition itself needs them short); the Storehouse's first levels but not the later ones, which only
 * hold what the realm already has.
 */
function needed(realm: Realm, building: Construction): boolean {
  switch (building) {
    case 'mine':
      return realm.stores.ore < storeCaps(realm).ore * JUDGED.shortShare;
    case 'storehouse':
      return realm.storehouse < JUDGED.storehouseLevels;
    default:
      return true;
  }
}

/** What `judged` weighs (§8, §18). */
export const JUDGED = { shortShare: 0.1, storehouseLevels: 2 } as const;

/**
 * The `judged` policy's answers (§8, §18): petitions in order of backers, the most first, so a conflict is
 * won by the bigger side; each is granted when the realm needs it and its cost is in store, and refused
 * when it does not, so a faction's demands do not climb for nothing.
 */
function judge(realm: Realm): Realm {
  let next = realm;
  const asked = [...realm.petitions].sort((a, b) => b.backers - a.backers);
  for (const { building } of asked) {
    // A conflict can refuse a petition before its turn (§8).
    if (!next.petitions.some((p) => p.building === building)) continue;
    if (!needed(next, building)) next = refuse(next, building);
    else if (canAfford(next, orderCost(next, building))) next = grant(next, building);
  }
  return next;
}

/**
 * Answers every open petition by `policy` (§8): grant-all grants each one that
 * can be granted (its cost is paid when work starts, §6); grant-affordable
 * grants only those whose cost the stores already hold and leaves the rest
 * waiting; refuse-all refuses each one. `defend` grants when affordable and adds its commands.
 * Every policy also answers each open event card (§12): it pays for the option that is not the default when the stores
 * hold its cost, and otherwise leaves the card to its default.
 */
export function decide(realm: Realm, policy: Policy): Realm {
  let next = realm;
  for (const { id } of realm.cards) {
    const pay = (1 - CARDS[id].default) as 0 | 1;
    if (optionBlock(next, id, pay) === null) next = answerCard(next, id, pay);
  }
  if (policy === 'judged' || policy === 'defend' || policy === 'conquer') next = judge(next);
  else
    for (const { building } of realm.petitions) {
      if (policy === 'refuse-all') next = refuse(next, building);
      else if (policy === 'grant-all' || canAfford(next, orderCost(next, building)))
        next = grant(next, building);
    }
  if (policy === 'conquer') return conquer(next);
  return policy === 'defend' ? defend(next) : next;
}

/**
 * Plays `years` years from a fresh realm on `seed`, answering petitions by
 * `policy` once a second, and returns one row per year, taken at the end of
 * that year. With `untilConquest` the run ends at the year of the first conquest (§23).
 */
export function simulate(
  years: number,
  seed: number,
  policy: Policy,
  untilConquest = false,
): YearRow[] {
  let realm = createRealm(seed);
  const rows: YearRow[] = [];
  for (let y = 0; y < years; y++) {
    for (let s = 0; s < YEAR_SECONDS; s++) realm = advance(decide(realm, policy), 1).realm;
    rows.push(row(realm, y + 1));
    // The balance check (§18) stops a run at its first conquest.
    if (untilConquest && realm.conquests > 0) break;
  }
  return rows;
}

/**
 * The first year that ends a stall (§16): the realm fell, or SIM_LIMITS.stallYears
 * years passed with no new building, Storehouse level or population peak and the people
 * are not climbing back either (SIM_LIMITS.recoveryGrowth above their number that many years before).
 * Null when the run never stalls.
 */
export function stallYear(rows: readonly YearRow[]): number | null {
  let peak = { built: -1, population: -1 };
  let since = 0;
  for (const [i, r] of rows.entries()) {
    if (r.population === 0) return r.year;
    const progress = r.built > peak.built || r.population > peak.population;
    peak = {
      built: Math.max(peak.built, r.built),
      population: Math.max(peak.population, r.population),
    };
    since = progress ? 0 : since + 1;
    const before = rows[i - SIM_LIMITS.stallYears];
    const recovering =
      before !== undefined && r.population >= before.population * (1 + SIM_LIMITS.recoveryGrowth);
    if (since >= SIM_LIMITS.stallYears && !recovering) return r.year;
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

/** The line under the verdict: how many invasions were repelled and how many lost (§22). */
export function invasionLine(rows: readonly YearRow[]): string {
  const last = rows.at(-1);
  return `Invasions: ${last?.repelled ?? 0} repelled, ${last?.lost ?? 0} lost.`;
}

/** The line under the invasions: how many rivals were conquered and the year of the first (§23). */
export function conquestLine(rows: readonly YearRow[]): string {
  const last = rows.at(-1)?.conquests ?? 0;
  const first = rows.find((r) => r.conquests > 0);
  return first ? `Conquests: ${last}, the first in year ${first.year}.` : 'Conquests: none.';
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
