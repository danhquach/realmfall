/** Stores, their caps and the Storehouse levels that set them (docs/design.md §3, §5). */
import { type Arms, type Cost, type Realm, type Resource, RESOURCES } from './model.ts';

/** Store `k` after adding `amount`, stopped at its cap but never lowering a store already over it. */
export function addStore(realm: Realm, k: Resource, amount: number): number {
  const have = realm.stores[k];
  return Math.max(have, Math.min(storeCaps(realm)[k], have + amount));
}

interface StorehouseLevel {
  caps: Record<Resource, number>;
  /** What it costs to reach this level from the one below. */
  cost: Cost;
}

/** Gold, hops, ale, apples, horses and each weapon good have the same cap as ore at every level (docs/design.md §5). */
function arms(
  cap: number,
): Pick<Record<Resource, number>, 'gold' | 'hops' | 'ale' | 'apples' | 'horses' | Arms> {
  return {
    gold: cap,
    hops: cap,
    ale: cap,
    apples: cap,
    horses: cap,
    spears: cap,
    bows: cap,
    crossbows: cap,
    halberds: cap,
    swords: cap,
    shields: cap,
    armour: cap,
  };
}

/** Storehouse levels 0–3 (docs/design.md §5). */
export const STOREHOUSE: readonly StorehouseLevel[] = [
  {
    caps: {
      grain: 300,
      flour: 150,
      bread: 150,
      wood: 200,
      ore: 100,
      stone: 150,
      tools: 30,
      ...arms(100),
    },
    cost: {},
  },
  {
    caps: {
      grain: 800,
      flour: 400,
      bread: 400,
      wood: 500,
      ore: 250,
      stone: 400,
      tools: 75,
      ...arms(250),
    },
    cost: { wood: 120 },
  },
  {
    caps: {
      grain: 2000,
      flour: 1000,
      bread: 1000,
      wood: 1500,
      ore: 600,
      stone: 1000,
      tools: 180,
      ...arms(600),
    },
    cost: { wood: 360, ore: 40 },
  },
  {
    caps: {
      grain: 5000,
      flour: 2500,
      bread: 2500,
      wood: 4000,
      ore: 1500,
      stone: 2500,
      tools: 450,
      ...arms(1500),
    },
    cost: { wood: 1080, ore: 120 },
  },
];

/** Highest Storehouse level: far past any reachable one, and caps stay finite up to ~640. */
export const STOREHOUSE_MAX = 500;

/** Each level past the table multiplies the previous one's caps and cost by this. */
export const STOREHOUSE_GROWTH = 3;

function scale<T extends Cost>(amounts: T, by: number): T {
  const out: Cost = {};
  for (const k of RESOURCES) if (amounts[k] !== undefined) out[k] = amounts[k] * by;
  return out as T;
}

/** Caps and upgrade cost of Storehouse `level`; past level 3 each step is ×3. */
export function storehouseLevel(level: number): StorehouseLevel {
  const top = STOREHOUSE.length - 1;
  if (level <= top) return STOREHOUSE[level]!;
  const base = STOREHOUSE[top]!;
  const by = STOREHOUSE_GROWTH ** (level - top);
  return { caps: scale(base.caps, by), cost: scale(base.cost, by) };
}

/** The most each store can hold (§3). */
export function storeCaps(realm: Realm): Record<Resource, number> {
  return storehouseLevel(realm.storehouse).caps;
}

/** True when every store holds at least its share of `cost`. */
export function canAfford(realm: Realm, cost: Cost): boolean {
  return RESOURCES.every((k) => realm.stores[k] >= (cost[k] ?? 0));
}

/** True when no part of `cost` is over its store's cap, so it can be paid once the stores fill (§3). */
export function withinCaps(realm: Realm, cost: Cost): boolean {
  const caps = storeCaps(realm);
  return RESOURCES.every((k) => (cost[k] ?? 0) <= caps[k]);
}

/** Takes `cost` from the stores, or returns the realm unchanged if it can't be paid. */
export function pay(realm: Realm, cost: Cost): Realm {
  if (!canAfford(realm, cost)) return realm;
  const stores = { ...realm.stores };
  for (const k of RESOURCES) stores[k] -= cost[k] ?? 0;
  return { ...realm, stores };
}
