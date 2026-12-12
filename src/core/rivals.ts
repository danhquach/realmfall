/** Rivals: neighbouring realms the player scouts, bargains with, plunders and conquers (docs/design.md §23). */
import { realmPower } from './army.ts';
import { amount, CHRONICLE_TEXT_MAX, chronicle, fell, mixText } from './chronicle.ts';
import { isFallen } from './fallen.ts';
import {
  type Facts,
  LOOT_GOODS,
  type LootGood,
  type Realm,
  type Rival,
  type RivalLevel,
  type Stance,
  type Style,
  STYLES,
  UNITS,
} from './model.ts';
import { PEOPLE, soldiers } from './people.ts';
import { createRng, int, pick, type Rng } from './rng.ts';
import { addStore, pay } from './stores.ts';
import {
  apportion,
  armyPower,
  ceilWhole,
  NO_UNITS,
  spreadLoss,
  type Units,
  unitTotal,
  winChance,
} from './units.ts';
import { wallFactor } from './wall.ts';

/** Rival numbers and costs (§23). */
export const RIVAL = {
  /** Rivals listed at all times. */
  listed: 3,
  /** What a scout costs, in grain: provisions. */
  scoutGrain: 40,
  /** What tribute costs, in gold. */
  tributeGold: 30,
  /** A plunder takes up to this much per surviving soldier. */
  lootPerSoldier: 10,
  /** Plundering the same rival within this many game seconds takes half (20 years). */
  repeatWithin: 160,
  /** Share of rivals that start hostile. */
  hostile: 0.5,
  /** People are this many per unit of its army. */
  peoplePerUnit: 3,
  /** Full stores per unit of its army. */
  fullPerUnit: { grain: 10, wood: 6, ore: 2, gold: 3 } satisfies Record<LootGood, number>,
  /** Stores refill by this share of full a year, up to full. */
  refill: 0.02,
  /** A plundered rival loses this share of its army. */
  plunderLoss: 0.25,
  /** A won plunder and a won conquest cost your soldiers this plus this × (1 − win chance). */
  plunderCost: { base: 0.05, spread: 0.15 },
  conquerCost: { base: 0.1, spread: 0.3 },
  /** A lost battle costs half your soldiers and gives the rival this share more army. */
  lostLoss: 0.5,
  lostGain: 0.1,
  /** Each conquest past the table's base scales a replacement by this, for at most this many steps. */
  step: 1.25,
  maxSteps: 60,
  /** A rival sends this share of its army to invade: 40% plus up to this much more (§23). */
  sendMin: 0.4,
  sendSpread: 0.4,
} as const;

/** One level's row of the §23 table. */
interface LevelInfo {
  name: string;
  start: number;
  ceiling: number;
  /** Share of the start units gained a year. */
  growth: number;
  /** Wall level range, both ends. */
  wall: readonly [number, number];
}

/** The levels of docs/design.md §23. */
export const RIVAL_INFO: Record<RivalLevel, LevelInfo> = {
  village: { name: 'Village', start: 6, ceiling: 12, growth: 0.02, wall: [0, 0] },
  town: { name: 'Town', start: 10, ceiling: 30, growth: 0.03, wall: [0, 1] },
  land: { name: 'Land', start: 30, ceiling: 100, growth: 0.04, wall: [1, 2] },
  country: { name: 'Country', start: 60, ceiling: 250, growth: 0.04, wall: [2, 3] },
};

const share = (a: Partial<Units>): Units => ({ ...NO_UNITS, ...a });

/** The mix each style leans to (§23). */
export const STYLE_MIX: Record<Style, Units> = {
  foot: share({ spearman: 0.6, swordsman: 0.3, halberdier: 0.1 }),
  archers: share({ archer: 0.6, crossbowman: 0.2, spearman: 0.2 }),
  mixed: share({ spearman: 0.3, archer: 0.3, swordsman: 0.2, crossbowman: 0.1, halberdier: 0.1 }),
  horse: share({ cavalry: 0.5, spearman: 0.2, archer: 0.15, swordsman: 0.15 }),
};

/** Which levels a replacement is rolled from, by conquests so far, and the conquest count it scales from (§23 Replacement). */
const BANDS: readonly { upTo: number; base: number; levels: readonly RivalLevel[] }[] = [
  { upTo: 1, base: 0, levels: ['village', 'town'] },
  { upTo: 3, base: 2, levels: ['town', 'land'] },
  { upTo: Infinity, base: 4, levels: ['land', 'country'] },
];

const NAME_STARTS = [
  'Kor',
  'Vel',
  'Dra',
  'Mir',
  'Tal',
  'Os',
  'Bren',
  'Zan',
  'Ith',
  'Quel',
  'Sar',
  'Eld',
  'Fyr',
  'Gal',
] as const;
const NAME_ENDS = [
  'wyn',
  'dara',
  'mere',
  'vik',
  'holt',
  'nor',
  'thal',
  'keld',
  'rin',
  'mar',
  'dun',
  'sel',
] as const;

/** A generated place name: a capital and lower-case letters only (the save checks it). */
export const RIVAL_NAME = /^[A-Z][a-z]{3,11}$/;

/** The rng of rival number `id`: its own stream, derived from the run's seed (§23). */
export function rivalRng(seed: number, id: number): Rng {
  return createRng((seed ^ 0x5249564c ^ Math.imul(id + 1, 0x9e3779b9)) >>> 0);
}

/** The roll of battle number `n` against a rival (§23): its own stream, so a run replays. */
export function rivalRoll(seed: number, n: number): number {
  return createRng((seed ^ 0x42415454 ^ Math.imul(n + 1, 0x9e3779b9)) >>> 0)();
}

/** The most units of an army `n` units big, as people (§23). */
export function rivalPeople(rival: Pick<Rival, 'army'>): number {
  return RIVAL.peoplePerUnit * unitTotal(rival.army);
}

/** Full stores of a rival with `units` units (§23). */
function fullStores(units: number): Record<LootGood, number> {
  const f = RIVAL.fullPerUnit;
  return { grain: f.grain * units, wood: f.wood * units, ore: f.ore * units, gold: f.gold * units };
}

/** A new rival (§23), rolled from its own stream: level from `levels`, stance, style, wall and name, with stores full. */
function rollRival(
  seed: number,
  id: number,
  levels: readonly RivalLevel[],
  scale: number,
  taken: readonly string[],
): Rival {
  const rng = rivalRng(seed, id);
  const level = pick(rng, levels);
  const info = RIVAL_INFO[level];
  const stance: Stance = rng() < RIVAL.hostile ? 'hostile' : 'peace';
  const style = pick(rng, STYLES);
  const wall = int(rng, info.wall[0], info.wall[1]);
  let name: string = pick(rng, NAME_STARTS) + pick(rng, NAME_ENDS);
  while (taken.includes(name)) name = pick(rng, NAME_STARTS) + pick(rng, NAME_ENDS);
  const start = Math.max(1, Math.round(info.start * scale));
  const ceiling = Math.max(start, Math.round(info.ceiling * scale));
  return {
    id,
    name,
    level,
    stance,
    style,
    start,
    ceiling,
    army: apportion(start, STYLE_MIX[style]),
    growth: 0,
    wall,
    stores: fullStores(start),
    plundered: null,
    facts: null,
  };
}

/** The three rivals of a new realm (§23): two Villages and a Town. */
export function startingRivals(seed: number): Rival[] {
  const rivals: Rival[] = [];
  for (const [id, level] of (['village', 'village', 'town'] as const).entries())
    rivals.push(
      rollRival(
        seed,
        id,
        [level],
        1,
        rivals.map((r) => r.name),
      ),
    );
  return rivals;
}

/** The rival that replaces a conquered one, once `conquests` are done (§23 Replacement): one step further out. */
function replacement(realm: Realm, conquests: number, taken: readonly string[]): Rival {
  const band = BANDS.find((b) => conquests <= b.upTo)!;
  const scale = RIVAL.step ** Math.min(RIVAL.maxSteps, Math.max(0, conquests - band.base));
  return rollRival(realm.seed, conquests + RIVAL.listed - 1, band.levels, scale, taken);
}

/** `army` with `add` more units, split so its mix moves toward the style's (§23 Growth). */
function addUnits(army: Units, style: Style, add: number): Units {
  const mix = STYLE_MIX[style];
  const goal = unitTotal(army) + add;
  const want = Object.fromEntries(
    UNITS.map((u) => [u, Math.max(0, mix[u] * goal - army[u])]),
  ) as Units;
  const wanted = unitTotal(want);
  const more = apportion(
    add,
    wanted > 0 ? (Object.fromEntries(UNITS.map((u) => [u, want[u] / wanted])) as Units) : mix,
  );
  return Object.fromEntries(UNITS.map((u) => [u, army[u] + more[u]])) as Units;
}

/** `rival` after one more year (§23): its army gains its level's share of its start units, never past its ceiling, and its stores refill. */
function growRival(rival: Rival): Rival {
  const have = unitTotal(rival.army);
  const banked = rival.growth + rival.start * RIVAL_INFO[rival.level].growth;
  const add = Math.min(Math.floor(banked), rival.ceiling - have);
  const army = add > 0 ? addUnits(rival.army, rival.style, add) : rival.army;
  // At the ceiling nothing is banked: it can't be saved up while away.
  const growth = have + add >= rival.ceiling ? 0 : banked - Math.floor(banked);
  const full = fullStores(unitTotal(army));
  const stores = { ...rival.stores };
  for (const k of LOOT_GOODS)
    stores[k] = Math.max(stores[k], Math.min(full[k], stores[k] + RIVAL.refill * full[k]));
  return { ...rival, army, growth, stores };
}

/** Every rival one year on (§23); also while away (§11). */
export function growRivals(realm: Realm): Realm {
  return { ...realm, rivals: realm.rivals.map(growRival) };
}

/** The rivals that can invade (§23 Hostile rivals invade): hostile ones with an army. */
export function invaderRivals(realm: Realm): Rival[] {
  return realm.rivals.filter((r) => r.stance === 'hostile' && unitTotal(r.army) > 0);
}

/** The force `rival` sends when it invades: `fraction` of each type rounded down, at least one unit (§23). */
export function sendForce(rival: Rival, fraction: number): Units {
  const sent = Object.fromEntries(
    UNITS.map((u) => [u, Math.floor(rival.army[u] * fraction)]),
  ) as Units;
  if (unitTotal(sent) > 0) return sent;
  const most = UNITS.reduce((a, b) => (rival.army[b] > rival.army[a] ? b : a));
  return { ...NO_UNITS, [most]: 1 };
}

/** A repelled invasion by rival `name` kills the invaders from its army (§23); nothing if it is gone. */
export function defeatInvaders(realm: Realm, name: string, units: Units): Realm {
  if (!realm.rivals.some((r) => r.name === name)) return realm;
  const rivals = realm.rivals.map((r) =>
    r.name !== name
      ? r
      : {
          ...r,
          army: Object.fromEntries(
            UNITS.map((u) => [u, Math.max(0, r.army[u] - units[u])]),
          ) as Units,
        },
  );
  return { ...realm, rivals };
}

/** The realm without an announced invasion from `name` (§23): conquered or paid off. */
function callOff(realm: Realm, name: string): Realm {
  return realm.scouted?.from === name ? { ...realm, scouted: null } : realm;
}

/** The win chance of your army now against an army `army` behind a wall of level `wall` (§23 Battle). */
export function battleChance(realm: Realm, army: Units, wall: number): number {
  const p = realmPower(realm, army, false);
  const e = armyPower(army, realm.army, { defending: true }) * wallFactor(wall);
  return winChance(p, e);
}

/**
 * The win chance the Rivals tile shows (§23): worked out from the scouted facts, not the rival's live
 * numbers, against your army now; null until it has been scouted.
 */
export function shownChance(realm: Realm, rival: Rival): number | null {
  const f = rival.facts;
  return f ? battleChance(realm, f.army, f.wall) : null;
}

/** The actions on a rival (§23). */
export const RIVAL_ACTIONS = ['scout', 'tribute', 'plunder', 'conquer'] as const;

export type RivalAction = (typeof RIVAL_ACTIONS)[number];

/**
 * Why `action` on rival `id` can't be done now, for the greyed button (§14, §23); null when it can:
 * the realm stands, the grain or gold is in store, the rival is hostile for tribute, and there is
 * a soldier for a fight.
 */
export function rivalBlock(realm: Realm, id: number, action: RivalAction): string | null {
  if (isFallen(realm)) return 'The realm has fallen';
  const rival = realm.rivals.find((r) => r.id === id);
  if (!rival) return 'No such rival';
  if (action === 'scout')
    return realm.stores.grain < RIVAL.scoutGrain
      ? `Needs grain: ${Math.floor(realm.stores.grain)} / ${RIVAL.scoutGrain}`
      : null;
  if (action === 'tribute') {
    if (rival.stance === 'peace') return 'At peace';
    return realm.stores.gold < RIVAL.tributeGold
      ? `Needs gold: ${Math.floor(realm.stores.gold)} / ${RIVAL.tributeGold}`
      : null;
  }
  return soldiers(realm) < 1 ? 'No soldiers' : null;
}

/** `realm` with `rival` in its place in the list. */
function withRival(realm: Realm, rival: Rival): Realm {
  return { ...realm, rivals: realm.rivals.map((r) => (r.id === rival.id ? rival : r)) };
}

/** A line, or its short form when the full one is over the Chronicle's text limit. */
function fit(full: string, short: string): string {
  return full.length <= CHRONICLE_TEXT_MAX ? full : short;
}

/** "hostile" or "at peace". */
function stanceName(stance: Stance): string {
  return stance === 'hostile' ? 'hostile' : 'at peace';
}

/** "grain 40" lists as "40 grain, 24 wood", the goods with something in them. */
function lootText(taken: Partial<Record<LootGood, number>>): string {
  const list = LOOT_GOODS.filter((k) => (taken[k] ?? 0) > 0).map(
    (k) => `${amount(taken[k]!)} ${k}`,
  );
  return list.length > 0 ? list.join(', ') : 'nothing';
}

/** What was kept of `taken` after the store caps: the gain, and "(rest lost)" when a cap cut it. */
function keptText(
  taken: Partial<Record<LootGood, number>>,
  before: Realm,
  stores: Realm['stores'],
): string {
  const kept: Partial<Record<LootGood, number>> = {};
  let clipped = false;
  for (const k of LOOT_GOODS) {
    kept[k] = stores[k] - before.stores[k];
    if (kept[k]! < (taken[k] ?? 0)) clipped = true;
  }
  return lootText(kept) + (clipped ? ' (rest lost)' : '');
}

/** "6 units", "1 unit". */
function unitsText(n: number): string {
  return `${amount(n)} ${n === 1 ? 'unit' : 'units'}`;
}

/**
 * Sends a scout (§23): 40 grain; always succeeds and learns every fact as of now, stamped with the
 * year. Nothing changes if rivalBlock() gives a reason.
 */
export function scoutRival(realm: Realm, id: number): Realm {
  if (rivalBlock(realm, id, 'scout') !== null) return realm;
  const rival = realm.rivals.find((r) => r.id === id)!;
  const facts: Facts = {
    year: realm.year,
    army: { ...rival.army },
    wall: rival.wall,
    people: rivalPeople(rival),
    stores: Object.fromEntries(
      LOOT_GOODS.map((k) => [k, Math.floor(rival.stores[k])]),
    ) as Facts['stores'],
  };
  const n = unitTotal(rival.army);
  const head = `Scouted ${rival.name} (${RIVAL_INFO[rival.level].name}, ${stanceName(rival.stance)}): ${unitsText(n)}`;
  const tail = `, wall ${rival.wall}, ${amount(facts.people)} people.`;
  const text = fit(`${head} (${mixText(rival.army)})${tail}`, `${head}${tail}`);
  return chronicle(
    withRival(pay(realm, { grain: RIVAL.scoutGrain }), { ...rival, facts }),
    'army',
    text,
  );
}

/** Pays tribute (§23): 30 gold, and a hostile rival is at peace; an invasion it announced is called off. */
export function payTribute(realm: Realm, id: number): Realm {
  if (rivalBlock(realm, id, 'tribute') !== null) return realm;
  const rival = realm.rivals.find((r) => r.id === id)!;
  const next = callOff(
    withRival(pay(realm, { gold: RIVAL.tributeGold }), { ...rival, stance: 'peace' }),
    rival.name,
  );
  return chronicle(
    next,
    'army',
    `Paid ${RIVAL.tributeGold} gold to ${rival.name}: it is at peace.`,
  );
}

/** Soldiers lost in a battle (§23 Battle). */
function lossFor(
  soldierCount: number,
  cost: { base: number; spread: number },
  chance: number,
): number {
  return ceilWhole(soldierCount * (cost.base + cost.spread * (1 - chance)));
}

/**
 * The loot a plunder takes (§23): up to `most` in all, from the rival's stores in proportion to
 * what each holds, each whole.
 */
function loot(stores: Record<LootGood, number>, most: number): Partial<Record<LootGood, number>> {
  const have = LOOT_GOODS.reduce((sum, k) => sum + Math.floor(stores[k]), 0);
  if (have <= 0) return {};
  const take = Math.min(most, have);
  return Object.fromEntries(
    LOOT_GOODS.map((k) => [k, Math.floor((Math.floor(stores[k]) * take) / have)]),
  );
}

/**
 * Fights rival `id` (§23 Battle): the win chance, the roll from battle number `rivalBattles`, then
 * the losses and the Chronicle line. A win of `kind` plunders or annexes it; a loss costs half the
 * soldiers and makes it stronger and hostile. Attacking a rival at peace turns it hostile.
 */
function attack(realm: Realm, id: number, kind: 'plunder' | 'conquer'): Realm {
  if (rivalBlock(realm, id, kind) !== null) return realm;
  const rival = realm.rivals.find((r) => r.id === id)!;
  const chance = battleChance(realm, rival.army, rival.wall);
  const win = rivalRoll(realm.seed, realm.rivalBattles) < chance;
  const pct = Math.round(chance * 100);
  const soldierCount = soldiers(realm);
  const base: Realm = { ...realm, rivalBattles: realm.rivalBattles + 1 };
  if (!win) {
    const lost = ceilWhole(soldierCount * RIVAL.lostLoss);
    const more = Math.max(1, ceilWhole(unitTotal(rival.army) * RIVAL.lostGain));
    const room = Math.max(0, rival.ceiling - unitTotal(rival.army));
    const stronger = Math.min(more, room);
    const next = withRival(
      { ...base, army: spreadLoss(realm.army, lost) },
      {
        ...rival,
        stance: 'hostile',
        army: stronger > 0 ? addUnits(rival.army, rival.style, stronger) : rival.army,
      },
    );
    return chronicle(
      next,
      'army',
      `Attacked ${rival.name} and lost (win chance ${pct}%): ${fell(lost)}. It is hostile.`,
    );
  }
  const lost = lossFor(
    soldierCount,
    kind === 'plunder' ? RIVAL.plunderCost : RIVAL.conquerCost,
    chance,
  );
  const mine = { ...base, army: spreadLoss(realm.army, lost) };
  if (kind === 'plunder') {
    const recent = rival.plundered !== null && realm.time - rival.plundered < RIVAL.repeatWithin;
    const most = RIVAL.lootPerSoldier * (soldierCount - lost);
    const taken = loot(rival.stores, recent ? Math.floor(most / 2) : most);
    const stores = { ...mine.stores };
    const left = { ...rival.stores };
    for (const k of LOOT_GOODS) {
      const n = taken[k] ?? 0;
      stores[k] = addStore(mine, k, n);
      left[k] -= n;
    }
    const theirs = Math.min(
      ceilWhole(unitTotal(rival.army) * RIVAL.plunderLoss),
      unitTotal(rival.army),
    );
    const next = withRival(
      { ...mine, stores },
      {
        ...rival,
        stance: 'hostile',
        army: theirs > 0 ? spreadLoss(rival.army, theirs) : rival.army,
        stores: left,
        plundered: realm.time,
      },
    );
    return chronicle(
      next,
      'army',
      `Plundered ${rival.name} (win chance ${pct}%): took ${keptText(taken, mine, stores)}; ${fell(lost)}, ${theirs === 0 ? 'none' : amount(theirs)} of theirs fell.`,
    );
  }
  const people = rivalPeople(rival);
  const stores = { ...mine.stores };
  const taken: Partial<Record<LootGood, number>> = {};
  for (const k of LOOT_GOODS) {
    taken[k] = Math.floor(rival.stores[k]);
    stores[k] = addStore(mine, k, taken[k]);
  }
  const conquests = realm.conquests + 1;
  const names = realm.rivals.map((r) => r.name);
  const fresh = replacement(realm, conquests, names);
  const next = callOff(
    {
      ...mine,
      stores,
      idle: mine.idle + people,
      conquests,
      rivals: realm.rivals.map((r) => (r.id === id ? fresh : r)),
    },
    rival.name,
  );
  return chronicle(
    next,
    'army',
    fit(
      `Conquered ${rival.name} (win chance ${pct}%): ${amount(people)} people joined, +${PEOPLE.landHousing} housing, took ${keptText(taken, mine, stores)}; ${fell(lost)}.`,
      `Conquered ${rival.name} (win chance ${pct}%): ${amount(people)} people joined, +${PEOPLE.landHousing} housing; ${fell(lost)}.`,
    ),
  );
}

/** Plunders rival `id` (§23): a battle; a win takes loot and leaves it standing, hostile. */
export function plunderRival(realm: Realm, id: number): Realm {
  return attack(realm, id, 'plunder');
}

/** Conquers rival `id` (§23): a battle; a win annexes it, and a replacement takes its place. */
export function conquerRival(realm: Realm, id: number): Realm {
  return attack(realm, id, 'conquer');
}

/** One button of a Rivals card: its label, and why it can't be pressed (null when it can). */
export interface ActionView {
  label: string;
  block: string | null;
}

/** One card of the Rivals tile (§14, §23): lines of text, each fact with the year it was learned or "?". */
export interface RivalView {
  id: number;
  /** "Korwyn · Village". */
  title: string;
  /** "hostile" or "at peace". */
  stance: string;
  army: string;
  defences: string;
  stores: string;
  chance: string;
  actions: Record<RivalAction, ActionView>;
}

/** The Rivals tile's cards, in list order. */
export function rivalViews(realm: Realm): RivalView[] {
  return realm.rivals.map((r) => {
    const f = r.facts;
    const when = f ? ` (year ${f.year})` : '';
    const chance = shownChance(realm, r);
    const label: Record<RivalAction, string> = {
      scout: `Scout · ${RIVAL.scoutGrain} grain`,
      tribute: `Tribute · ${RIVAL.tributeGold} gold`,
      plunder: 'Plunder',
      conquer: 'Conquer',
    };
    const actions = Object.fromEntries(
      RIVAL_ACTIONS.map((a) => [a, { label: label[a], block: rivalBlock(realm, r.id, a) }]),
    ) as Record<RivalAction, ActionView>;
    return {
      id: r.id,
      title: `${r.name} · ${RIVAL_INFO[r.level].name}`,
      stance: stanceName(r.stance),
      army: f ? `Army ${amount(unitTotal(f.army))}: ${mixText(f.army)}${when}` : 'Army ?',
      defences: f ? `Wall ${f.wall} · People ${amount(f.people)}${when}` : 'Wall ? · People ?',
      stores: f
        ? `Stores ${LOOT_GOODS.map((k) => `${amount(f.stores[k])} ${k}`).join(', ')}${when}`
        : 'Stores ?',
      chance: chance === null ? 'Win chance ?' : `Win chance ${Math.round(chance * 100)}%`,
      actions,
    };
  });
}
