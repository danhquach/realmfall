import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../core/model.ts';
import type { Resource } from '../core/model.ts';
import {
  CONSTRUCTION_INFO,
  atMax,
  buildRate,
  buildTime,
  createRealm,
  orderCost,
  orderWork,
  unmetNeeds,
} from '../core/realm.ts';
import { places, sortJobs } from '../core/people.ts';
import type { Construction } from '../core/realm.ts';
import { costLine, rowCost, workTime } from './costText.ts';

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
    const work = orderWork(realm, open, 1);
    expect(rowCost(realm, open, 1)).toBe(
      costLine(orderCost(realm, open, 1), realm.stores, work, workTime(realm, work)),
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

describe('costLine with a time', () => {
  it('puts the time right after the work', () => {
    expect(costLine({ wood: 25 }, stores({ wood: 25 }), 20, 'about 1 s with 78 builders')).toBe(
      'Costs 25 wood, 20 work, about 1 s with 78 builders',
    );
  });
});

describe('workTime', () => {
  // A realm of `people` civilians, `woodcutters` of them at the camps and `builders` building, the rest idle.
  const crew = (people: number, builders = 0, woodcutters = 0) => {
    const r = createRealm(1);
    const none = Object.fromEntries(Object.keys(r.jobs).map((j) => [j, 0])) as typeof r.jobs;
    return {
      ...r,
      idle: people - builders - woodcutters,
      jobs: { ...none, builder: builders, woodcutter: woodcutters },
    };
  };
  // The smallest village whose sort gives exactly one builder (food takes the first people).
  const oneBuilder = () => {
    for (let n = 1; n < 50; n++) {
      const r = crew(n);
      if (sortJobs(r, true).jobs.builder === 1) return r;
    }
    throw new Error('no village sorts to one builder');
  };
  it('turns work into seconds with the builders and their speed factors', () => {
    const r = crew(100, 100);
    const sorted = sortJobs(r, true);
    const rate = buildRate(sorted);
    expect(rate).toBeGreaterThan(0);
    const { builders, seconds } = buildTime(r, 20);
    expect(builders).toBe(sorted.jobs.builder);
    expect(seconds).toBeCloseTo(20 / rate);
    expect(workTime(r, 20)).toBe(
      `about ${Math.ceil(20 / rate)} s with ${builders} builder${builders === 1 ? '' : 's'}`,
    );
  });
  it('rounds up to at least 1 s and says "builder" for one', () => {
    const r = oneBuilder();
    expect(workTime(r, 0.001)).toBe('about 1 s with 1 builder');
  });
  it('counts the crew the sort gives the builders, up to the builder places', () => {
    const r = crew(1000);
    const { builders } = buildTime(r, 20);
    expect(builders).toBe(sortJobs(r, true).jobs.builder);
    expect(builders).toBe(places(r, 'builder'));
    expect(builders).toBeLessThan(1000);
  });
  it('gives a full crew when nobody builds or idles yet: the sort takes them off lower jobs', () => {
    const r = crew(100, 0, 100);
    expect(r.idle).toBe(0);
    expect(r.jobs.builder).toBe(0);
    const { builders, seconds } = buildTime(r, 20);
    expect(builders).toBe(sortJobs(r, true).jobs.builder);
    expect(builders).toBe(places(r, 'builder'));
    expect(builders).toBeGreaterThan(0);
    expect(seconds).not.toBeNull();
    expect(workTime(r, 20)).toMatch(/^about \d+ s with \d+ builders$/);
  });
  it('switches to minutes past a minute', () => {
    const r = oneBuilder();
    const rate = buildRate(sortJobs(r, true));
    expect(workTime(r, rate * 61)).toBe('about 2 min with 1 builder');
  });
  it('says so with no builders at all', () => {
    expect(workTime(crew(0), 20)).toBe('no builders to do it');
  });
  it('slows with the mood work speed', () => {
    const r = crew(100);
    const slow = { ...r, mood: 5 };
    expect(buildTime(slow, 100).seconds!).toBeGreaterThan(buildTime(r, 100).seconds!);
  });
});
