import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../core/model.ts';
import type { Resource } from '../core/model.ts';
import {
  CONSTRUCTION_INFO,
  atMax,
  createRealm,
  orderCost,
  orderWork,
  unmetNeeds,
} from '../core/realm.ts';
import type { Construction } from '../core/realm.ts';
import { costLine, rowCost } from './costText.ts';

const stores = (over: Partial<Record<Resource, number>> = {}): Record<Resource, number> => {
  const s = {} as Record<Resource, number>;
  for (const k of RESOURCES) s[k] = 0;
  return { ...s, ...over };
};

describe('costLine', () => {
  it('names every cost item and the work, none cut', () => {
    const s = stores({ wood: 5000, ore: 900, stone: 900 });
    expect(costLine({ wood: 3240, ore: 360, stone: 240 }, s, 300)).toBe(
      'Costs 3240 wood, 360 ore, 240 stone, 300 work',
    );
  });
  it('marks a good not in store with the word short and how much', () => {
    const s = stores({ wood: 5000, ore: 100.9, stone: 0 });
    expect(costLine({ wood: 3240, ore: 360, stone: 240 }, s, 300)).toBe(
      'Costs 3240 wood, 360 ore (short 260), 240 stone (short 240), 300 work',
    );
  });
  it('does not mark a good exactly in store', () => {
    expect(costLine({ wood: 10 }, stores({ wood: 10 }), 5)).toBe('Costs 10 wood, 5 work');
  });
  it('names the work alone for a free cost', () => {
    expect(costLine({}, stores(), 7)).toBe('Costs 7 work');
  });
});

describe('rowCost', () => {
  const all = Object.keys(CONSTRUCTION_INFO) as Construction[];
  const realm = createRealm(1);

  it('is the cost line of the order for a building that can be ordered', () => {
    const open = all.find((c) => !atMax(realm, c) && unmetNeeds(realm, c).length === 0)!;
    expect(rowCost(realm, open, 1)).toBe(
      costLine(orderCost(realm, open, 1), realm.stores, orderWork(realm, open, 1)),
    );
  });
  it('is hidden (null) while the building is locked: its button says what it needs', () => {
    const locked = all.find((c) => !atMax(realm, c) && unmetNeeds(realm, c).length > 0)!;
    expect(rowCost(realm, locked, 1)).toBeNull();
  });
  it('is hidden (null) at the top level of a levelled building', () => {
    const top = {
      ...realm,
      storehouse: CONSTRUCTION_INFO.storehouse.max,
      wall: CONSTRUCTION_INFO.wall.max,
    };
    expect(atMax(top, 'storehouse')).toBe(true);
    expect(rowCost(top, 'storehouse', 1)).toBeNull();
    expect(rowCost(top, 'wall', 1)).toBeNull();
  });
});
