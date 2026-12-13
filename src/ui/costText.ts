import { RESOURCES } from '../core/model.ts';
import type { Cost, Resource } from '../core/model.ts';
import { atMax, buildTime, orderCost, orderWork, unmetNeeds } from '../core/realm.ts';
import type { Construction, Realm } from '../core/realm.ts';

/**
 * A building row's cost line (docs/design.md §14): "Costs 360 wood, 40 ore (short 15), 120 work". A good
 * not yet in store is marked with the word "short" and how much is missing, never by colour alone. `time`, when
 * given, turns the work into seconds: "120 work, about 2 s with 78 builders". Pure.
 */
export function costLine(
  cost: Cost,
  stores: Readonly<Record<Resource, number>>,
  work: number,
  time?: string,
): string {
  const parts = RESOURCES.filter((k) => cost[k] !== undefined).map((k) => {
    const need = cost[k]!;
    const missing = need - Math.floor(stores[k]);
    return missing > 0 ? `${need} ${k} (short ${missing})` : `${need} ${k}`;
  });
  parts.push(time ? `${work} work, ${time}` : `${work} work`);
  return `Costs ${parts.join(', ')}`;
}

/** What the work takes with the crew that would do it (§6): "about 2 s with 78 builders", "about 3 min with 4 builders". */
export function workTime(realm: Realm, work: number): string {
  const { builders, seconds } = buildTime(realm, work);
  if (seconds === null) return 'no builders to do it';
  const s = Math.max(1, Math.ceil(seconds));
  const span = s < 60 ? `${s} s` : `${Math.ceil(s / 60)} min`;
  return `about ${span} with ${builders} ${builders === 1 ? 'builder' : 'builders'}`;
}

/**
 * The cost line of building `c`'s row for an order of `count`, or null when the row shows none: a
 * building at its max has nothing left to pay for, and a locked one says what it needs instead (§14).
 */
export function rowCost(realm: Realm, c: Construction, count: number): string | null {
  if (atMax(realm, c) || unmetNeeds(realm, c).length > 0) return null;
  const work = orderWork(realm, c, count);
  return costLine(orderCost(realm, c, count), realm.stores, work, workTime(realm, work));
}
