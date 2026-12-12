import {
  CATEGORIES,
  CONSTRUCTION_INFO,
  GROUPED,
  type Category,
  type Construction,
} from '../core/realm.ts';

/** One tab of the Buildings tile: a category and the buildings it holds, in list order (§5, §14). */
export interface TabGroup {
  category: Category;
  buildings: Construction[];
}

/** One group per category, in `CATEGORIES` order; a category with no building keeps its (empty) tab. */
export function tabGroups(order: readonly Construction[] = GROUPED): TabGroup[] {
  return CATEGORIES.map((category) => ({
    category,
    buildings: order.filter((c) => CONSTRUCTION_INFO[c].category === category),
  }));
}

/** How many buildings of the group stand: a levelled one (Storehouse, Wall) is one building at any level. */
export function standing(group: TabGroup, have: (c: Construction) => number): number {
  let n = 0;
  for (const c of group.buildings)
    n += CONSTRUCTION_INFO[c].levelled ? Math.min(1, have(c)) : have(c);
  return n;
}

/** The tab a key moves to (arrows wrap, Home and End jump), or null when the key isn't a tab key. */
export function tabForKey(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
