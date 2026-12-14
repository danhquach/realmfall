import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  CONSTRUCTION_INFO,
  JOBS,
  PETITIONABLE,
  PLACES,
  RATES,
  canOrder,
  createRealm,
  digging,
  everySecond,
  loseOne,
  order,
  orderBlock,
  orderCost,
  orderWork,
  places,
  population,
  rates,
  sortJobs,
  storeCaps,
  tick,
  unmetNeeds,
  YEAR_SECONDS,
  type Realm,
} from './realm.ts';
import { withoutBasic } from './basicPetitions.testing.ts';
import { decide } from './sim.ts';

const NOBODY = {
  farmer: 0,
  miller: 0,
  baker: 0,
  woodcutter: 0,
  miner: 0,
  quarryman: 0,
  hopper: 0,
  brewer: 0,
  orchardist: 0,
  herder: 0,
  smith: 0,
  keeper: 0,
  builder: 0,
  fletcher: 0,
  armourer: 0,
};

/** Every store at 0 but the ones given, plus grain so no one starves. */
function goods(fields: Partial<Realm['stores']> = {}): Realm['stores'] {
  return { ...createRealm(1).stores, grain: 1000, wood: 0, ...fields };
}

/** The buildings of a plain village: only the ones given stand. */
function built(fields: Partial<Realm['buildings']> = {}): Realm['buildings'] {
  const none = Object.fromEntries(Object.keys(createRealm(1).buildings).map((k) => [k, 0]));
  return { ...(none as Realm['buildings']), ...fields };
}

/**
 * A village of `people` with the given buildings and stores, sorted into places: housing for exactly
 * everyone and no wood, so nothing is built and no one arrives.
 */
function village(
  people: number,
  buildings: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
): Realm {
  return withoutBasic(
    everySecond({
      ...createRealm(1),
      idle: people,
      jobs: NOBODY,
      mood: 60,
      stores: goods(stores),
      buildings: built({ house: Math.floor(people / 5), wheatFarm: 8, ...buildings }),
      ...fields,
    }),
  );
}

/** `realm` with its jobs set by hand, the rest idle. */
function staffed(realm: Realm, jobs: Partial<Realm['jobs']>): Realm {
  const all = { ...NOBODY, ...jobs };
  const workers = Object.values(all).reduce((a, b) => a + b, 0);
  return { ...realm, idle: population(realm) - workers, jobs: all };
}

describe('stone (§3)', () => {
  it('is a good the realm starts with none of, with a cap at every Storehouse level', () => {
    const r = createRealm(1);
    expect(r.stores.stone).toBe(0);
    expect(storeCaps(r).stone).toBe(150);
    for (const [level, cap] of [
      [0, 150],
      [1, 400],
      [2, 1000],
      [3, 2500],
    ] as const)
      expect(storeCaps({ ...r, storehouse: level }).stone).toBe(cap);
  });

  it('has the cap of flour and bread, so the top Wall level fits under Storehouse level 2', () => {
    for (let level = 0; level <= 8; level++) {
      const caps = storeCaps({ ...createRealm(1), storehouse: level });
      expect(caps.stone).toBe(caps.flour);
      expect(caps.stone).toBe(caps.bread);
    }
    expect(30 * 2 ** 4).toBeLessThanOrEqual(storeCaps({ ...createRealm(1), storehouse: 2 }).stone);
  });
});

describe('the Quarry (§5)', () => {
  it('costs 60 wood and 50 work, is Industrial, has 3 quarryman places and needs nothing', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.quarry;
    expect(info.name).toBe('Quarry');
    expect(info.category).toBe('industrial');
    expect(orderCost(r, 'quarry')).toEqual({ wood: 60 });
    expect(orderWork(r, 'quarry')).toBe(50);
    expect(info.needs).toEqual([]);
    expect(PLACES.quarry).toBe(3);
    expect(places({ ...r, buildings: { ...r.buildings, quarry: 2 } }, 'quarryman')).toBe(6);
    expect(places(r, 'quarryman')).toBe(0);
  });

  it('is a command only: no petition opens for it', () => {
    expect(PETITIONABLE).not.toContain('quarry');
    const r = village(10, {}, { wood: 100 });
    expect(canOrder(r, 'quarry')).toBe(true);
    expect(order(r, 'quarry').queue[0]).toMatchObject({ building: 'quarry', by: 'command' });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, {}, { wood: 200 });
    r = order(r, 'quarry', 1);
    for (let i = 0; i < 200 && r.buildings.quarry === 0; i++) r = tick(r, 1);
    expect(r.buildings.quarry).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain(
      'The first Quarry opens: quarrymen dig stone, and the Wall is built of it.',
    );
    expect(lines).not.toContain('Built a Quarry.');
    // The second one is an ordinary building.
    r = order({ ...r, stores: goods({ wood: 200 }) }, 'quarry', 1);
    for (let i = 0; i < 200 && r.buildings.quarry === 1; i++) r = tick(r, 1);
    expect(r.buildings.quarry).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Quarry.');
    expect(r.chronicle.filter((c) => c.text.startsWith('The first Quarry opens'))).toHaveLength(1);
  });
});

describe('quarrymen (§4)', () => {
  it('fill the quarry places after the miners, and leave before the smiths', () => {
    const r = village(20, { mine: 1, quarry: 1, blacksmith: 1, camp: 1 });
    const sorted = sortJobs(r, false);
    expect(sorted.jobs.miner).toBe(3);
    expect(sorted.jobs.quarryman).toBe(3);
    expect(JOBS.indexOf('quarryman')).toBe(JOBS.indexOf('miner') + 1);
    // With too few people the miners are placed first and the quarry stands short.
    const few = sortJobs(village(8, { mine: 1, quarry: 1, wheatFarm: 1 }), false);
    expect(few.jobs.quarryman).toBeLessThan(3);
    expect(few.jobs.miner).toBe(3);
    // They leave before smiths do.
    const both = { ...staffed(r, { smith: 1, quarryman: 2, farmer: 3 }), idle: 0 };
    const after = loseOne(both);
    expect(after.jobs.quarryman).toBe(1);
    expect(after.jobs.smith).toBe(1);
  });

  it('never exceed their places', () => {
    const r = sortJobs(village(60, { quarry: 2, mine: 1 }), false);
    expect(r.jobs.quarryman).toBe(6);
  });
});

describe('digging stone (§3 Quarrying)', () => {
  const quarry = (n: number, stone = 0, extra: Partial<Realm> = {}) =>
    staffed(village(30, { quarry: 1 }, { stone }, extra), { farmer: 10, quarryman: n });

  it('digs 0.4 stone a second for each quarryman', () => {
    expect(RATES.quarrymanStone).toBe(0.4);
    expect(digging(quarry(1))).toBeCloseTo(0.4);
    expect(digging(quarry(3))).toBeCloseTo(1.2);
    expect(rates(quarry(3)).stone).toBeCloseTo(1.2);
    expect(tick(quarry(3), 10).stores.stone).toBeCloseTo(12);
    expect(digging(quarry(0))).toBe(0);
  });

  it('digs 50% faster with a tool', () => {
    const r = quarry(2);
    const tooled = { ...r, stores: { ...r.stores, tools: 100 } };
    expect(digging(tooled)).toBeCloseTo(1.5 * digging(r), 6);
  });

  it('slows with the mood work speed, like every job', () => {
    const r = quarry(3);
    const glum = { ...r, mood: 10 };
    expect(digging(glum)).toBeLessThan(digging(r));
  });

  it('stops at the stone cap: none is dug once the store is full', () => {
    const cap = storeCaps(createRealm(1)).stone;
    const r = quarry(3, cap);
    expect(digging(r)).toBe(0);
    expect(rates(r).stone).toBe(0);
    const next = tick(r, 10);
    expect(next.stores.stone).toBe(cap);
    expect(next.atCap.stone).toBeGreaterThan(0);
  });

  it('digs only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).stone;
    const r = quarry(3, cap - 0.5);
    // 3 quarrymen would dig 1.2 in a second; only 0.5 fits.
    expect(digging(r, 1)).toBeCloseTo(0.5);
    expect(digging(r, 0.25)).toBeCloseTo(1.2);
    expect(tick(r, 1).stores.stone).toBeCloseTo(cap);
    expect(tick(r, 0.25).stores.stone).toBeCloseTo(cap - 0.5 + 0.3);
    // A store already over its cap (a hostile save) is never dug further.
    expect(digging({ ...r, stores: { ...r.stores, stone: cap + 40 } })).toBe(0);
  });

  it('a long run never goes over the cap nor below 0, and the rate matches the store', () => {
    let r = quarry(3);
    const cap = storeCaps(r).stone;
    let reached = false;
    for (let i = 0; i < 400; i++) {
      // The House and camp petitions of this crowded realm are set aside: they would starve the quarry of its people.
      r = withoutBasic(tick(r, 1));
      expect(r.stores.stone).toBeGreaterThanOrEqual(0);
      expect(r.stores.stone).toBeLessThanOrEqual(cap + 1e-9);
      if (r.stores.stone >= cap - 1e-9) reached = true;
    }
    expect(reached).toBe(true);
    // 150 stone at 1.2 a second takes 125 s; 400 s is long past it.
    expect(r.stores.stone).toBeCloseTo(cap);
  });

  it('is cut by the starvation shortfall like the miners, while farming is not', () => {
    const r = quarry(3, 0, { stores: goods({ grain: 0 }) });
    const starving = { ...r, jobs: { ...r.jobs, farmer: 0 }, idle: r.idle + r.jobs.farmer };
    expect(digging(starving)).toBe(0);
  });

  it('uses no other store: wood, ore and food are untouched by the quarrymen', () => {
    const r = quarry(3, 0, { stores: goods({ wood: 50, ore: 20, grain: 1000 }) });
    const a = rates(r);
    const b = rates({ ...r, jobs: { ...r.jobs, quarryman: 0 }, idle: r.idle + 3 });
    expect(a.wood).toBeCloseTo(b.wood);
    expect(a.ore).toBeCloseTo(b.ore);
    expect(a.grain).toBeCloseTo(b.grain);
  });
});

describe('the Wall costs stone (§5, §22)', () => {
  const walling = (stone: number, wood = 5000): Realm =>
    village(20, { barracks: 1, quarry: 1, mine: 1 }, { wood, stone, ore: 5000 }, { storehouse: 3 });

  it('needs a Quarry as well as a Barracks', () => {
    const r = walling(500);
    expect(orderBlock(r, 'wall')).toBeNull();
    const noQuarry = { ...r, buildings: { ...r.buildings, quarry: 0 } };
    expect(unmetNeeds(noQuarry, 'wall')).toEqual([{ building: 'quarry', level: 1 }]);
    expect(orderBlock(noQuarry, 'wall')).toBe('Needs: Quarry');
  });

  it('is paid in stone and wood, never ore', () => {
    const r = walling(500);
    expect(orderCost(r, 'wall')).toEqual({ wood: 50, stone: 30 });
    expect(CONSTRUCTION_INFO.wall.cost).toEqual({ wood: 50, stone: 30 });
    expect(CONSTRUCTION_INFO.wall.cost.ore).toBeUndefined();
  });

  it('waits at the front of the queue while the stone is short, and starts when it arrives', () => {
    let r = order(walling(10), 'wall');
    r = tick(r, 5);
    expect(r.queue[0]!.started).toBe(false);
    expect(r.stores.stone).toBeLessThan(30);
    expect(
      r.chronicle
        .map((c) => c.text)
        .some((t) => /^Wall level 1 waits for stone: \d+ \/ 30\.$/.test(t)),
    ).toBe(true);
    r = { ...r, stores: { ...r.stores, stone: 30 } };
    const ore = r.stores.ore;
    for (let i = 0; i < 400 && r.wall === 0; i++) r = tick(r, 1);
    expect(r.wall).toBe(1);
    // The Wall took no ore: the miners only add to it.
    expect(r.stores.ore).toBeGreaterThanOrEqual(ore);
  });
});

describe('the defend policy and the Quarry (§18)', () => {
  it.each([1, 2, 3, 4, 5])(
    'orders a Quarry, digs stone and raises the Wall within 60 years on seed %i, with stone inside its cap',
    (seed) => {
      let r = createRealm(seed);
      for (let s = 0; s < 60 * YEAR_SECONDS; s++) {
        r = advance(decide(r, 'defend'), 1).realm;
        expect(r.stores.stone).toBeLessThanOrEqual(storeCaps(r).stone + 1e-9);
        // No Wall level is raised before a Quarry has dug the stone for it.
        if (r.wall > 0) expect(r.buildings.quarry).toBeGreaterThanOrEqual(1);
      }
      expect(r.buildings.quarry).toBeGreaterThanOrEqual(1);
      expect(r.wall).toBeGreaterThanOrEqual(1);
    },
  );
});
