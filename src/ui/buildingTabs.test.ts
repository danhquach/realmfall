import { describe, expect, it } from 'vitest';
import { CATEGORIES, CONSTRUCTIONS, CONSTRUCTION_INFO, GROUPED } from '../core/realm.ts';
import { standing, tabForKey, tabGroups } from './buildingTabs.ts';

describe('the Buildings tabs (§14)', () => {
  const groups = tabGroups();

  it('has one tab per category, in CATEGORIES order', () => {
    expect(groups.map((g) => g.category)).toEqual([...CATEGORIES]);
  });

  it('shows each building in exactly one tab, its own category, once', () => {
    for (const g of groups) {
      for (const c of g.buildings) expect(CONSTRUCTION_INFO[c].category).toBe(g.category);
    }
    expect(groups.flatMap((g) => g.buildings).sort()).toEqual([...CONSTRUCTIONS].sort());
  });

  it('keeps the building list order inside a tab', () => {
    expect(groups.flatMap((g) => g.buildings)).toEqual([...GROUPED]);
  });

  it('puts a newly listed building in its category tab with no other change', () => {
    const extra = [...GROUPED].reverse();
    for (const g of tabGroups(extra)) {
      expect(g.buildings).toEqual(
        extra.filter((c) => CONSTRUCTION_INFO[c].category === g.category),
      );
    }
  });

  it('counts the buildings that stand, a levelled one as one building', () => {
    const levelled = CONSTRUCTIONS.find((c) => CONSTRUCTION_INFO[c].levelled)!;
    const plain = CONSTRUCTIONS.find((c) => !CONSTRUCTION_INFO[c].levelled)!;
    const g = (c: typeof plain) => ({ category: CONSTRUCTION_INFO[c].category, buildings: [c] });
    expect(standing(g(plain), () => 3)).toBe(3);
    expect(standing(g(plain), () => 0)).toBe(0);
    expect(standing(g(levelled), () => 4)).toBe(1);
    expect(standing(g(levelled), () => 0)).toBe(0);
  });

  describe('keyboard (WAI-ARIA tabs)', () => {
    it('moves with the arrows, wrapping at both ends', () => {
      expect(tabForKey('ArrowRight', 0, 4)).toBe(1);
      expect(tabForKey('ArrowRight', 3, 4)).toBe(0);
      expect(tabForKey('ArrowLeft', 1, 4)).toBe(0);
      expect(tabForKey('ArrowLeft', 0, 4)).toBe(3);
    });
    it('jumps with Home and End', () => {
      expect(tabForKey('Home', 2, 4)).toBe(0);
      expect(tabForKey('End', 1, 4)).toBe(3);
    });
    it('ignores other keys and an empty list', () => {
      expect(tabForKey('a', 1, 4)).toBeNull();
      expect(tabForKey('Tab', 1, 4)).toBeNull();
      expect(tabForKey('ArrowRight', 0, 0)).toBeNull();
    });
  });
});
