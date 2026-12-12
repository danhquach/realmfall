import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  CATEGORY_NAMES,
  CONSTRUCTIONS,
  CONSTRUCTION_INFO,
  GROUPED,
  PETITIONABLE,
  createRealm,
  needText,
  nextLabel,
} from './realm.ts';

describe('building categories (§5)', () => {
  it('lists the four categories in the order Civil, Industrial, Agriculture, Military', () => {
    expect(CATEGORIES.map((c) => CATEGORY_NAMES[c])).toEqual([
      'Civil',
      'Industrial',
      'Agriculture',
      'Military',
    ]);
  });

  it('gives every building exactly one category from the four', () => {
    for (const c of CONSTRUCTIONS) {
      const { category } = CONSTRUCTION_INFO[c];
      expect(CATEGORIES.filter((k) => k === category)).toHaveLength(1);
    }
  });

  it('puts each building in the category the design names', () => {
    const of = (cat: string) => CONSTRUCTIONS.filter((c) => CONSTRUCTION_INFO[c].category === cat);
    expect(of('civil')).toEqual(['house', 'tavern', 'chapel', 'market', 'well', 'storehouse']);
    expect(of('industrial')).toEqual([
      'camp',
      'mill',
      'bakery',
      'mine',
      'blacksmith',
      'quarry',
      'brewery',
    ]);
    expect(of('agriculture')).toEqual(['wheatFarm', 'orchard', 'hopFarm', 'horsePasture']);
    expect(of('military')).toEqual(['barracks', 'fletcher', 'armory', 'stable', 'wall']);
  });

  it('groups every construction once, by category in order', () => {
    expect([...GROUPED].sort()).toEqual([...CONSTRUCTIONS].sort());
    const order = GROUPED.map((c) => CATEGORIES.indexOf(CONSTRUCTION_INFO[c].category));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps every petitionable building in some category group', () => {
    for (const c of PETITIONABLE) expect(GROUPED).toContain(c);
  });

  it('calls the Wheat farm the Wheat farm everywhere it is named', () => {
    expect(CONSTRUCTION_INFO.wheatFarm.name).toBe('Wheat farm');
    expect(needText({ building: 'wheatFarm', level: 1 })).toBe('Wheat farm');
    expect(nextLabel(createRealm(1), 'wheatFarm')).toBe('Wheat farm');
    expect(Object.keys(createRealm(1).buildings)).not.toContain('farm');
  });
});
