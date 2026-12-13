import { RESOURCES } from '../core/model.ts';
import type { Cost, Resource } from '../core/model.ts';

/**
 * A building row's cost line (docs/design.md §14): "Costs 360 wood, 40 ore (short 15), 120 work". A good
 * not yet in store is marked with the word "short" and how much is missing, never by colour alone. Pure.
 */
export function costLine(
  cost: Cost,
  stores: Readonly<Record<Resource, number>>,
  work: number,
): string {
  const parts = RESOURCES.filter((k) => cost[k] !== undefined).map((k) => {
    const need = cost[k]!;
    const missing = need - Math.floor(stores[k]);
    return missing > 0 ? `${need} ${k} (short ${missing})` : `${need} ${k}`;
  });
  parts.push(`${work} work`);
  return `Costs ${parts.join(', ')}`;
}
