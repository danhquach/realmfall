import {
  BUILD_MAX,
  BUILDINGS,
  CARD,
  CARD_IDS,
  CHRONICLE_KINDS,
  CHRONICLE_MAX,
  CHRONICLE_TEXT_MAX,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  DESERT_EVERY,
  JOBS,
  GOALS,
  INVASION,
  LOOT_GOODS,
  type LootGood,
  RIVAL,
  RIVAL_INFO,
  RIVAL_LEVELS,
  RIVAL_NAME,
  STANCES,
  STYLES,
  TIMED_KINDS,
  type TimedEffect,
  DISASTER,
  MOOD,
  MOOD_BANDS,
  PETITION,
  PETITIONABLE,
  QUEUE_MAX,
  REQUESTERS,
  RESOURCES,
  TRAIN,
  UNITS,
  STOREHOUSE_MAX,
  YEAR_SECONDS,
  places,
  type ChronicleEntry,
  type Cost,
  type OpenCard,
  type Order,
  type Petition,
  type FactionState,
  DEMAND,
  FACTIONS,
  type Facts,
  type Realm,
  type Recruit,
  type Rival,
  type Scouted,
  WALL,
} from './realm.ts';

/** Bump when the saved shape changes; a save of any other version starts a new game. */
export const SAVE_VERSION = 31;

/**
 * Bounds that keep a hand-edited save from freezing the page: the simulation
 * loops over years, levels and people, so none of them may be absurd.
 */
export const SAVE_LIMITS = {
  /** Longest save string read, in characters; a full Chronicle is ~25 KB. */
  chars: 256 * 1024,
  /** Game seconds, ~31,000 years of play. */
  time: 1e12,
  /**
   * Growth and hunger backlog. Play keeps each under a few seconds;
   * tick() works a backlog off one person at a time, so a huge one would freeze it.
   */
  backlog: 1000,
  /** People and buildings. Nothing loops over these. */
  count: 1e300,
  /** Store amounts. */
  amount: 1e300,
  /** Far past any reachable level; caps stay finite up to ~640. */
  storehouse: STOREHOUSE_MAX,
  nameChars: 40,
  textChars: CHRONICLE_TEXT_MAX,
} as const;

/** Bounds on a rival's numbers (§23): far past any reachable one, so no loop over them can freeze the page. */
const RIVAL_LIMITS = {
  /** Units in an army or a ceiling: 250 × 1.25^60 is about 1.6e8. */
  units: 1e9,
  /** Conquests: each one is a battle won. */
  conquests: 1e6,
} as const;

/** Realm names: "Fenmere", or a numbered one "Fenmere 2". */
const NAME = /^[A-Z][a-z]+(?: [1-9][0-9]{0,8})?$/;
/** Chronicle text: printable ASCII only, so no control, bidi, zero-width or look-alike characters. */
const TEXT = /^[\x20-\x7e]+$/;

/** Latest time a Date can hold, in ms since the epoch. */
const MAX_DATE_MS = 8.64e15;

/**
 * The save string for `realm`, stamped with `savedAt` (ms since the epoch) so
 * the time away can be replayed on load (§14).
 */
export function serialize(realm: Realm, savedAt?: number): string {
  return JSON.stringify({ version: SAVE_VERSION, savedAt, realm });
}

/** A parsed save: the realm, and when it was saved (null for a save without a stamp). */
export interface Save {
  realm: Realm;
  savedAt: number | null;
}

/** Rejects the save; caught in parse(), never escapes it. */
function fail(): never {
  throw new Error('bad save');
}

type Raw = Record<string, unknown>;

function obj(v: unknown): Raw {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail();
  return v as Raw;
}

function arr(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) fail();
  return v;
}

/** An own property only: inherited ones (e.g. from a polluted prototype) are never read. */
function own(o: Raw, key: string): unknown {
  return Object.hasOwn(o, key) ? o[key] : undefined;
}

function num(v: unknown, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail();
  return v;
}

function int(v: unknown, min: number, max: number): number {
  const n = num(v, min, max);
  if (!Number.isInteger(n)) fail();
  return n;
}

function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') fail();
  return v;
}

function oneOf<T extends string>(v: unknown, list: readonly T[]): T {
  if (!list.includes(v as T)) fail();
  return v as T;
}

function text(v: unknown, pattern: RegExp, max: number): string {
  if (typeof v !== 'string' || v.length > max || !pattern.test(v)) fail();
  return v;
}

/** A record holding exactly `keys`, each read with `read`; a missing or extra key rejects it. */
function record<K extends string, V>(
  v: unknown,
  keys: readonly K[],
  read: (v: unknown, k: K) => V,
) {
  const o = obj(v);
  if (Object.keys(o).some((k) => !keys.includes(k as K))) fail();
  const out = {} as Record<K, V>;
  for (const k of keys) out[k] = read(own(o, k), k);
  return out;
}

/** A building site: its cost, its build work, work done no more than that, and whether it started or waits (§6). */
function order(v: unknown): Order {
  const o = obj(v);
  const paid = obj(own(o, 'cost'));
  const cost: Cost = {};
  for (const k of RESOURCES) {
    const x = own(paid, k);
    if (x !== undefined) cost[k] = num(x, 0, SAVE_LIMITS.amount);
  }
  const work = num(own(o, 'work'), Number.MIN_VALUE, SAVE_LIMITS.amount);
  const building = oneOf(own(o, 'building'), CONSTRUCTIONS);
  // A level is one order; anything else builds 1 to BUILD_MAX.
  const most = CONSTRUCTION_INFO[building].levelled ? 1 : BUILD_MAX;
  const started = bool(own(o, 'started'));
  const done = num(own(o, 'done'), 0, work);
  const waiting = bool(own(o, 'waiting'));
  // A site not started has taken nothing and has no work done; only a site not started waits (§6).
  if ((!started && done !== 0) || (started && waiting)) fail();
  const by = oneOf(own(o, 'by'), REQUESTERS);
  // Only a granted petition carries its backer share and mood lift, and a grant lifts by at most 10 × share (§8).
  const share = num(own(o, 'share'), 0, 1);
  const lift = num(own(o, 'lift'), 0, PETITION.grantLift);
  if (
    by !== 'petition'
      ? share !== 0 || lift !== 0
      : !(share > 0) || lift > PETITION.grantLift * share
  )
    fail();
  return {
    building,
    by,
    share,
    lift,
    count: int(own(o, 'count'), 1, most),
    cost,
    work,
    done,
    started,
    waiting,
  };
}

/** An open petition (§8): a building people can petition for, 1 backer up to the population, a timer under 4 s. */
function petition(v: unknown): Petition {
  const o = obj(v);
  return {
    building: oneOf(own(o, 'building'), PETITIONABLE),
    backers: int(own(o, 'backers'), 1, SAVE_LIMITS.count),
    // Play never banks a whole step: each 4 s moves a backer (§8).
    timer: int(own(o, 'timer'), 0, PETITION.backerEvery - 1),
    // A count reaching a strike starts over, so it stays under the strike's wait (§8).
    waited: int(own(o, 'waited'), 0, DEMAND.strikeAfter - 1),
  };
}

/** An open event card (§12): a card from the list and its time left, no more than a full wait. */
function card(v: unknown): OpenCard {
  const o = obj(v);
  return {
    id: oneOf(own(o, 'id'), CARD_IDS),
    // A card whose time reached 0 has already taken its default, so only a positive time is saved.
    left: num(own(o, 'left'), Number.MIN_VALUE, CARD.years * YEAR_SECONDS),
  };
}

/** The open event cards (§12): at most 2, none twice. */
function cards(v: unknown): OpenCard[] {
  const list = arr(v, CARD.maxOpen).map(card);
  if (new Set(list.map((c) => c.id)).size !== list.length) fail();
  return list;
}

/** The longest a disaster's effect runs, in seconds, by kind (§12): a drought a year, a plague its untended years. */
const TIMED_MAX = {
  drought: DISASTER.drought.seconds,
  plague: DISASTER.plague.years * YEAR_SECONDS,
} as const;

/** A disaster still running (§12): a kind from the list, time left up to its full length, and its amount (a percent for a drought, people for a plague). */
function timedEffect(v: unknown): TimedEffect {
  const o = obj(v);
  const kind = oneOf(own(o, 'kind'), TIMED_KINDS);
  return {
    kind,
    // An effect whose time reached 0 has ended and is not saved.
    left: num(own(o, 'left'), Number.MIN_VALUE, TIMED_MAX[kind]),
    amount: int(
      own(o, 'amount'),
      1,
      kind === 'drought' ? DISASTER.drought.percent : SAVE_LIMITS.count,
    ),
  };
}

/** The running disasters (§12): at most one of each kind. */
function timed(v: unknown): TimedEffect[] {
  const list = arr(v, TIMED_KINDS.length).map(timedEffect);
  if (new Set(list.map((t) => t.kind)).size !== list.length) fail();
  return list;
}

/** A faction's demand 0 to 3, the calm seconds under 10 years (0 with no demand) and the strike seconds left (§8). */
function faction(v: unknown): FactionState {
  const o = obj(v);
  const demand = int(own(o, 'demand'), 0, DEMAND.max);
  const calm = int(own(o, 'calm'), 0, DEMAND.calm - 1);
  if (demand === 0 && calm !== 0) fail();
  return { demand, calm, strike: int(own(o, 'strike'), 0, DEMAND.strike) };
}

/** A recruit in training (§21): a unit type from the list and its time left, no more than a full training. */
function recruit(v: unknown): Recruit {
  const o = obj(v);
  return {
    unit: oneOf(own(o, 'unit'), UNITS),
    left: num(own(o, 'left'), 0, TRAIN.seconds),
  };
}

/** Invasions fought (§22): repelled, lost, and how many of them were fought live, which can't be more than all. */
function invasions(v: unknown): Realm['invasions'] {
  const count = record(v, ['repelled', 'lost', 'live'], (x) => int(x, 0, SAVE_LIMITS.count));
  if (count.live > count.repelled + count.lost) fail();
  return count;
}

/**
 * The announced invasion (§22), or null: its number and at least one unit of the types. It was announced 30 s
 * before it arrives and is gone when it does, so the clock must be inside that window.
 */
function scouted(v: unknown, time: number, rivals: readonly Rival[]): Scouted | null {
  if (v === null) return null;
  const o = obj(v);
  const slot = int(own(o, 'slot'), 1, SAVE_LIMITS.time);
  // Bandits, or a rival on the list that sends it (§23).
  const from =
    own(o, 'from') === null ? null : text(own(o, 'from'), RIVAL_NAME, SAVE_LIMITS.nameChars);
  if (from !== null && !rivals.some((r) => r.name === from)) fail();
  const units = record(own(o, 'units'), UNITS, (x) => int(x, 0, SAVE_LIMITS.count));
  const arrives = slot * INVASION.every;
  if (time < arrives - INVASION.warn || time >= arrives) fail();
  if (UNITS.every((u) => units[u] === 0)) fail();
  return { slot, units, from };
}

/** A store of good `k`: no more than a full one for an army at the rival's ceiling (§23). */
const full = (k: LootGood, ceiling: number) => RIVAL.fullPerUnit[k] * ceiling;

/** What a scout learned (§23): no newer than the clock, an army no bigger than the rival's ceiling. */
function facts(
  v: unknown,
  year: number,
  ceiling: number,
  wall: readonly [number, number],
): Facts | null {
  if (v === null) return null;
  const o = obj(v);
  const army = record(own(o, 'army'), UNITS, (x) => int(x, 0, ceiling));
  if (UNITS.reduce((sum, u) => sum + army[u], 0) > ceiling) fail();
  return {
    year: int(own(o, 'year'), 1, year),
    army,
    wall: int(own(o, 'wall'), wall[0], wall[1]),
    people: int(own(o, 'people'), 0, ceiling * RIVAL.peoplePerUnit),
    stores: record(own(o, 'stores'), LOOT_GOODS, (x, k) => int(x, 0, full(k, ceiling))),
  };
}

/**
 * A rival (§23): a generated name, levels, stance and style from their lists, an army no bigger
 * than its ceiling, a wall inside its level's range, stores within a full store at its ceiling, and
 * facts that are no newer than the clock.
 */
function rival(v: unknown, time: number, year: number, conquests: number): Rival {
  const o = obj(v);
  const level = oneOf(own(o, 'level'), RIVAL_LEVELS);
  const wall = RIVAL_INFO[level].wall;
  const start = int(own(o, 'start'), 1, RIVAL_LIMITS.units);
  const ceiling = int(own(o, 'ceiling'), start, RIVAL_LIMITS.units);
  const army = record(own(o, 'army'), UNITS, (x) => int(x, 0, ceiling));
  if (UNITS.reduce((sum, u) => sum + army[u], 0) > ceiling) fail();
  const plundered = own(o, 'plundered');
  return {
    // Numbers 0, 1, 2 and one more for each conquest (§23).
    id: int(own(o, 'id'), 0, conquests + RIVAL.listed - 1),
    name: text(own(o, 'name'), RIVAL_NAME, SAVE_LIMITS.nameChars),
    level,
    stance: oneOf(own(o, 'stance'), STANCES),
    style: oneOf(own(o, 'style'), STYLES),
    start,
    ceiling,
    army,
    // Banked growth is under one unit (§23).
    growth: num(own(o, 'growth'), 0, 1 - Number.EPSILON),
    wall: int(own(o, 'wall'), wall[0], wall[1]),
    stores: record(own(o, 'stores'), LOOT_GOODS, (x, k) => num(x, 0, full(k, ceiling))),
    plundered: plundered === null ? null : num(plundered, 0, time),
    facts: facts(own(o, 'facts'), year, ceiling, wall),
  };
}

/** The listed rivals (§23): exactly three, with different numbers and names. */
function rivals(v: unknown, time: number, year: number, conquests: number): Rival[] {
  const list = arr(v, RIVAL.listed).map((r) => rival(r, time, year, conquests));
  if (
    list.length !== RIVAL.listed ||
    new Set(list.map((r) => r.id)).size !== list.length ||
    new Set(list.map((r) => r.name)).size !== list.length
  )
    fail();
  return list;
}

function entry(v: unknown, year: number): ChronicleEntry {
  const o = obj(v);
  return {
    year: int(own(o, 'year'), 1, year),
    kind: oneOf(own(o, 'kind'), CHRONICLE_KINDS),
    text: text(own(o, 'text'), TEXT, SAVE_LIMITS.textChars),
  };
}

function realm(v: unknown): Realm {
  const o = obj(v);
  const count = (x: unknown) => int(x, 0, SAVE_LIMITS.count);
  const time = num(own(o, 'time'), 0, SAVE_LIMITS.time);
  // The year must match the clock: tick() catches the year up one at a time.
  const year = int(own(o, 'year'), 1, SAVE_LIMITS.time);
  if (year !== 1 + Math.floor(time / YEAR_SECONDS)) fail();
  const goals = arr(own(o, 'goals'), GOALS.length).map((g) => oneOf(g, GOALS));
  if (new Set(goals).size !== goals.length) fail();
  const buildings = record(own(o, 'buildings'), BUILDINGS, count);
  const storehouse = int(own(o, 'storehouse'), 0, SAVE_LIMITS.storehouse);
  const wall = int(own(o, 'wall'), 0, WALL.max);
  const queue = arr(own(o, 'queue'), QUEUE_MAX).map(order);
  // One site is worked at a time (§6), and a level starts only once no lower level of it is queued.
  const started = queue.filter((q) => q.started);
  if (started.length > 1) fail();
  const s = queue.findIndex((q) => q.started);
  const kind = queue[s]?.building;
  if (
    kind &&
    CONSTRUCTION_INFO[kind].levelled &&
    queue.slice(0, s).some((q) => q.building === kind)
  )
    fail();
  // Built plus queued stays within each building's max (the Storehouse's top level).
  for (const c of CONSTRUCTIONS) {
    const max = CONSTRUCTION_INFO[c].max;
    const have = c === 'storehouse' ? storehouse : c === 'wall' ? wall : buildings[c];
    const ordered = queue.reduce((sum, q) => (q.building === c ? sum + q.count : sum), 0);
    if (have + ordered > max) fail();
  }
  const conquests = int(own(o, 'conquests'), 0, RIVAL_LIMITS.conquests);
  const petitions = arr(own(o, 'petitions'), PETITIONABLE.length).map(petition);
  if (new Set(petitions.map((p) => p.building)).size !== petitions.length) fail();
  const listed = rivals(own(o, 'rivals'), time, year, conquests);
  const loaded: Realm = {
    seed: int(own(o, 'seed'), 0, 0xffffffff),
    name: text(own(o, 'name'), NAME, SAVE_LIMITS.nameChars),
    time,
    year,
    stores: record(own(o, 'stores'), RESOURCES, (x) => num(x, 0, SAVE_LIMITS.amount)),
    idle: count(own(o, 'idle')),
    jobs: record(own(o, 'jobs'), JOBS, count),
    growth: num(own(o, 'growth'), 0, SAVE_LIMITS.backlog),
    hunger: num(own(o, 'hunger'), 0, SAVE_LIMITS.backlog),
    mood: num(own(o, 'mood'), MOOD.min, MOOD.max),
    // Play never banks a whole departure: each 8 s sends one person away (§7).
    unrest: num(own(o, 'unrest'), 0, MOOD.angryLeaveEvery),
    sortBand: oneOf(own(o, 'sortBand'), MOOD_BANDS),
    buildings,
    storehouse,
    wall,
    queue,
    // Grain plus bread plus apples a second ago: three stores' worth.
    foodBefore: num(own(o, 'foodBefore'), 0, 3 * SAVE_LIMITS.amount),
    petitions,
    cards: cards(own(o, 'cards')),
    timed: timed(own(o, 'timed')),
    // A refusal's cool-off ends at most 5 years from now (§8).
    refusedUntil: record(own(o, 'refusedUntil'), CONSTRUCTIONS, (x) =>
      num(x, 0, time + PETITION.coolOff),
    ),
    atCap: record(own(o, 'atCap'), RESOURCES, (x) => int(x, 0, YEAR_SECONDS)),
    // Whole seconds under 50, counted up to a year (§8).
    lowMood: int(own(o, 'lowMood'), 0, YEAR_SECONDS),
    factions: record(own(o, 'factions'), FACTIONS, faction),
    // Taverns supplied this second (§7): whole Taverns, checked against the keepers below.
    tavernSupply: record(own(o, 'tavernSupply'), ['flour', 'grain', 'ale'], count),
    goals,
    chronicle: arr(own(o, 'chronicle'), CHRONICLE_MAX).map((e) => entry(e, year)),
    army: record(own(o, 'army'), UNITS, count),
    // The shared training queue holds at most 10 recruits (§21).
    training: arr(own(o, 'training'), TRAIN.queueMax).map(recruit),
    // Seconds of unpaid upkeep banked toward a desertion: play never banks a whole one (§21),
    // so the bound is the largest number below DESERT_EVERY.
    unpaid: num(own(o, 'unpaid'), 0, DESERT_EVERY - Number.EPSILON),
    invasions: invasions(own(o, 'invasions')),
    scouted: scouted(own(o, 'scouted'), time, listed),
    rivals: listed,
    conquests,
    rivalBattles: int(own(o, 'rivalBattles'), 0, SAVE_LIMITS.count),
  };
  // Output comes only from filled places (§4): no more workers than a workplace holds.
  // Builder places shrink as people leave, so builders are re-sorted, not checked.
  for (const job of [
    'farmer',
    'miller',
    'baker',
    'woodcutter',
    'miner',
    'quarryman',
    'hopper',
    'brewer',
    'orchardist',
    'herder',
    'smith',
    'keeper',
    'fletcher',
    'armourer',
  ] as const)
    if (loaded.jobs[job] > places(loaded, job)) fail();
  // Each Tavern is supplied once at most, and serves ale only if supplied (§7). Keepers can leave mid-second, so a save may hold
  // more supply than keepers; taverns() keeps it to the keepers at read time.
  const { flour, grain, ale } = loaded.tavernSupply;
  if (flour + grain > loaded.buildings.tavern || ale > flour + grain) fail();
  return loaded;
}

/**
 * The realm in save string `save`, or null when there is none or it can't be
 * trusted: too long, not JSON, another version, or any field missing, of the
 * wrong type or out of range. The realm is rebuilt field by field from the
 * allow-list above, so unknown keys (including `__proto__`) are never copied.
 */
export function parse(save: string | null): Realm | null {
  return parseSave(save)?.realm ?? null;
}

/**
 * Like parse(), with the save's timestamp. A save without one (written before
 * offline progress) loads with savedAt null; one that is present must be a
 * whole, non-negative Date value or the whole save is rejected.
 */
export function parseSave(save: string | null): Save | null {
  if (typeof save !== 'string' || save.length > SAVE_LIMITS.chars) return null;
  try {
    const o = obj(JSON.parse(save));
    if (own(o, 'version') !== SAVE_VERSION) return null;
    const stamp = own(o, 'savedAt');
    const savedAt = stamp === undefined ? null : int(stamp, 0, MAX_DATE_MS);
    return { realm: realm(own(o, 'realm')), savedAt };
  } catch {
    // Not JSON, or a fail() from the checks above.
    return null;
  }
}
