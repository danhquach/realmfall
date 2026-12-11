/** Invasions: bandits arrive on a fixed cadence, are announced by scouts and fought by the army and the Wall (docs/design.md §22). */
import { realmPower } from './army.ts';
import { CONSTRUCTION_INFO } from './buildings.ts';
import { amount, CHRONICLE_TEXT_MAX, chronicle } from './chronicle.ts';
import { type Away, awaySlotDue } from './events.ts';
import { isFallen } from './fallen.ts';
import { type Building, type Realm, type Resource, type Unit, UNITS } from './model.ts';
import { population, soldiers } from './people.ts';
import { createRng, type Rng } from './rng.ts';
import { armyPower, UNIT_INFO } from './units.ts';
import { wallFactor } from './wall.ts';

/** Invasion timing, strength and losses (§22). */
export const INVASION = {
  /** Game seconds between invasions: invasion n arrives at n × 60 s. */
  every: 60,
  /** Seconds before it arrives that the scouts report it. */
  warn: 30,
  /** No invasion before this year; from it, only once a Barracks stands. */
  firstYear: 15,
  /** From this year they come with or without a Barracks. */
  noBarracksYear: 30,
  /** From this year the bandits may bring cavalry. */
  cavalryYear: 60,
  /** Invaders: 2 + ⌊population / 8⌋, rolled ±25%. */
  baseCount: 2,
  perPeople: 8,
  spread: 0.25,
  /** The first this many invasions fought are capped (§22 Early cap). */
  cappedFights: 5,
  /** The cap: this × your defending power, or the power of this many spearmen. */
  capDefence: 1.5,
  capSpearmen: 3,
  /** Soldiers lost when repelled (× 1 − win chance) and when lost. */
  repelledLoss: 0.3,
  lostLoss: 0.5,
  /** Loot: this share of each good, at most this much per invader in all. */
  lootShare: 0.25,
  lootPerInvader: 10,
  /** A building burns when the invaders' power is over this × your defending power. */
  burnOver: 2,
} as const;

/** An army by unit type, every type counted. */
type Units = Record<Unit, number>;

const NONE: Units = {
  spearman: 0,
  archer: 0,
  crossbowman: 0,
  halberdier: 0,
  swordsman: 0,
  cavalry: 0,
};

/** The goods the invaders take, in order (§22 Battle). */
const LOOTED = ['grain', 'flour', 'wood', 'ore', 'gold'] as const satisfies readonly Resource[];

/** The buildings that can burn, in the order a tie is broken (§22 Battle). */
const BURNABLE = [
  'camp',
  'mine',
  'tavern',
  'blacksmith',
  'fletcher',
  'armory',
  'barracks',
] as const satisfies readonly Building[];

/**
 * The rng for invasion number `n`, its own stream derived from the run's seed like the events' (§22), so
 * offline catch-up replays the same invasions. Its first four draws roll the invaders (rollForce); the
 * fifth rolls the battle.
 */
export function invasionRng(seed: number, n: number): Rng {
  return createRng((seed ^ 0x494e5641 ^ Math.imul(n, 0x9e3779b9)) >>> 0);
}

/** The roll that decides invasion `slot`'s battle: the fifth draw of its stream, after the four that roll the invaders. */
export function battleRoll(seed: number, slot: number): number {
  const rng = invasionRng(seed, slot);
  rollForce(rng, 1, 0);
  return rng();
}

/** True while an invasion due now is skipped (§22 Grace period): before year 15, and until a Barracks stands before year 30. */
export function inGrace(realm: Realm): boolean {
  if (realm.year < INVASION.firstYear) return true;
  return realm.year < INVASION.noBarracksYear && realm.buildings.barracks < 1;
}

/** Splits `total` by `shares` (summing to 1): each type rounded down, the rest to the biggest remainders, a tie to the first in the table. */
function apportion(total: number, shares: Units): Units {
  const out = { ...NONE };
  const rest = UNITS.map((u) => {
    const exact = total * shares[u];
    out[u] = Math.floor(exact);
    return { u, left: exact - out[u] };
  });
  // The remainders add to less than one per type, so one pass hands out what is missing.
  let missing = Math.round(total - UNITS.reduce((sum, u) => sum + out[u], 0));
  for (const { u } of [...rest].sort((a, b) => b.left - a.left)) {
    if (missing <= 0) break;
    out[u] += 1;
    missing -= 1;
  }
  return out;
}

/**
 * Rolls the bandits (§22 Invaders) from four draws of `rng`: their count (2 + ⌊people / 8⌋, ±25%) and
 * their mix, mostly spearmen, some archers and swordsmen, and from year 60 a few cavalry.
 */
export function rollForce(rng: Rng, year: number, people: number): Units {
  const jitter = rng();
  const spears = rng();
  const split = rng();
  const horse = rng();
  const base = INVASION.baseCount + Math.floor(people / INVASION.perPeople);
  const count = Math.max(
    1,
    Math.round(base * (1 - INVASION.spread + 2 * INVASION.spread * jitter)),
  );
  const cavalry = year >= INVASION.cavalryYear ? 0.1 * horse : 0;
  const spearman = 0.5 + 0.2 * spears;
  const archer = (1 - spearman) * (0.3 + 0.4 * split);
  const shares = {
    ...NONE,
    spearman: spearman - cavalry,
    archer,
    swordsman: 1 - spearman - archer,
    cavalry,
  };
  return apportion(count, shares);
}

/** The units of `units`, all types. */
function total(units: Units): number {
  return UNITS.reduce((sum, u) => sum + units[u], 0);
}

/** Your defending power against `units` (§22 Battle): the army with its armour, archers defending, × the Wall. */
export function defence(realm: Realm, units: Units): number {
  return realmPower(realm, units, true) * wallFactor(realm.wall);
}

/** The invaders' power against your army (§22 Battle); they wear no armour. */
export function offence(realm: Realm, units: Units): number {
  return armyPower(units, realm.army);
}

/** D² / (D² + E²), 0 when D is 0 (§22 Battle). */
export function winChance(d: number, e: number): number {
  if (!(d > 0)) return 0;
  const chance = 1 / (1 + (e / d) ** 2);
  // Both powers past what a float holds make it infinity over infinity.
  return Number.isNaN(chance) ? 0.5 : chance;
}

/**
 * The invaders of invasion `slot` as the realm stands now (§22): rolled, then for the first 5 fought
 * capped so their power is at most max(1.5 × your defending power, 3 spearmen's). The cap scales every
 * count down, rounded down (power is linear in the counts), leaving at least one spearman.
 */
export function invaders(realm: Realm, slot: number): Units {
  const units = rollForce(invasionRng(realm.seed, slot), realm.year, population(realm));
  if (realm.invasions.live >= INVASION.cappedFights) return units;
  const cap = Math.max(
    INVASION.capDefence * defence(realm, units),
    armyPower({ spearman: INVASION.capSpearmen }, realm.army),
  );
  const power = offence(realm, units);
  if (!(power > cap)) return units;
  const scaled = { ...NONE };
  for (const u of UNITS) scaled[u] = Math.floor((units[u] * cap) / power);
  return total(scaled) > 0 ? scaled : { ...NONE, spearman: 1 };
}

/** "Spearmen" as "spearmen"; one of them as "spearman". */
function typeName(u: Unit, n: number): string {
  const { name, plural } = UNIT_INFO[u];
  return (n === 1 ? name : plural).toLowerCase();
}

/** "9 spearmen, 3 archers", the types present in table order. */
function mixText(units: Units): string {
  return UNITS.filter((u) => units[u] > 0)
    .map((u) => `${amount(units[u])} ${typeName(u, units[u])}`)
    .join(', ');
}

/** "A", "A and B", "A, B and C". */
function listed(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** The scouts' rough account (§22): "about 10, mostly spearmen, some archers and swordsmen". */
export function roughForce(units: Units): string {
  const present = UNITS.filter((u) => units[u] > 0);
  const most = present.reduce((a, b) => (units[b] > units[a] ? b : a));
  const others = present.filter((u) => u !== most).map((u) => UNIT_INFO[u].plural.toLowerCase());
  const mix =
    others.length > 0
      ? `mostly ${typeName(most, 2)}, some ${listed(others)}`
      : `all ${typeName(most, 2)}`;
  const about = Math.max(5, Math.round(total(units) / 5) * 5);
  return `about ${about}, ${mix}`;
}

/** The warning line of the Army tile (§14, §22), with the seconds left; null with no invasion announced. */
export function invasionWarning(realm: Realm): string | null {
  const s = realm.scouted;
  if (!s) return null;
  const left = Math.max(1, Math.ceil(s.slot * INVASION.every - realm.time));
  return `Bandits arrive in ${left} s: ${roughForce(s.units)}.`;
}

/** The Army tile's Wall line (§14, §22): "Wall level 2 (+40% defence)". */
export function wallLine(realm: Realm): string {
  return `Wall level ${realm.wall} (+${Math.round((wallFactor(realm.wall) - 1) * 100)}% defence)`;
}

/**
 * The scout report of invasion `slot` (§22), `left` seconds before it arrives: none in the grace period;
 * otherwise the invaders are fixed now and the Chronicle says so.
 */
export function scoutReport(realm: Realm, slot: number, left: number = INVASION.warn): Realm {
  if (isFallen(realm) || inGrace(realm)) return realm;
  const units = invaders(realm, slot);
  const text =
    `Scouts report bandits on the road: ${roughForce(units)}. ` + `They arrive in ${left} s.`;
  return chronicle({ ...realm, scouted: { slot, units } }, 'army', text);
}

/**
 * Takes the soldiers `n` of them lost out of `army`, spread over the types in proportion to how many
 * stand: each loses its share rounded down, the rest to the biggest remainders, a tie to the first in the table.
 */
function spreadLoss(army: Units, n: number): Units {
  const lost = apportion(
    n,
    Object.fromEntries(UNITS.map((u) => [u, army[u] / total(army)])) as Units,
  );
  return Object.fromEntries(UNITS.map((u) => [u, army[u] - Math.min(army[u], lost[u])])) as Units;
}

/** The ceiling of `x`, without float noise such as 3.0000000000000004 giving 4. */
function ceil(x: number): number {
  return Math.ceil(x - 1e-9);
}

/** The goods the invaders take from `realm` (§22 Battle): 25% of each, in proportion down to 10 per invader in all. */
function loot(realm: Realm, count: number): Partial<Record<Resource, number>> {
  const share = Object.fromEntries(
    LOOTED.map((k) => [k, Math.floor(realm.stores[k] * INVASION.lootShare)]),
  ) as Record<(typeof LOOTED)[number], number>;
  const all = LOOTED.reduce((sum, k) => sum + share[k], 0);
  const most = INVASION.lootPerInvader * count;
  const scale = all > most ? most / all : 1;
  return Object.fromEntries(
    LOOTED.map((k) => [k, Math.floor(share[k] * scale)]).filter(([, n]) => (n as number) > 0),
  );
}

/** The building the invaders burn (§22 Battle): the most numerous burnable one, a tie to the first in the table; null with none. */
function burning(realm: Realm): Building | null {
  let pick: Building | null = null;
  for (const b of BURNABLE)
    if (realm.buildings[b] > 0 && (pick === null || realm.buildings[b] > realm.buildings[pick]))
      pick = b;
  return pick;
}

/** "a Farm", "an Armory". */
function withArticle(name: string): string {
  return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}

/** "2 soldiers fell", "1 soldier fell" or "no soldiers fell". */
function fell(n: number): string {
  return n === 0 ? 'no soldiers fell' : `${amount(n)} ${n === 1 ? 'soldier' : 'soldiers'} fell`;
}

/**
 * Fights invasion `slot` of `units` (§22 Battle): D and E, the win chance, the roll from the
 * invasion's own stream, then the losses and the Chronicle line. While `away` (§11) a lost
 * defence costs stores only, with no soldier lost and nothing burnt, and a won one costs nothing.
 */
export function fight(realm: Realm, slot: number, units: Units, away: boolean): Realm {
  const d = defence(realm, units);
  const e = offence(realm, units);
  const chance = winChance(d, e);
  const repelled = battleRoll(realm.seed, slot) < chance;
  const count = total(units);
  const fallen = repelled
    ? ceil(soldiers(realm) * INVASION.repelledLoss * (1 - chance))
    : ceil(soldiers(realm) * INVASION.lostLoss);
  const losses = away ? 0 : fallen;
  const mix = `${amount(count)}: ${mixText(units)}`;
  const parts: string[] = [];
  let next: Realm = {
    ...realm,
    invasions: {
      repelled: realm.invasions.repelled + (repelled ? 1 : 0),
      lost: realm.invasions.lost + (repelled ? 0 : 1),
      live: realm.invasions.live + (away ? 0 : 1),
    },
  };
  if (!repelled) {
    const taken = loot(realm, count);
    const stores = { ...realm.stores };
    for (const k of LOOTED) stores[k] -= taken[k] ?? 0;
    next = { ...next, stores };
    const list = LOOTED.filter((k) => taken[k]).map((k) => `${amount(taken[k]!)} ${k}`);
    parts.push(`they took ${list.length > 0 ? list.join(', ') : 'nothing'}`);
  }
  if (!away) {
    parts.push(fell(losses));
    if (losses > 0) next = { ...next, army: spreadLoss(realm.army, losses) };
    const burnt = !repelled && e > INVASION.burnOver * d ? burning(realm) : null;
    if (burnt) {
      next = { ...next, buildings: { ...next.buildings, [burnt]: next.buildings[burnt] - 1 } };
      parts.push(`they burned ${withArticle(CONSTRUCTION_INFO[burnt].name)}`);
    }
  }
  const line = (who: string) =>
    repelled
      ? `${who} were driven off${parts.length > 0 ? `; ${parts.join('; ')}` : ''}.`
      : `${who} broke through: ${parts.join('; ')}.`;
  const full = line(`Bandits (${mix})`);
  return chronicle(
    next,
    'army',
    full.length <= CHRONICLE_TEXT_MAX ? full : line(`Bandits (${amount(count)})`),
  );
}

/**
 * Invasion `slot` arrives (§22). The announced one is fought as announced; while `away` (§11) only the
 * first slot after each full hour is, rolled now, and never in the grace period. A live invasion
 * with no scout report is skipped: it was due in the grace period (§22). One whose report an absence
 * swallowed gets a late report when the absence ends (lateReport()), so it isn't skipped.
 */
export function arrive(realm: Realm, slot: number, away: Away | null): Realm {
  const units = realm.scouted?.slot === slot ? realm.scouted.units : null;
  const next = realm.scouted ? { ...realm, scouted: null } : realm;
  if (isFallen(next)) return next;
  if (away) {
    if (!awaySlotDue(away, slot * INVASION.every, INVASION.every) || inGrace(next)) return next;
    return fight(next, slot, units ?? invaders(next, slot), true);
  }
  return units ? fight(next, slot, units, false) : next;
}

/** The scout reports and arrivals in (from, to], in time order; while away only the hourly arrivals (§11). */
export function invasionSlots(
  from: number,
  to: number,
  away: Away | null,
): { at: number; run: (realm: Realm) => Realm }[] {
  const list: { at: number; run: (realm: Realm) => Realm }[] = [];
  const { every, warn } = INVASION;
  if (!away)
    for (let n = Math.floor((from + warn) / every) + 1; n <= Math.floor((to + warn) / every); n++)
      list.push({ at: n * every - warn, run: (r) => scoutReport(r, n) });
  for (let n = Math.floor(from / every) + 1; n <= Math.floor(to / every); n++)
    list.push({ at: n * every, run: (r) => arrive(r, n, away) });
  return list.sort((a, b) => a.at - b.at);
}

/**
 * The scout report an absence swallowed (§22): called when time away ends. If the next invasion is
 * due within 30 s and was not announced (no report is written while away), the scouts report it
 * now with the seconds left, so it isn't skipped. Nothing in the grace period or when announced.
 */
export function lateReport(realm: Realm): Realm {
  const slot = Math.floor(realm.time / INVASION.every) + 1;
  const left = Math.ceil(slot * INVASION.every - realm.time);
  if (realm.scouted?.slot === slot || left > INVASION.warn) return realm;
  return scoutReport(realm, slot, left);
}
