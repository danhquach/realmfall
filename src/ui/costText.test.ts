import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../core/model.ts';
import type { Resource } from '../core/model.ts';
import { costLine } from './costText.ts';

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
