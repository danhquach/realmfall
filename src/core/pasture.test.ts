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
  horseRaising,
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

describe('horses (§3)', () => {
  it('are a good the realm starts with none of, with the cap of ore at every Storehouse level', () => {
    const r = createRealm(1);
    expect(r.stores.horses).toBe(0);
    expect(RESOURCES).toContain('horses');
    for (const [level, cap] of [
      [0, 100],
      [1, 250],
      [2, 600],
      [3, 1500],
    ] as const)
      expect(storeCaps({ ...r, storehouse: level }).horses).toBe(cap);
    for (let level = 0; level <= 8; level++) {
      const caps = storeCaps({ ...r, storehouse: level });
      expect(caps.horses).toBe(caps.ore);
    }
  });
});

describe('the Horse pasture (§5)', () => {
  it('costs 30 wood and 20 work, is Agriculture, has 2 herder places and needs nothing', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.horsePasture;
    expect(info.name).toBe('Horse pasture');
    expect(info.category).toBe('agriculture');
    expect(orderCost(r, 'horsePasture')).toEqual({ wood: 30 });
    expect(orderWork(r, 'horsePasture')).toBe(20);
    expect(info.needs).toEqual([]);
    expect(PLACES.horsePasture).toBe(2);
    expect(places({ ...r, buildings: { ...r.buildings, horsePasture: 3 } }, 'herder')).toBe(6);
    expect(places(r, 'herder')).toBe(0);
  });

  it('has a flat price: the second costs what the first did', () => {
    const r = createRealm(1);
    const two = { ...r, buildings: { ...r.buildings, horsePasture: 2 } };
    expect(orderCost(two, 'horsePasture')).toEqual({ wood: 30 });
    expect(orderWork(two, 'horsePasture')).toBe(20);
  });

  it('is a command only: nobody petitions for it', () => {
    expect(PETITIONABLE).not.toContain('horsePasture');
    const r = village(10, {}, { wood: 100 });
    expect(canOrder(r, 'horsePasture')).toBe(true);
    expect(order(r, 'horsePasture').queue[0]).toMatchObject({
      building: 'horsePasture',
      by: 'command',
    });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, {}, { wood: 200 });
    r = order(r, 'horsePasture', 1);
    for (let i = 0; i < 200 && r.buildings.horsePasture === 0; i++) r = tick(r, 1);
    expect(r.buildings.horsePasture).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain(
      'The first Horse pasture opens: herders raise horses, which the cavalry ride.',
    );
    expect(lines).not.toContain('Built a Horse pasture.');
    r = order({ ...r, stores: goods({ wood: 200 }) }, 'horsePasture', 1);
    for (let i = 0; i < 200 && r.buildings.horsePasture === 1; i++) r = tick(r, 1);
    expect(r.buildings.horsePasture).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Horse pasture.');
    expect(
      r.chronicle.filter((c) => c.text.startsWith('The first Horse pasture opens')),
    ).toHaveLength(1);
  });
});

describe('herders (§4)', () => {
  it('fill the pasture places after the quarrymen, and leave before the smiths', () => {
    const r = village(30, { mine: 1, quarry: 1, horsePasture: 1, blacksmith: 1, camp: 1 });
    const sorted = sortJobs(r, false);
    expect(sorted.jobs.quarryman).toBe(3);
    expect(sorted.jobs.herder).toBe(2);
    expect(JOBS.indexOf('herder')).toBe(JOBS.indexOf('orchardist') + 1);
    // With too few people the quarry is filled first and the pasture stands short.
    const few = sortJobs(village(6, { quarry: 1, horsePasture: 1, wheatFarm: 1 }), false);
    expect(few.jobs.quarryman).toBe(3);
    expect(few.jobs.herder).toBeLessThan(2);
    const both = { ...staffed(r, { smith: 1, herder: 2, farmer: 3 }), idle: 0 };
    const after = loseOne(both);
    expect(after.jobs.herder).toBe(1);
    expect(after.jobs.smith).toBe(1);
  });

  it('never exceed their places', () => {
    const r = sortJobs(village(60, { horsePasture: 2 }), false);
    expect(r.jobs.herder).toBe(4);
  });
});

describe('raising horses (§3 Horse raising)', () => {
  const farm = (n: number, horses = 0, extra: Partial<Realm> = {}) =>
    staffed(village(30, { horsePasture: 1 }, { horses }, extra), { farmer: 10, herder: n });

  it('raises 0.1 horses a second for each herder', () => {
    expect(RATES.herderHorses).toBe(0.1);
    expect(horseRaising(farm(1))).toBeCloseTo(0.1);
    expect(horseRaising(farm(2))).toBeCloseTo(0.2);
    expect(rates(farm(2)).horses).toBeCloseTo(0.2);
    expect(tick(farm(2), 10).stores.horses).toBeCloseTo(2);
    expect(horseRaising(farm(0))).toBe(0);
  });

  it('raises 50% faster with a tool', () => {
    const r = farm(2);
    const tooled = { ...r, stores: { ...r.stores, tools: 100 } };
    expect(horseRaising(tooled)).toBeCloseTo(1.5 * horseRaising(r), 6);
  });

  it('slows with the mood work speed, like every job', () => {
    const r = farm(2);
    expect(horseRaising({ ...r, mood: 10 })).toBeLessThan(horseRaising(r));
  });

  it('stops at the horse cap: none is grown once the store is full, and none is lost over it', () => {
    const cap = storeCaps(createRealm(1)).horses;
    const r = farm(2, cap);
    expect(horseRaising(r)).toBe(0);
    expect(rates(r).horses).toBe(0);
    const next = tick(r, 10);
    expect(next.stores.horses).toBe(cap);
    expect(next.atCap.horses).toBeGreaterThan(0);
  });

  it('grows only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).horses;
    const r = farm(2, cap - 0.1);
    // 2 herders would raise 0.2 in a second; only 0.1 fits.
    expect(horseRaising(r, 1)).toBeCloseTo(0.1);
    expect(horseRaising(r, 0.25)).toBeCloseTo(0.2);
    expect(tick(r, 1).stores.horses).toBeCloseTo(cap);
    expect(tick(r, 0.25).stores.horses).toBeCloseTo(cap - 0.1 + 0.05);
    // A store already over its cap (a hostile save) is never grown further.
    expect(horseRaising({ ...r, stores: { ...r.stores, horses: cap + 40 } })).toBe(0);
  });

  it('a long run reaches the cap and never goes over it nor below 0', () => {
    const cap = storeCaps(createRealm(1)).horses;
    // Ten horses short of the cap: at 0.2 a second (less as the mood falls) it is reached within 120 s.
    let r = farm(2, cap - 10);
    let reached = false;
    for (let i = 0; i < 120; i++) {
      r = tick(r, 1);
      expect(r.stores.horses).toBeGreaterThanOrEqual(0);
      expect(r.stores.horses).toBeLessThanOrEqual(cap + 1e-9);
      if (r.stores.horses >= cap - 1e-9) reached = true;
    }
    expect(reached).toBe(true);
    expect(r.stores.horses).toBeCloseTo(cap);
  });

  it('raises horses up to a higher cap after a Storehouse upgrade', () => {
    let r = farm(2, 100);
    expect(tick(r, 5).stores.horses).toBe(100);
    r = { ...r, storehouse: 1 };
    expect(tick(r, 5).stores.horses).toBeCloseTo(101);
  });

  it('is cut by the starvation shortfall, while farming is not', () => {
    const r = farm(2, 0, { stores: goods({ grain: 0 }) });
    const starving = { ...r, jobs: { ...r.jobs, farmer: 0 }, idle: r.idle + r.jobs.farmer };
    expect(horseRaising(starving)).toBe(0);
  });

  it('uses no other store: wood, ore and food are untouched by the herders', () => {
    const r = farm(2, 0, { stores: goods({ wood: 50, ore: 20, grain: 1000 }) });
    const a = rates(r);
    const b = rates({ ...r, jobs: { ...r.jobs, herder: 0 }, idle: r.idle + 2 });
    expect(a.wood).toBeCloseTo(b.wood);
    expect(a.ore).toBeCloseTo(b.ore);
    expect(a.grain).toBeCloseTo(b.grain);
    expect(a.stone).toBeCloseTo(b.stone);
  });

  it('are used by no one but cavalry training: they keep in store', () => {
    // No Horse pasture, so no herders: the horses in store stay as they are.
    const r = village(30, {}, { horses: 40 });
    expect(rates(r).horses).toBe(0);
    expect(tick(r, 60).stores.horses).toBe(40);
  });
});

describe('the horses box (§14)', () => {
  it('shows once horses are in store or a Horse pasture stands, and not before', () => {
    const r = createRealm(1);
    const shown = (x: Realm) => storeBoxes(x).find((b) => b.good === 'horses')!.shown;
    expect(shown(r)).toBe(false);
    expect(shown({ ...r, stores: { ...r.stores, horses: 3 } })).toBe(true);
    expect(shown({ ...r, buildings: { ...r.buildings, horsePasture: 1 } })).toBe(true);
    expect(shownArms({ ...r, buildings: { ...r.buildings, horsePasture: 1 } })).toContain('horses');
    expect(shownArms(r)).not.toContain('horses');
  });
});

describe('a realm with Horse pastures (§16 Horse balance)', () => {
  /** 100 years of `grant-affordable`, with two Horse pastures ordered as soon as they can be paid for. */
  function play(seed: number, farms: number) {
    let r = createRealm(seed);
    let most = 0;
    for (let s = 0; s < 100 * YEAR_SECONDS; s++) {
      let next = decide(r, 'grant-affordable');
      const have =
        next.buildings.horsePasture +
        next.queue.filter((o) => o.building === 'horsePasture').length;
      if (
        have < farms &&
        canOrder(next, 'horsePasture') &&
        canAfford(next, orderCost(next, 'horsePasture'))
      )
        next = order(next, 'horsePasture');
      r = advance(next, 1).realm;
      expect(r.stores.horses).toBeGreaterThanOrEqual(0);
      expect(r.stores.horses).toBeLessThanOrEqual(storeCaps(r).horses + 1e-9);
      most = Math.max(most, r.stores.horses);
    }
    return { r, most };
  }

  it.each([1, 2, 3, 4, 5])(
    'grows horses over 100 years on seed %i and costs the realm under a tenth of its people',
    (seed) => {
      const without = play(seed, 0);
      const withFarms = play(seed, 2);
      expect(without.most).toBe(0);
      expect(withFarms.r.buildings.horsePasture).toBe(2);
      // Nothing uses horses yet, so they pile up (0.2 a second is 100 in 500 s), past the 100 of Storehouse level 0.
      expect(withFarms.most).toBeGreaterThanOrEqual(100);
      // The herders are people who would otherwise be idle, so the realm still grows as before.
      expect(population(withFarms.r)).toBeGreaterThanOrEqual(0.9 * population(without.r));
    },
  );
});
