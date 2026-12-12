/** Invasions: bandits arrive on a fixed cadence, are announced by scouts and fought by the army and the Wall (docs/design.md §22). */
import { realmPower } from './army.ts';
import { CONSTRUCTION_INFO } from './buildings.ts';
import { amount, CHRONICLE_TEXT_MAX, chronicle, fell, mixText, typeName } from './chronicle.ts';
import { type Away, awaySlotDue } from './events.ts';
import { isFallen } from './fallen.ts';
import { type Building, type Realm, type Resource, UNITS } from './model.ts';
import { population, soldiers } from './people.ts';
import { createRng, type Rng } from './rng.ts';
import { defeatInvaders, invaderRivals, RIVAL, sendForce } from './rivals.ts';
import {
  apportion,
  armyPower,
  ceilWhole as ceil,
  NO_UNITS,
  spreadLoss,
  UNIT_INFO,
  unitTotal as total,
  type Units,
  winChance,
} from './units.ts';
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

/** The goods the invaders take, in order (§22 Battle). */
const LOOTED = [
  'grain',
  'flour',
  'bread',
  'apples',
  'wood',
  'ore',
  'stone',
  'hops',
  'ale',
  'horses',
  'gold',
] as const satisfies readonly Resource[];

/** The word for one of a good whose name is a plural, in the loot line ("1 hop", not "1 hops"; "1 apple", "1 horse"). */
const SINGULAR: Partial<Record<Resource, string>> = {
  hops: 'hop',
  apples: 'apple',
  horses: 'horse',
};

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

/** The two draws after the battle's: which hostile rival sends invasion `slot`, and the share of its army it sends (§23). */
export function rivalRolls(seed: number, slot: number): { pick: number; share: number } {
  const rng = invasionRng(seed, slot);
  rollForce(rng, 1, 0);
  rng();
  return { pick: rng(), share: rng() };
}

/** True while an invasion due now is skipped (§22 Grace period): before year 15, and until a Barracks stands before year 30. */
export function inGrace(realm: Realm): boolean {
  if (realm.year < INVASION.firstYear) return true;
  return realm.year < INVASION.noBarracksYear && realm.buildings.barracks < 1;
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
    ...NO_UNITS,
    spearman: spearman - cavalry,
    archer,
    swordsman: 1 - spearman - archer,
    cavalry,
  };
  return apportion(count, shares);
}

/** Your defending power against `units` (§22 Battle): the army with its armour, archers defending, × the Wall. */
export function defence(realm: Realm, units: Units): number {
  return realmPower(realm, units, true) * wallFactor(realm.wall);
}

/** The invaders' power against your army (§22 Battle); they wear no armour. */
export function offence(realm: Realm, units: Units): number {
  return armyPower(units, realm.army);
}

/**
 * The invaders of invasion `slot` as the realm stands now (§22): rolled, then for the first 5 fought
 * capped so their power is at most max(1.5 × your defending power, 3 spearmen's). The cap scales every
 * count down, rounded down (power is linear in the counts), leaving at least one spearman.
 */
export function invaders(realm: Realm, slot: number): Units {
  return foe(realm, slot).units;
}

/** Who invades at invasion `slot`, and with what (§22, §23). */
export interface Foe {
  units: Units;
  /** The hostile rival's name; null for bandits. */
  from: string | null;
}

/**
 * The foe of invasion `slot` as the realm stands now (§22, §23): a hostile rival chosen by the
 * invasion's stream, sending 40–80% of its army, or bandits when none is hostile; then, for the
 * first 5 fought live, capped as invaders() says.
 */
export function foe(realm: Realm, slot: number): Foe {
  const bandits = rollForce(invasionRng(realm.seed, slot), realm.year, population(realm));
  const rivals = invaderRivals(realm);
  const { pick, share } = rivalRolls(realm.seed, slot);
  const rival = rivals[Math.min(rivals.length - 1, Math.floor(pick * rivals.length))];
  const units = rival ? sendForce(rival, RIVAL.sendMin + RIVAL.sendSpread * share) : bandits;
  return { units: capped(realm, units), from: rival?.name ?? null };
}

/** `units` scaled down to the early cap while it applies (§22 Early cap). */
function capped(realm: Realm, units: Units): Units {
  if (realm.invasions.live >= INVASION.cappedFights) return units;
  const cap = Math.max(
    INVASION.capDefence * defence(realm, units),
    armyPower({ spearman: INVASION.capSpearmen }, realm.army),
  );
  const power = offence(realm, units);
  if (!(power > cap)) return units;
  const scaled = { ...NO_UNITS };
  for (const u of UNITS) scaled[u] = Math.floor((units[u] * cap) / power);
  return total(scaled) > 0 ? scaled : { ...NO_UNITS, spearman: 1 };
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

/** Seconds until the announced invasion arrives, at least 1; null with none announced (§14, §22). */
export function invasionSecondsLeft(realm: Realm): number | null {
  const s = realm.scouted;
  return s ? Math.max(1, Math.ceil(s.slot * INVASION.every - realm.time)) : null;
}

/** The warning line of the Army tile (§14, §22), with the seconds left; null with no invasion announced. */
export function invasionWarning(realm: Realm): string | null {
  const s = realm.scouted;
  const left = invasionSecondsLeft(realm);
  if (!s || left === null) return null;
  return `${s.from ? `${s.from}'s army arrives` : 'Bandits arrive'} in ${left} s: ${roughForce(s.units)}.`;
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
  const { units, from } = foe(realm, slot);
  const text =
    `Scouts report ${from ? `${from}'s army` : 'bandits'} on the road: ${roughForce(units)}. ` +
    `They arrive in ${left} s.`;
  return chronicle({ ...realm, scouted: { slot, units, from } }, 'army', text);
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

/** "a Wheat farm", "an Armory". */
function withArticle(name: string): string {
  return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}

/**
 * Fights invasion `slot` of `units` (§22 Battle): D and E, the win chance, the roll from the
 * invasion's own stream, then the losses and the Chronicle line. While `away` (§11) a lost
 * defence costs stores only, with no soldier lost and nothing burnt, and a won one costs nothing.
 */
export function fight(
  realm: Realm,
  slot: number,
  units: Units,
  away: boolean,
  from: string | null = null,
): Realm {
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
    const list = LOOTED.filter((k) => taken[k]).map((k) => {
      const n = amount(taken[k]!);
      return `${n} ${n === '1' ? (SINGULAR[k] ?? k) : k}`;
    });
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
  const name = from ? `${from}'s army` : 'Bandits';
  const line = (who: string) =>
    repelled
      ? `${who} ${from ? 'was' : 'were'} driven off${parts.length > 0 ? `; ${parts.join('; ')}` : ''}.`
      : `${who} broke through: ${parts.join('; ')}.`;
  const full = line(`${name} (${mix})`);
  // A won defence kills the invaders from the rival's army (§23).
  const done = repelled && from ? defeatInvaders(next, from, units) : next;
  return chronicle(
    done,
    'army',
    full.length <= CHRONICLE_TEXT_MAX ? full : line(`${name} (${amount(count)})`),
  );
}

/**
 * Invasion `slot` arrives (§22). The announced one is fought as announced; while `away` (§11) only the
 * first slot after each full hour is, rolled now, and never in the grace period. A live invasion
 * with no scout report is skipped: it was due in the grace period (§22). One whose report an absence
 * swallowed gets a late report when the absence ends (lateReport()), so it isn't skipped.
 */
export function arrive(realm: Realm, slot: number, away: Away | null): Realm {
  const announced = realm.scouted?.slot === slot ? realm.scouted : null;
  const next = realm.scouted ? { ...realm, scouted: null } : realm;
  if (isFallen(next)) return next;
  if (away) {
    if (!awaySlotDue(away, slot * INVASION.every, INVASION.every) || inGrace(next)) return next;
    const { units, from } = announced ?? foe(next, slot);
    return fight(next, slot, units, true, from);
  }
  return announced ? fight(next, slot, announced.units, false, announced.from) : next;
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
