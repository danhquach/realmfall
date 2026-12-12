import { describe, expect, it } from 'vitest';
import { shownArms } from './army.ts';
import { advance } from './loop.ts';
import {
  CONSTRUCTION_INFO,
  JOBS,
  PETITIONABLE,
  PLACES,
  RATES,
  RESOURCES,
  YEAR_SECONDS,
  canAfford,
  canOrder,
  createRealm,
  everySecond,
  hopGrowing,
  loseOne,
  order,
  orderCost,
  orderWork,
  places,
  population,
  rates,
  sortJobs,
  storeCaps,
  tick,
  type Realm,
} from './realm.ts';
import { decide } from './sim.ts';
import { storeBoxes } from './storeBoxes.ts';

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

/** A village of `people` with the given buildings and stores, sorted into places; no wood, so nothing is built. */
function village(
  people: number,
  buildings: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
): Realm {
  return everySecond({
    ...createRealm(1),
    idle: people,
    jobs: NOBODY,
    mood: 60,
    stores: goods(stores),
    buildings: built({ house: Math.floor(people / 5), wheatFarm: 8, ...buildings }),
    ...fields,
  });
}

/** `realm` with its jobs set by hand, the rest idle. */
function staffed(realm: Realm, jobs: Partial<Realm['jobs']>): Realm {
  const all = { ...NOBODY, ...jobs };
  const workers = Object.values(all).reduce((a, b) => a + b, 0);
  return { ...realm, idle: population(realm) - workers, jobs: all };
}

describe('hops (§3)', () => {
  it('are a good the realm starts with none of, with the cap of ore at every Storehouse level', () => {
    const r = createRealm(1);
    expect(r.stores.hops).toBe(0);
    expect(RESOURCES).toContain('hops');
    for (const [level, cap] of [
      [0, 100],
      [1, 250],
      [2, 600],
      [3, 1500],
    ] as const)
      expect(storeCaps({ ...r, storehouse: level }).hops).toBe(cap);
    for (let level = 0; level <= 8; level++) {
      const caps = storeCaps({ ...r, storehouse: level });
      expect(caps.hops).toBe(caps.ore);
    }
  });
});

describe('the Hop farm (§5)', () => {
  it('costs 30 wood and 20 work, is Agriculture, has 2 hopper places and needs nothing', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.hopFarm;
    expect(info.name).toBe('Hop farm');
    expect(info.category).toBe('agriculture');
    expect(orderCost(r, 'hopFarm')).toEqual({ wood: 30 });
    expect(orderWork(r, 'hopFarm')).toBe(20);
    expect(info.needs).toEqual([]);
    expect(PLACES.hopFarm).toBe(2);
    expect(places({ ...r, buildings: { ...r.buildings, hopFarm: 3 } }, 'hopper')).toBe(6);
    expect(places(r, 'hopper')).toBe(0);
  });

  it('has a flat price: the second costs what the first did', () => {
    const r = createRealm(1);
    const two = { ...r, buildings: { ...r.buildings, hopFarm: 2 } };
    expect(orderCost(two, 'hopFarm')).toEqual({ wood: 30 });
    expect(orderWork(two, 'hopFarm')).toBe(20);
  });

  it('is a command only: no petition opens for it before the Brewery', () => {
    expect(PETITIONABLE).not.toContain('hopFarm');
    const r = village(10, {}, { wood: 100 });
    expect(canOrder(r, 'hopFarm')).toBe(true);
    expect(order(r, 'hopFarm').queue[0]).toMatchObject({ building: 'hopFarm', by: 'command' });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, {}, { wood: 200 });
    r = order(r, 'hopFarm', 1);
    for (let i = 0; i < 200 && r.buildings.hopFarm === 0; i++) r = tick(r, 1);
    expect(r.buildings.hopFarm).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain(
      'The first Hop farm opens: hoppers grow hops, which the Brewery brews into ale.',
    );
    expect(lines).not.toContain('Built a Hop farm.');
    r = order({ ...r, stores: goods({ wood: 200 }) }, 'hopFarm', 1);
    for (let i = 0; i < 200 && r.buildings.hopFarm === 1; i++) r = tick(r, 1);
    expect(r.buildings.hopFarm).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Hop farm.');
    expect(r.chronicle.filter((c) => c.text.startsWith('The first Hop farm opens'))).toHaveLength(
      1,
    );
  });
});

describe('hoppers (§4)', () => {
  it('fill the hop farm places after the quarrymen, and leave before the smiths', () => {
    const r = village(30, { mine: 1, quarry: 1, hopFarm: 1, blacksmith: 1, camp: 1 });
    const sorted = sortJobs(r, false);
    expect(sorted.jobs.quarryman).toBe(3);
    expect(sorted.jobs.hopper).toBe(2);
    expect(JOBS.indexOf('hopper')).toBe(JOBS.indexOf('quarryman') + 1);
    // With too few people the quarry is filled first and the hop farm stands short.
    const few = sortJobs(village(6, { quarry: 1, hopFarm: 1, wheatFarm: 1 }), false);
    expect(few.jobs.quarryman).toBe(3);
    expect(few.jobs.hopper).toBeLessThan(2);
    const both = { ...staffed(r, { smith: 1, hopper: 2, farmer: 3 }), idle: 0 };
    const after = loseOne(both);
    expect(after.jobs.hopper).toBe(1);
    expect(after.jobs.smith).toBe(1);
  });

  it('never exceed their places', () => {
    const r = sortJobs(village(60, { hopFarm: 2 }), false);
    expect(r.jobs.hopper).toBe(4);
  });
});

describe('growing hops (§3 Hop growing)', () => {
  const farm = (n: number, hops = 0, extra: Partial<Realm> = {}) =>
    staffed(village(30, { hopFarm: 1 }, { hops }, extra), { farmer: 10, hopper: n });

  it('grows 0.5 hops a second for each hopper', () => {
    expect(RATES.hopperHops).toBe(0.5);
    expect(hopGrowing(farm(1))).toBeCloseTo(0.5);
    expect(hopGrowing(farm(2))).toBeCloseTo(1);
    expect(rates(farm(2)).hops).toBeCloseTo(1);
    expect(tick(farm(2), 10).stores.hops).toBeCloseTo(10);
    expect(hopGrowing(farm(0))).toBe(0);
  });

  it('grows 50% faster with a tool', () => {
    const r = farm(2);
    const tooled = { ...r, stores: { ...r.stores, tools: 100 } };
    expect(hopGrowing(tooled)).toBeCloseTo(1.5 * hopGrowing(r), 6);
  });

  it('slows with the mood work speed, like every job', () => {
    const r = farm(2);
    expect(hopGrowing({ ...r, mood: 10 })).toBeLessThan(hopGrowing(r));
  });

  it('stops at the hop cap: none is grown once the store is full, and none is lost over it', () => {
    const cap = storeCaps(createRealm(1)).hops;
    const r = farm(2, cap);
    expect(hopGrowing(r)).toBe(0);
    expect(rates(r).hops).toBe(0);
    const next = tick(r, 10);
    expect(next.stores.hops).toBe(cap);
    expect(next.atCap.hops).toBeGreaterThan(0);
  });

  it('grows only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).hops;
    const r = farm(2, cap - 0.4);
    // 2 hoppers would grow 1 in a second; only 0.4 fits.
    expect(hopGrowing(r, 1)).toBeCloseTo(0.4);
    expect(hopGrowing(r, 0.25)).toBeCloseTo(1);
    expect(tick(r, 1).stores.hops).toBeCloseTo(cap);
    expect(tick(r, 0.25).stores.hops).toBeCloseTo(cap - 0.4 + 0.25);
    // A store already over its cap (a hostile save) is never grown further.
    expect(hopGrowing({ ...r, stores: { ...r.stores, hops: cap + 40 } })).toBe(0);
  });

  it('a long run reaches the cap and never goes over it nor below 0', () => {
    let r = farm(2);
    const cap = storeCaps(r).hops;
    let reached = false;
    for (let i = 0; i < 200; i++) {
      r = tick(r, 1);
      expect(r.stores.hops).toBeGreaterThanOrEqual(0);
      expect(r.stores.hops).toBeLessThanOrEqual(cap + 1e-9);
      if (r.stores.hops >= cap - 1e-9) reached = true;
    }
    expect(reached).toBe(true);
    // 100 hops at 1 a second takes 100 s (less the hoppers' first seconds); 200 s is past it.
    expect(r.stores.hops).toBeCloseTo(cap);
  });

  it('grows hops up to a higher cap after a Storehouse upgrade', () => {
    let r = farm(2, 100);
    expect(tick(r, 5).stores.hops).toBe(100);
    r = { ...r, storehouse: 1 };
    expect(tick(r, 5).stores.hops).toBeCloseTo(105);
  });

  it('is cut by the starvation shortfall, while farming is not', () => {
    const r = farm(2, 0, { stores: goods({ grain: 0 }) });
    const starving = { ...r, jobs: { ...r.jobs, farmer: 0 }, idle: r.idle + r.jobs.farmer };
    expect(hopGrowing(starving)).toBe(0);
  });

  it('uses no other store: wood, ore and food are untouched by the hoppers', () => {
    const r = farm(2, 0, { stores: goods({ wood: 50, ore: 20, grain: 1000 }) });
    const a = rates(r);
    const b = rates({ ...r, jobs: { ...r.jobs, hopper: 0 }, idle: r.idle + 2 });
    expect(a.wood).toBeCloseTo(b.wood);
    expect(a.ore).toBeCloseTo(b.ore);
    expect(a.grain).toBeCloseTo(b.grain);
    expect(a.stone).toBeCloseTo(b.stone);
  });

  it('are eaten by no one yet: the hops keep until the Brewery brews them', () => {
    // No Hop farm, so no hoppers: the hops in store stay as they are.
    const r = village(30, {}, { hops: 40 });
    expect(rates(r).hops).toBe(0);
    expect(tick(r, 60).stores.hops).toBe(40);
  });
});

describe('the hops box (§14)', () => {
  it('shows once hops are in store or a Hop farm stands, and not before', () => {
    const r = createRealm(1);
    const shown = (x: Realm) => storeBoxes(x).find((b) => b.good === 'hops')!.shown;
    expect(shown(r)).toBe(false);
    expect(shown({ ...r, stores: { ...r.stores, hops: 3 } })).toBe(true);
    expect(shown({ ...r, buildings: { ...r.buildings, hopFarm: 1 } })).toBe(true);
    expect(shownArms({ ...r, buildings: { ...r.buildings, hopFarm: 1 } })).toContain('hops');
    expect(shownArms(r)).not.toContain('hops');
  });
});

describe('a realm with Hop farms (§16 Hop balance)', () => {
  /** 100 years of `grant-affordable`, with two Hop farms ordered as soon as they can be paid for. */
  function play(seed: number, farms: number) {
    let r = createRealm(seed);
    let most = 0;
    for (let s = 0; s < 100 * YEAR_SECONDS; s++) {
      let next = decide(r, 'grant-affordable');
      const have =
        next.buildings.hopFarm + next.queue.filter((o) => o.building === 'hopFarm').length;
      if (have < farms && canOrder(next, 'hopFarm') && canAfford(next, orderCost(next, 'hopFarm')))
        next = order(next, 'hopFarm');
      r = advance(next, 1).realm;
      expect(r.stores.hops).toBeGreaterThanOrEqual(0);
      expect(r.stores.hops).toBeLessThanOrEqual(storeCaps(r).hops + 1e-9);
      most = Math.max(most, r.stores.hops);
    }
    return { r, most };
  }

  it.each([1, 2, 3, 4, 5])(
    'grows hops over 100 years on seed %i and costs the realm under a tenth of its people',
    (seed) => {
      const without = play(seed, 0);
      const withFarms = play(seed, 2);
      expect(without.most).toBe(0);
      expect(withFarms.r.buildings.hopFarm).toBe(2);
      // Hops pile up to the 30 that open the Brewery petition (§8), which `grant-affordable` grants and brews from.
      expect(withFarms.most).toBeGreaterThanOrEqual(30);
      // The hoppers are people who would otherwise be idle, so the realm still grows as before.
      expect(population(withFarms.r)).toBeGreaterThanOrEqual(0.9 * population(without.r));
    },
  );
});
