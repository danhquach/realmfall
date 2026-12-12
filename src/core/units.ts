/** Unit types, counters, making recipes and army power (docs/design.md §21). Pure data and helpers over plain numbers. */
import { type Arms, type Cost, type Unit, UNITS } from './model.ts';

/** An army by unit type, every type counted. */
export type Units = Record<Unit, number>;

/** An army of no one. */
export const NO_UNITS: Units = {
  spearman: 0,
  archer: 0,
  crossbowman: 0,
  halberdier: 0,
  swordsman: 0,
  cavalry: 0,
};

/** Training (§21): every recruit takes this long, and the shared queue holds at most this many. */
export const TRAIN = { seconds: 5, queueMax: 10 } as const;

/** Power multipliers (§21 Counters, §21 Army power). */
export const POWER = {
  /** Against a type it beats. */
  beats: 1.5,
  /** Against a type that beats it. */
  beaten: 0.67,
  /** An armoured soldier. */
  armoured: 1.25,
  /** An Archer defending. */
  archerDefending: 1.25,
} as const;

/** Gold a soldier draws per second (§21 Upkeep). */
export const UPKEEP = { soldier: 0.1, cavalry: 0.2 } as const;

/** One unit type's row of the §21 table. */
interface UnitInfo {
  name: string;
  plural: string;
  /** What ordering one takes from the store. */
  needs: Cost;
  base: number;
  /** Gold per second while it stands. */
  upkeep: number;
  /** The types it beats (§21 Counters). */
  beats: readonly Unit[];
}

/** The unit table of docs/design.md §21. */
export const UNIT_INFO: Record<Unit, UnitInfo> = {
  spearman: {
    name: 'Spearman',
    plural: 'Spearmen',
    needs: { spears: 1 },
    base: 2,
    upkeep: UPKEEP.soldier,
    beats: ['cavalry'],
  },
  archer: {
    name: 'Archer',
    plural: 'Archers',
    needs: { bows: 1 },
    base: 2,
    upkeep: UPKEEP.soldier,
    beats: ['spearman', 'halberdier'],
  },
  crossbowman: {
    name: 'Crossbowman',
    plural: 'Crossbowmen',
    needs: { crossbows: 1 },
    base: 3,
    upkeep: UPKEEP.soldier,
    beats: ['swordsman', 'halberdier'],
  },
  halberdier: {
    name: 'Halberdier',
    plural: 'Halberdiers',
    needs: { halberds: 1 },
    base: 3,
    upkeep: UPKEEP.soldier,
    beats: ['swordsman', 'cavalry'],
  },
  swordsman: {
    name: 'Swordsman',
    plural: 'Swordsmen',
    needs: { swords: 1, shields: 1 },
    base: 3,
    upkeep: UPKEEP.soldier,
    beats: ['archer', 'spearman'],
  },
  cavalry: {
    name: 'Cavalry',
    plural: 'Cavalry',
    // TODO(#169 RF-437 Horse pasture): cavalry also needs a horse, a good from the Horse pasture.
    needs: { swords: 1 },
    base: 4,
    upkeep: UPKEEP.cavalry,
    beats: ['archer', 'crossbowman'],
  },
};

/** A count of each unit type; a type left out counts 0. */
export type Mix = Partial<Record<Unit, number>>;

/** True when `a` beats `b` (§21 Counters). */
export function beats(a: Unit, b: Unit): boolean {
  return UNIT_INFO[a].beats.includes(b);
}

/** What `unit` fights at against `enemy`: ×1.5, ×0.67 or ×1 (§21 Counters). */
export function counter(unit: Unit, enemy: Unit): number {
  return beats(unit, enemy) ? POWER.beats : beats(enemy, unit) ? POWER.beaten : 1;
}

/** `unit`'s average counter multiplier against an enemy army of mix `enemy`; ×1 for an empty mix (§21 Army power). */
export function mixFactor(unit: Unit, enemy: Mix): number {
  let total = 0;
  let sum = 0;
  for (const e of UNITS) {
    const n = Math.max(0, enemy[e] ?? 0);
    total += n;
    sum += n * counter(unit, e);
  }
  return total > 0 ? sum / total : 1;
}

/**
 * The power of an army of `units` against an enemy mix (§21 Army power): each soldier fights at its
 * base power (an Archer ×1.25 when `defending`) × its average counter multiplier, and an armoured
 * soldier at ×1.25 more; `armoured` is how many of each type wear armour. Battles (#157) use this.
 */
export function armyPower(
  units: Mix,
  enemy: Mix,
  options: { defending?: boolean; armoured?: Mix } = {},
): number {
  let sum = 0;
  for (const u of UNITS) {
    const n = Math.max(0, units[u] ?? 0);
    const worn = Math.min(n, Math.max(0, options.armoured?.[u] ?? 0));
    const stance = u === 'archer' && options.defending ? POWER.archerDefending : 1;
    sum += UNIT_INFO[u].base * stance * mixFactor(u, enemy) * (n + (POWER.armoured - 1) * worn);
  }
  return sum;
}

/** How many soldiers of each type wear armour when `armour` whole pieces are handed out in table order (§21). */
export function armourHeld(armour: number, army: Record<Unit, number>): Record<Unit, number> {
  let left = Math.max(0, Math.floor(armour));
  const out = { spearman: 0, archer: 0, crossbowman: 0, halberdier: 0, swordsman: 0, cavalry: 0 };
  for (const u of UNITS) {
    out[u] = Math.min(left, army[u]);
    left -= out[u];
  }
  return out;
}

/**
 * The type whose soldier leaves or deserts first (§21 Upkeep and desertion): the highest upkeep,
 * then the most numerous, then the first in the table; null with no soldiers.
 */
export function leavingUnit(army: Record<Unit, number>): Unit | null {
  let pick: Unit | null = null;
  for (const u of UNITS) {
    if (army[u] <= 0) continue;
    if (
      pick === null ||
      UNIT_INFO[u].upkeep > UNIT_INFO[pick].upkeep ||
      (UNIT_INFO[u].upkeep === UNIT_INFO[pick].upkeep && army[u] > army[pick])
    )
      pick = u;
  }
  return pick;
}

/** The goods each maker's job works on, in table order (§21 Making). */
export const MAKES = {
  fletcher: ['bows', 'crossbows'],
  armourer: ['spears', 'halberds', 'swords', 'shields', 'armour'],
} as const satisfies Record<string, readonly Arms[]>;

/** One making recipe: the wood and ore one good takes, and a worker's seconds for it (§21 Making). */
interface Recipe {
  wood: number;
  ore: number;
  seconds: number;
}

/** The making table of docs/design.md §21. */
export const RECIPES: Record<Arms, Recipe> = {
  bows: { wood: 2, ore: 0, seconds: 5 },
  crossbows: { wood: 2, ore: 1, seconds: 8 },
  spears: { wood: 1, ore: 1, seconds: 5 },
  halberds: { wood: 1, ore: 2, seconds: 6 },
  swords: { wood: 0, ore: 2, seconds: 6 },
  shields: { wood: 2, ore: 0, seconds: 4 },
  armour: { wood: 0, ore: 3, seconds: 8 },
};

/** The units of `units`, all types. */
export function unitTotal(units: Units): number {
  return UNITS.reduce((sum, u) => sum + units[u], 0);
}

/** The ceiling of `x`, without float noise such as 3.0000000000000004 giving 4. */
export function ceilWhole(x: number): number {
  return Math.ceil(x - 1e-9);
}

/** D² / (D² + E²), 0 when D is 0 (§22 Battle). */
export function winChance(d: number, e: number): number {
  if (!(d > 0)) return 0;
  const chance = 1 / (1 + (e / d) ** 2);
  // Both powers past what a float holds make it infinity over infinity.
  return Number.isNaN(chance) ? 0.5 : chance;
}

/** Splits `total` by `shares` (summing to 1): each type rounded down, the rest to the biggest remainders, a tie to the first in the table. */
export function apportion(total: number, shares: Units): Units {
  const out = { ...NO_UNITS };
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
 * Takes the soldiers `n` of them lost out of `army`, spread over the types in proportion to how many
 * stand: each loses its share rounded down, the rest to the biggest remainders, a tie to the first in the table.
 */
export function spreadLoss(army: Units, n: number): Units {
  const lost = apportion(
    n,
    Object.fromEntries(UNITS.map((u) => [u, army[u] / unitTotal(army)])) as Units,
  );
  return Object.fromEntries(UNITS.map((u) => [u, army[u] - Math.min(army[u], lost[u])])) as Units;
}
