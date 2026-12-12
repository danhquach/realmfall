import { describe, expect, it } from 'vitest';
import { shownArms } from './army.ts';
import { advance } from './loop.ts';
import {
  CONSTRUCTION_INFO,
  FOOD_VALUE,
  JOBS,
  ORCHARD_COVERS,
  PEOPLE,
  PETITIONABLE,
  PLACES,
  RATES,
  RESOURCES,
  YEAR_SECONDS,
  canAfford,
  canOrder,
  createRealm,
  decideTaverns,
  eating,
  everySecond,
  farmersNeeded,
  loseOne,
  moodLine,
  moodReasons,
  moodTarget,
  moodTerms,
  order,
  orderCost,
  orderWork,
  picking,
  places,
  population,
  queued,
  rates,
  refuse,
  shortfall,
  sortJobs,
  storeCaps,
  tick,
  toolsHeld,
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

/** Every store at 0 but the ones given. */
function goods(fields: Partial<Realm['stores']> = {}): Realm['stores'] {
  return { ...createRealm(1).stores, grain: 0, wood: 0, ...fields };
}

/** The buildings of a plain village: only the ones given stand. */
function built(fields: Partial<Realm['buildings']> = {}): Realm['buildings'] {
  const none = Object.fromEntries(Object.keys(createRealm(1).buildings).map((k) => [k, 0]));
  return { ...(none as Realm['buildings']), ...fields };
}

/**
 * A village of `people` with the given buildings and stores, sorted into places: housing for exactly
 * everyone but no wood, so nothing is built and no one arrives.
 */
function village(
  people: number,
  buildings: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
  seed = 1,
): Realm {
  return everySecond({
    ...createRealm(seed),
    idle: people,
    jobs: NOBODY,
    mood: 60,
    stores: goods({ grain: 100, ...stores }),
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

describe('apples (§3)', () => {
  it('are a good the realm starts with none of, with the cap of ore at every Storehouse level', () => {
    const r = createRealm(1);
    expect(r.stores.apples).toBe(0);
    expect(RESOURCES).toContain('apples');
    for (const [level, cap] of [
      [0, 100],
      [1, 250],
      [2, 600],
      [3, 1500],
    ] as const)
      expect(storeCaps({ ...r, storehouse: level }).apples).toBe(cap);
    for (let level = 0; level <= 8; level++) {
      const caps = storeCaps({ ...r, storehouse: level });
      expect(caps.apples).toBe(caps.ore);
    }
  });

  it('are worth 2 food: between grain (1) and bread (5)', () => {
    expect(FOOD_VALUE).toEqual({ grain: 1, apples: 2, bread: 5 });
  });
});

describe('the Apple orchard (§5)', () => {
  it('costs 30 wood and 20 work, is Agriculture, has 2 orchardist places and needs nothing', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.orchard;
    expect(info.name).toBe('Apple orchard');
    expect(info.category).toBe('agriculture');
    expect(orderCost(r, 'orchard')).toEqual({ wood: 30 });
    expect(orderWork(r, 'orchard')).toBe(20);
    expect(info.needs).toEqual([]);
    expect(PLACES.orchard).toBe(2);
    expect(places({ ...r, buildings: { ...r.buildings, orchard: 3 } }, 'orchardist')).toBe(6);
    expect(places(r, 'orchardist')).toBe(0);
  });

  it('has a flat price: the second costs what the first did', () => {
    const r = createRealm(1);
    const two = { ...r, buildings: { ...r.buildings, orchard: 2 } };
    expect(orderCost(two, 'orchard')).toEqual({ wood: 30 });
    expect(orderWork(two, 'orchard')).toBe(20);
  });

  it('feeds 8 people: 2 orchardists at 1 apple (2 food) a second against 0.5 food a person', () => {
    expect(RATES.orchardistApples).toBe(1);
    expect(ORCHARD_COVERS).toBe(8);
  });

  it('is a command only: no petition opens for it', () => {
    expect(PETITIONABLE).not.toContain('orchard');
    const r = village(10, {}, { wood: 100 });
    expect(canOrder(r, 'orchard')).toBe(true);
    expect(order(r, 'orchard').queue[0]).toMatchObject({ building: 'orchard', by: 'command' });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, {}, { wood: 200 });
    r = order(r, 'orchard', 1);
    for (let i = 0; i < 200 && r.buildings.orchard === 0; i++) r = tick(r, 1);
    expect(r.buildings.orchard).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain(
      'The first Apple orchard opens: orchardists pick apples, a second food, and a varied table lifts the mood.',
    );
    expect(lines).not.toContain('Built an Apple orchard.');
    r = order({ ...r, stores: goods({ wood: 200 }) }, 'orchard', 1);
    for (let i = 0; i < 200 && r.buildings.orchard === 1; i++) r = tick(r, 1);
    expect(r.buildings.orchard).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built an Apple orchard.');
    expect(
      r.chronicle.filter((c) => c.text.startsWith('The first Apple orchard opens')),
    ).toHaveLength(1);
  });
});

describe('orchardists (§4)', () => {
  it('are sorted after the bakers and before the farmers, and the farmers are the fewer for them', () => {
    // 10 people eat 5 food a second: 2 orchardists pick 4 of it, so 1 farmer grows the last 1.1 grain.
    const r = village(10, { orchard: 1, wheatFarm: 2 });
    expect(r.jobs.orchardist).toBe(2);
    expect(farmersNeeded(r)).toBe(1);
    expect(farmersNeeded(village(10, { wheatFarm: 2 }))).toBe(4);
    expect(JOBS.indexOf('orchardist')).toBe(JOBS.indexOf('brewer') + 1);
  });

  it('take only as many as the food needs: 3 people need 1.5 food, so 1 orchardist of 2', () => {
    expect(village(3, { orchard: 1 }).jobs.orchardist).toBe(1);
    expect(village(1, { orchard: 1 }).jobs.orchardist).toBe(1);
  });

  it('do not change with the mood band: bread on the edge of a band takes the same orchardists', () => {
    // 11 people need 5.5 food; the baker bakes 1 bread (5 food) at Content speed and 1.1 (5.5) at Joyful speed, so the
    // bread is borderline. Sized from the mood's own speed, 1 orchardist at 79.9 and none at 80.1.
    const base = village(11, { orchard: 1, mill: 1, bakery: 1 });
    const counts = [];
    for (let mood = 76; mood <= 84; mood += 0.1)
      counts.push(sortJobs({ ...base, mood }, false).jobs.orchardist);
    expect(new Set(counts).size).toBe(1);
  });

  it('do not flap from one second to the next while the mood sits on a band edge', () => {
    let r = village(
      11,
      { orchard: 1, mill: 1, bakery: 1 },
      { bread: 20, flour: 20 },
      { mood: 79.9 },
    );
    const seen: number[] = [];
    for (let s = 0; s < 40; s++) {
      r = advance(r, 1).realm;
      seen.push(r.jobs.orchardist);
    }
    for (let i = 2; i < seen.length; i++)
      expect(seen[i] === seen[i - 2] && seen[i] !== seen[i - 1]).toBe(false);
  });

  it('hold the same count at every mood: the millers and bakers they count on are sized at the Content speed', () => {
    // 36 people, 2 orchards, 1 Mill and 2 Bakery places: the real mood changes the millers' flour and so the bakers, and
    // with them the apples the bread leaves over. Sized from those, 3 orchardists at one mood and 4 at the next.
    const base = village(36, { orchard: 2, mill: 1, bakery: 2, wheatFarm: 3 }, { tools: 3 });
    const counts = new Set<number>();
    for (let mood = 0; mood <= 100; mood += 0.25)
      counts.add(sortJobs({ ...base, mood }, false).jobs.orchardist);
    expect([...counts]).toHaveLength(1);
  });

  // The grant-affordable run with its orchards ordered whenever affordable, up to `cap`: the number of times the
  // orchardists turn round within 5 s while no building, queue, population or whole tool in store changes.
  const turns = (seed: number, cap: number): number => {
    let r = createRealm(seed);
    let last = 0;
    let lastAt = -99;
    let turned = 0;
    let before = 0;
    let lastSig = '';
    for (let s = 0; s < 150 * YEAR_SECONDS; s++) {
      r = r.petitions.some((p) => p.building === 'orchard') ? refuse(r, 'orchard') : r;
      r = decide(r, 'grant-affordable');
      if (
        r.buildings.orchard + queued(r, 'orchard') < cap &&
        canAfford(r, orderCost(r, 'orchard')) &&
        canOrder(r, 'orchard')
      )
        r = order(r, 'orchard');
      r = advance(r, 1).realm;
      const people = r.idle + Object.values(r.jobs).reduce((a, b) => a + b, 0);
      const sig = `${JSON.stringify(r.buildings)}${r.queue.length}:${people}:${Math.floor(r.stores.tools)}`;
      const dir = Math.sign(r.jobs.orchardist - before);
      before = r.jobs.orchardist;
      if (dir === 0) continue;
      if (last !== 0 && dir === -last && s - lastAt <= 5 && sig === lastSig) turned++;
      last = dir;
      lastAt = s;
      lastSig = sig;
    }
    return turned;
  };

  it('never turn round on a run with 4 orchards (seed 3)', () => {
    expect(turns(3, 4)).toBe(0);
  });

  it('never turn round on a run with 3 orchards (seed 5)', () => {
    expect(turns(5, 3)).toBe(0);
  });

  it('never exceed their places', () => {
    const r = sortJobs(village(60, { orchard: 2 }), false);
    expect(r.jobs.orchardist).toBe(4);
  });

  it('take nothing from the people the bread already feeds', () => {
    // 10 people, a Mill and a Bakery: the baker's 1 bread a second feeds all 10, so no orchardist is needed.
    const r = village(10, { orchard: 1, mill: 1, bakery: 1 });
    expect(r.jobs.baker).toBe(1);
    expect(r.jobs.orchardist).toBe(0);
  });

  it('get the tools after the farmers', () => {
    const r = staffed(village(30, { orchard: 1 }, { tools: 3 }), { farmer: 2, orchardist: 2 });
    const held = toolsHeld(r);
    expect(held.farmer).toBe(2);
    expect(held.orchardist).toBe(1);
  });

  it('leave after the millers and before the farmers, as people leave a starving realm', () => {
    const r = staffed(village(10, { orchard: 1, mill: 1, wheatFarm: 2 }), {
      farmer: 2,
      miller: 1,
      orchardist: 2,
      herder: 0,
    });
    const once = loseOne(r);
    expect(once.idle).toBe(r.idle - 1);
    const none = { ...r, idle: 0 };
    const a = loseOne(none);
    expect(a.jobs.miller).toBe(0);
    const b = loseOne(a);
    expect(b.jobs.orchardist).toBe(1);
    expect(b.jobs.farmer).toBe(2);
    expect(loseOne(loseOne(b)).jobs.farmer).toBe(1);
  });
});

describe('picking apples (§3 Apple picking)', () => {
  const grove = (n: number, apples = 0, people = 4, extra: Partial<Realm> = {}) =>
    staffed(village(people, { orchard: 1 }, { apples }, extra), { farmer: 2, orchardist: n });

  it('picks 1 apple a second for each orchardist', () => {
    expect(picking(grove(1))).toBeCloseTo(1);
    expect(picking(grove(2))).toBeCloseTo(2);
    expect(picking(grove(0))).toBe(0);
    // 4 people eat 2 food = 1 apple a second, so 2 orchardists leave 1 apple a second over the first second
    // (the sort then keeps only the orchardists the food needs, §4).
    expect(rates(grove(2)).apples).toBeCloseTo(1);
    expect(tick(grove(2), 1).stores.apples).toBeCloseTo(1);
    expect(tick(grove(2), 10).jobs.orchardist).toBe(1);
  });

  it('picks 50% faster with a tool', () => {
    const r = grove(2);
    const tooled = { ...r, stores: { ...r.stores, tools: 100 } };
    expect(picking(tooled)).toBeCloseTo(1.5 * picking(r), 6);
  });

  it('slows with the mood work speed, like every job', () => {
    const r = grove(2);
    expect(picking({ ...r, mood: 10 })).toBeLessThan(picking(r));
  });

  it('is not cut by hunger, like farming: starvation cannot feed on itself', () => {
    const r = grove(2, 0, 30, { stores: goods({ grain: 0 }) });
    expect(shortfall(r)).toBeGreaterThan(0);
    expect(picking(r)).toBeCloseTo(2);
  });

  it('stops at the cap: only the apples eaten are picked, and none is lost over it', () => {
    const cap = storeCaps(createRealm(1)).apples;
    const r = grove(2, cap);
    // 4 people eat 1 apple a second: that is all that is picked.
    expect(picking(r)).toBeCloseTo(1);
    expect(rates(r).apples).toBeCloseTo(0);
    const next = tick(r, 10);
    expect(next.stores.apples).toBeCloseTo(cap);
    expect(next.stores.apples).toBeLessThanOrEqual(cap);
  });

  it('picks no apple at the cap while bread feeds everyone', () => {
    const cap = storeCaps(createRealm(1)).apples;
    const r = grove(2, cap, 4, { stores: goods({ apples: cap, bread: 50 }) });
    expect(picking(r)).toBe(0);
  });

  it('picks only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).apples;
    // 30 people eat 7.5 apples a second, but with the store 0.4 short of its cap and bread out,
    // the room and the eaten apples are what is picked; with few eaters the room limits it.
    const r = staffed(village(4, { orchard: 1 }, { apples: cap - 0.4, grain: 1000 }), {
      orchardist: 2,
      herder: 0,
    });
    expect(tick(r, 1).stores.apples).toBeLessThanOrEqual(cap);
    expect(tick(r, 0.25).stores.apples).toBeLessThanOrEqual(cap);
    // A store already over its cap (a hostile save) is never picked into further.
    const over = { ...r, stores: { ...r.stores, apples: cap + 40 } };
    expect(rates(over).apples).toBeLessThanOrEqual(0);
  });

  it('a long run from just under the cap never goes over it nor below 0', () => {
    const cap = storeCaps(createRealm(1)).apples;
    let r = grove(2, cap - 5, 4);
    for (let i = 0; i < 400; i++) {
      r = tick(r, 0.25);
      expect(r.stores.apples).toBeGreaterThanOrEqual(0);
      expect(r.stores.apples).toBeLessThanOrEqual(cap + 1e-9);
    }
  });

  it('uses no other store: wood, ore and the other foods are untouched by the orchardists', () => {
    const r = grove(2, 0, 4);
    const a = rates(r);
    const b = rates({ ...r, jobs: { ...r.jobs, orchardist: 0 }, idle: r.idle + 2 });
    expect(a.wood).toBeCloseTo(b.wood);
    expect(a.ore).toBeCloseTo(b.ore);
    expect(a.stone).toBeCloseTo(b.stone);
    expect(a.hops).toBeCloseTo(b.hops);
  });
});

describe('eating (§3 Eating): bread first, then apples, then grain', () => {
  /** 10 people eat 5 food a second, with no one working so only the stores are eaten. */
  const feed = (stores: Partial<Realm['stores']>) =>
    village(10, { wheatFarm: 0 }, { grain: 0, ...stores });

  it('eats bread alone while the bread covers everyone: 1 bread a second feeds 10', () => {
    const e = eating(feed({ bread: 10, apples: 10, grain: 10 }));
    expect(e.bread).toBeCloseTo(1);
    expect(e.apples).toBe(0);
    expect(e.grain).toBe(0);
  });

  it('takes the rest from apples when the bread runs short, and grain only after the apples', () => {
    // 0.4 bread is 2 food; 1 apple is 2 food; the last 1 food is 1 grain.
    const e = eating(feed({ bread: 0.4, apples: 1, grain: 10 }));
    expect(e.bread).toBeCloseTo(0.4);
    expect(e.apples).toBeCloseTo(1);
    expect(e.grain).toBeCloseTo(1);
    // With plenty of apples the grain is not touched.
    const more = eating(feed({ bread: 0.4, apples: 50, grain: 10 }));
    expect(more.apples).toBeCloseTo(1.5);
    expect(more.grain).toBe(0);
  });

  it('eats apples before grain when there is no bread: 5 food is 2.5 apples', () => {
    const e = eating(feed({ apples: 50, grain: 50 }));
    expect(e).toEqual({ bread: 0, apples: 2.5, grain: 0 });
  });

  it('eats grain when the apples are out: 5 grain', () => {
    expect(eating(feed({ grain: 50 }))).toEqual({ bread: 0, apples: 0, grain: 5 });
  });

  it('counts the apples the orchardists pick that same second', () => {
    const r = staffed(feed({ grain: 50 }), { orchardist: 2 });
    // 2 apples a second (4 food) picked, the last 1 food from grain.
    const e = eating({ ...r, buildings: { ...r.buildings, orchard: 1 } });
    expect(e.apples).toBeCloseTo(2);
    expect(e.grain).toBeCloseTo(1);
  });

  it('does not eat flour or hops or ale: only the three foods', () => {
    const e = eating(feed({ flour: 100, hops: 100, ale: 100 }));
    expect(e).toEqual({ bread: 0, apples: 0, grain: 5 });
  });

  it('takes a part-second out of each store in turn: nothing is eaten twice or goes below 0', () => {
    // A quarter second: 1.25 food. 0.05 bread (0.25 food) and 0.1 apples (0.2 food) are all there is; grain makes up 0.8.
    const r = feed({ bread: 0.05, apples: 0.1, grain: 10 });
    const e = eating(r, 0.25);
    expect(e.bread).toBeCloseTo(0.2);
    expect(e.apples).toBeCloseTo(0.4);
    expect(e.grain).toBeCloseTo(3.2);
    const after = tick(r, 0.25).stores;
    expect(after.bread).toBeCloseTo(0);
    expect(after.apples).toBeCloseTo(0);
    expect(after.grain).toBeCloseTo(10 - 0.8);
  });

  it('eats the same food over a second however it is split into steps', () => {
    const r = feed({ bread: 0.3, apples: 0.7, grain: 10 });
    const whole = tick(r, 1).stores;
    let split = r;
    for (let i = 0; i < 4; i++) split = tick(split, 0.25);
    expect(split.stores.bread).toBeCloseTo(whole.bread);
    expect(split.stores.apples).toBeCloseTo(whole.apples);
    expect(split.stores.grain).toBeCloseTo(whole.grain);
    // 5 food in all: 0.3 bread (1.5), 0.7 apples (1.4) and 2.1 grain.
    expect(whole.bread).toBeCloseTo(0);
    expect(whole.apples).toBeCloseTo(0);
    expect(whole.grain).toBeCloseTo(10 - 2.1);
  });

  it('a zero step eats from the stores in order and poisons none', () => {
    const r = feed({ bread: 2, apples: 2, grain: 2 });
    expect(eating(r, 0).bread).toBeCloseTo(1);
    const same = tick(r, 0).stores;
    expect(same).toEqual(r.stores);
  });

  it('never takes a store below 0 over a long run', () => {
    let r = feed({ bread: 3, apples: 5, grain: 20 });
    for (let i = 0; i < 40; i++) {
      r = tick(r, 0.25);
      for (const k of ['bread', 'apples', 'grain'] as const)
        expect(r.stores[k]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('hunger and growth with apples (§4)', () => {
  it('is not starving while apples are in store, and hunger stays at 0', () => {
    const r = village(10, { wheatFarm: 0 }, { grain: 0, apples: 50 });
    expect(shortfall(r)).toBe(0);
    let t = r;
    for (let i = 0; i < 10; i++) t = tick(t, 1);
    expect(t.hunger).toBe(0);
    expect(population(t)).toBeGreaterThanOrEqual(10);
  });

  it('counts the apples the orchardists pick as food made, worth 2 each', () => {
    // 10 people need 5 food; 2 orchardists make 4 of it: the shortfall is 1 in 5.
    const r = staffed(village(10, { orchard: 1, wheatFarm: 0 }, { grain: 0 }), { orchardist: 2 });
    expect(shortfall(r)).toBeCloseTo(0.2);
    const full = staffed(village(8, { orchard: 1, wheatFarm: 0 }, { grain: 0 }), { orchardist: 2 });
    expect(shortfall(full)).toBe(0);
  });

  it('lets a realm grow on apples alone: grain plus bread plus apples over 5', () => {
    let r = village(10, { house: 20, wheatFarm: 0 }, { grain: 0, apples: 100 }, { mood: 60 });
    r = { ...r, growth: 0 };
    for (let i = 0; i < 12; i++) r = tick(r, 1);
    expect(population(r)).toBeGreaterThan(10);
    expect(PEOPLE.growthMinFood).toBe(5);
  });

  it('notes apples with the other food to tell whether food fell', () => {
    const r = village(10, { wheatFarm: 0 }, { grain: 5, bread: 3, apples: 4 });
    expect(r.foodBefore).toBe(12);
  });

  it('a realm with orchards and no grain stands where one without starves', () => {
    const fed = staffed(village(8, { orchard: 1, wheatFarm: 0 }, { grain: 0 }), { orchardist: 2 });
    const bare = village(8, { wheatFarm: 0 }, { grain: 0 });
    let a = fed;
    let b = bare;
    for (let i = 0; i < 60; i++) {
      a = tick(a, 1);
      b = tick(b, 1);
    }
    expect(population(a)).toBe(8);
    expect(population(b)).toBeLessThan(8);
  });
});

describe('Taverns and apples (§7)', () => {
  it('get their grain once apples feed the people: eating no grain leaves the grain store for the Tavern', () => {
    // 10 people eat 5 food. The store holds 0.6 grain, a Tavern's need; with apples to eat none of it is eaten.
    const apples = staffed(village(10, { tavern: 1 }, { grain: 0.6, apples: 50 }), { keeper: 1 });
    expect(decideTaverns(apples).tavernSupply.grain).toBe(1);
    const none = staffed(village(10, { tavern: 1 }, { grain: 0.6 }), { keeper: 1 });
    expect(decideTaverns(none).tavernSupply.grain).toBe(0);
  });
});

describe('variety of food lifts mood (§7)', () => {
  const stored = (s: Partial<Realm['stores']>) =>
    village(10, { house: 10, wheatFarm: 0 }, { grain: 0, ...s });
  const variety = (r: Realm) => moodTerms(r).find((t) => t.reason === 'variety')?.value ?? 0;

  it('gives nothing for one kind of food: bread alone, apples alone or grain alone', () => {
    expect(variety(stored({ bread: 10 }))).toBe(0);
    expect(variety(stored({ apples: 50 }))).toBe(0);
    expect(variety(stored({ grain: 50 }))).toBe(0);
  });

  it('gives +5 for two kinds and +10 for three', () => {
    // 5 food: 2 from 1 apple and 3 from grain.
    expect(variety(stored({ apples: 1, grain: 50 }))).toBe(5);
    // 2 from bread, 2 from apples, 1 from grain.
    expect(variety(stored({ bread: 0.4, apples: 1, grain: 50 }))).toBe(10);
    // Bread and grain is a variety too.
    expect(variety(stored({ bread: 0.4, grain: 50 }))).toBe(5);
  });

  it('lifts the target by exactly the term', () => {
    const one = stored({ apples: 50 });
    const two = stored({ apples: 1, grain: 50 });
    expect(moodTarget(one)).toBeCloseTo(50);
    expect(moodTarget(two)).toBeCloseTo(55);
  });

  it('does not count a food that is under a tenth of what is eaten', () => {
    // 0.05 apples is 0.1 of 5 food: 2%; the rest is grain.
    expect(variety(stored({ apples: 0.05, grain: 50 }))).toBe(0);
    // 0.25 apples is 0.5 food: exactly a tenth.
    expect(variety(stored({ apples: 0.25, grain: 50 }))).toBe(5);
  });

  it('is shown in the mood line when it is among the two biggest reasons', () => {
    const r = stored({ apples: 1, grain: 50 });
    expect(moodReasons(r)).toEqual(['variety']);
    expect(moodLine(r)).toBe('Mood 60, Content: variety');
    // Bread is the bigger reason when there is a lot of it; variety is still among the top two.
    const mixed = stored({ bread: 0.4, apples: 1, grain: 50 });
    expect(moodReasons(mixed)).toEqual(['variety', 'eating bread']);
    expect(moodLine(mixed)).toContain('variety');
  });

  it('has no term when nothing is eaten from more than one store', () => {
    expect(moodTerms(stored({ grain: 50 })).map((t) => t.reason)).toEqual([]);
  });
});

describe('the apples box (§14)', () => {
  it('shows once apples are in store or an Apple orchard stands, and not before', () => {
    const r = createRealm(1);
    const shown = (x: Realm) => storeBoxes(x).find((b) => b.good === 'apples')!.shown;
    expect(shown(r)).toBe(false);
    expect(shown({ ...r, stores: { ...r.stores, apples: 3 } })).toBe(true);
    expect(shown({ ...r, buildings: { ...r.buildings, orchard: 1 } })).toBe(true);
    expect(shownArms({ ...r, buildings: { ...r.buildings, orchard: 1 } })).toContain('apples');
    expect(shownArms(r)).not.toContain('apples');
  });
});

/**
 * Balance runs (§18). The claim they check is in docs/design.md §18: a realm with Apple orchards feeds more people per farmer.
 */
describe('a realm with Apple orchards feeds more people per farmer (§3, §4)', () => {
  const SEEDS = [1, 2, 3, 4, 5];

  it('needs far fewer farmers for the same people: 8 with 2 orchards and 2 with 4, against 14 for 36', () => {
    expect(farmersNeeded(village(36, { wheatFarm: 8 }))).toBe(14);
    expect(farmersNeeded(village(36, { wheatFarm: 8, orchard: 2 }))).toBe(8);
    expect(farmersNeeded(village(36, { wheatFarm: 8, orchard: 4 }))).toBe(2);
  });

  /**
   * 36 people in 7 Houses on 2 Wheat farms (6 farm places) for 24 s, the second before the first random event (§11),
   * which would otherwise pour grain into the plain realm. Mood is held at 60 and no petition waits, so the same people
   * work at the same speed in both realms: the claim is about food, not mood or luck.
   */
  function run(seed: number, orchard: number): Realm {
    const calm = [
      { id: 'festival', left: Infinity },
      { id: 'merchant', left: Infinity },
    ] as const;
    let r = village(
      36,
      { house: 7, wheatFarm: 2, orchard },
      { grain: 30 },
      { cards: [...calm] },
      seed,
    );
    const at = createRealm(seed).factions;
    for (let i = 0; i < 24 * 4; i++)
      r = { ...tick(r, 0.25), factions: at, petitions: [], mood: 60 };
    return r;
  }

  it.each(SEEDS)(
    'on seed %i, 2 orchards keep all 36 fed on the same 6 farmers; none lose people',
    (seed) => {
      const plain = run(seed, 0);
      const grove = run(seed, 2);
      expect(plain.jobs.farmer).toBe(6);
      expect(grove.jobs.farmer).toBe(6);
      expect(grove.jobs.orchardist).toBe(4);
      expect(population(grove)).toBe(36);
      expect(grove.hunger).toBeLessThan(PEOPLE.hungerPerLeaver);
      expect(population(plain)).toBeLessThan(36);
      expect(population(grove) / grove.jobs.farmer).toBeGreaterThan(
        population(plain) / plain.jobs.farmer,
      );
    },
  );

  /** 100 years of `grant-affordable`, with `orchards` Apple orchards ordered as soon as they can be paid for; the mean over the years of people per farmer. */
  function play(seed: number, orchards: number) {
    let r = createRealm(seed);
    let sum = 0;
    let years = 0;
    for (let s = 0; s < 100 * YEAR_SECONDS; s++) {
      let next = decide(r, 'grant-affordable');
      const have =
        next.buildings.orchard + next.queue.filter((o) => o.building === 'orchard').length;
      if (
        have < orchards &&
        canOrder(next, 'orchard') &&
        canAfford(next, orderCost(next, 'orchard'))
      )
        next = order(next, 'orchard');
      r = advance(next, 1).realm;
      expect(r.stores.apples).toBeGreaterThanOrEqual(0);
      expect(r.stores.apples).toBeLessThanOrEqual(storeCaps(r).apples + 1e-9);
      if (s % YEAR_SECONDS === 0 && r.jobs.farmer > 0) {
        sum += population(r) / r.jobs.farmer;
        years++;
      }
    }
    return { r, perFarmer: sum / years };
  }

  it.each(SEEDS)(
    'over 100 years on seed %i, 2 orchards feed more people per farmer, and cost the realm under a tenth of its people',
    (seed) => {
      const without = play(seed, 0);
      const withOrchards = play(seed, 2);
      expect(withOrchards.r.buildings.orchard).toBe(2);
      expect(withOrchards.perFarmer).toBeGreaterThan(without.perFarmer);
      expect(population(withOrchards.r)).toBeGreaterThanOrEqual(0.9 * population(without.r));
    },
  );
});
