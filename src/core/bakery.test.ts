import { describe, expect, it } from 'vitest';
import {
  BAKERY_COVERS,
  CONSTRUCTION_INFO,
  PETITIONABLE,
  PETITION_RULES,
  canOrder,
  createRealm,
  eating,
  everySecond,
  farmersNeeded,
  baking,
  grinding,
  loseOne,
  moodTarget,
  order,
  orderCost,
  orderWork,
  petitionView,
  petitionsEverySecond,
  places,
  population,
  rates,
  shortfall,
  storeCaps,
  tick,
  unmetNeeds,
  type Realm,
} from './realm.ts';
import { withoutBasic } from './basicPetitions.testing.ts';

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
 * everyone and no wood, so nothing is built and no one arrives.
 */
function village(
  people: number,
  buildings: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
  seed = 1,
): Realm {
  return withoutBasic(
    everySecond({
      ...createRealm(seed),
      idle: people,
      jobs: NOBODY,
      mood: 60,
      stores: goods({ grain: 100, ...stores }),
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

describe('the Bakery (§5)', () => {
  it('costs 60 wood and 40 work, is Industrial, has 1 baker place and needs a Mill', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.bakery;
    expect(info.name).toBe('Bakery');
    expect(info.category).toBe('industrial');
    expect(orderCost(r, 'bakery')).toEqual({ wood: 60 });
    expect(orderWork(r, 'bakery')).toBe(40);
    expect(info.needs).toEqual([{ building: 'mill', level: 1 }]);
    expect(places({ ...r, buildings: { ...r.buildings, bakery: 3 } }, 'baker')).toBe(3);
    expect(places(r, 'baker')).toBe(0);
  });

  it('can be ordered only once a Mill stands', () => {
    const r = village(10);
    expect(unmetNeeds(r, 'bakery')).toEqual([{ building: 'mill', level: 1 }]);
    expect(canOrder(r, 'bakery')).toBe(false);
    expect(canOrder(village(10, { mill: 1 }), 'bakery')).toBe(true);
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, { mill: 1 }, { wood: 200 });
    r = order(r, 'bakery', 1);
    expect(r.queue[0]).toMatchObject({ building: 'bakery', by: 'command' });
    for (let i = 0; i < 200 && r.buildings.bakery === 0; i++) r = tick(r, 1);
    expect(r.buildings.bakery).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain('The first Bakery opens: bakers turn flour into bread, the best food.');
    expect(lines).not.toContain('Built a Bakery.');
    // The second one is an ordinary building.
    r = order({ ...r, stores: goods({ grain: 100, wood: 200 }) }, 'bakery', 1);
    for (let i = 0; i < 200 && r.buildings.bakery === 1; i++) r = tick(r, 1);
    expect(r.buildings.bakery).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Bakery.');
    expect(r.chronicle.filter((c) => c.text.startsWith('The first Bakery opens'))).toHaveLength(1);
  });

  it('says "the first Bakery" for the first site even when it holds several', () => {
    let r = village(10, { mill: 1 }, { wood: 400 });
    r = order(r, 'bakery', 3);
    for (let i = 0; i < 400 && r.buildings.bakery === 0; i++) r = tick(r, 1);
    expect(r.buildings.bakery).toBe(3);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain('The first Bakery opens: bakers turn flour into bread, the best food.');
    expect(lines).not.toContain('Built 3 Bakeries.');
  });

  it('feeds 10 people each: 1 baker × 1 flour × 5 food ÷ 0.5 food a person', () => {
    expect(BAKERY_COVERS).toBe(10);
  });
});

describe('the Bakery petition (§8)', () => {
  const opens = (r: Realm) => PETITION_RULES.bakery!.shortage(r);
  const mill = (stores: Partial<Realm['stores']>) => village(40, { mill: 1 }, stores);

  it('is a petitionable building, listed after the Mill', () => {
    expect(PETITIONABLE.indexOf('bakery')).toBe(PETITIONABLE.indexOf('mill') + 1);
  });

  it('opens when flour is plentiful (30) and there is no bread', () => {
    expect(opens(mill({ flour: 29.9, bread: 0 }))).toBe(false);
    expect(opens(mill({ flour: 30, bread: 0 }))).toBe(true);
    expect(opens(mill({ flour: 30, bread: 0.99 }))).toBe(true);
  });

  it('waits for 40 people and for 10 of them to be uncovered by the Bakeries', () => {
    const at = (people: number, bakery = 0) =>
      village(people, { mill: 1, bakery }, { flour: 40, bread: 0 });
    expect(opens(at(39))).toBe(false);
    expect(opens(at(40))).toBe(true);
    expect(opens(at(40, 3))).toBe(true);
    expect(opens(at(40, 4))).toBe(false);
    expect(opens(at(50, 4))).toBe(true);
  });

  it('does not open while there is bread', () => {
    expect(opens(mill({ flour: 100, bread: 1 }))).toBe(false);
    expect(opens(mill({ flour: 100, bread: 50 }))).toBe(false);
  });

  it('opens through the once-a-second check once a Mill stands, and says what it gives', () => {
    const r = petitionsEverySecond(mill({ flour: 40 }));
    expect(r.petitions.map((p) => p.building)).toContain('bakery');
    expect(r.chronicle.map((c) => c.text)).toContain(
      'People petition for Bakery: 4 of 40 ask for it.',
    );
    expect(petitionView(r).find((p) => p.building === 'bakery')!.gives).toBe(
      'Bakers turn flour into bread, worth 5 food, for 10 people (1 baker place)',
    );
    // With no Mill there is no flour to bake and no petition, even with flour in store.
    expect(
      petitionsEverySecond(village(40, {}, { flour: 40 })).petitions.map((p) => p.building),
    ).not.toContain('bakery');
  });

  it('can come back for another Bakery when the bread runs out while flour piles up', () => {
    const r = mill({ flour: 40, bread: 10 });
    expect(opens(r)).toBe(false);
    const eaten = {
      ...r,
      buildings: { ...r.buildings, bakery: 1 },
      stores: { ...r.stores, bread: 0 },
    };
    expect(opens(eaten)).toBe(true);
    expect(petitionsEverySecond(eaten).petitions.map((p) => p.building)).toContain('bakery');
  });
});

describe('what bakers make (§3)', () => {
  /** 6 people, 1 Mill with a miller, 1 Bakery with a baker, plenty of grain and flour: 0.6 bread eaten a second. */
  const bakery = (stores: Partial<Realm['stores']> = {}, fields: Partial<Realm> = {}) =>
    staffed(
      village(
        6,
        { mill: 1, bakery: 1, wheatFarm: 8 },
        { grain: 100, flour: 50, ...stores },
        fields,
      ),
      { miller: 1, baker: 1 },
    );

  it('turns 1 flour into 1 bread per s each', () => {
    const r = bakery();
    expect(baking(r)).toBeCloseTo(1);
    const rt = rates(r, 1);
    // 6 people eat 3 food = 0.6 bread a second, so 0.4 a second is stored; the flour made less the flour baked.
    expect(rt.bread).toBeCloseTo(1 - 0.6);
    expect(rt.flour).toBeCloseTo(grinding(r) - 1);
    expect(rt.grain).toBeCloseTo(-grinding(r));
  });

  it('makes bread flour for flour, so the two stores move together', () => {
    const before = bakery({ flour: 50 }, {});
    const after = tick(before, 1);
    expect(before.stores.flour + grinding(before) - after.stores.flour).toBeCloseTo(1);
    expect(after.stores.bread - before.stores.bread).toBeCloseTo(0.4);
  });

  it('works at the mood work speed', () => {
    expect(baking(bakery({}, { mood: 40 }))).toBeCloseTo(0.85); // Unhappy
    expect(baking(bakery({}, { mood: 85 }))).toBeCloseTo(1.1); // Joyful
  });

  it('bakes only the flour that exists: the store plus what the millers grind that second', () => {
    // No miller, 0.4 flour in store: a whole second's baking is 0.4.
    const r = staffed(bakery({ flour: 0.4 }), { baker: 1 });
    expect(grinding(r)).toBe(0);
    expect(baking(r, 1)).toBeCloseTo(0.4);
    const next = tick(r, 1);
    expect(next.stores.flour).toBeCloseTo(0);
    expect(next.stores.bread).toBeCloseTo(0.4 - 0.4);
    // With no flour at all and no miller nothing is baked.
    expect(baking(staffed(bakery({ flour: 0 }), { baker: 1 }), 1)).toBe(0);
    // A miller's flour from that second's grain counts: 1.5 ground, 1 baked.
    expect(baking(bakery({ flour: 0 }), 1)).toBeCloseTo(1);
  });

  it('never drives flour or bread below zero over a long run', () => {
    let r = staffed(bakery({ flour: 5, grain: 20 }), { baker: 1 });
    for (let i = 0; i < 400; i++) {
      r = tick(r, 0.25);
      for (const k of ['grain', 'flour', 'bread'] as const) {
        expect(r.stores[k]).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(r.stores[k])).toBe(true);
      }
    }
  });

  it('stops at the bread cap: they bake only what people eat, so no bread is lost over it', () => {
    const cap = storeCaps(createRealm(1)).bread;
    const r = bakery({ bread: cap });
    // 6 people eat 0.6 bread a second.
    expect(baking(r)).toBeCloseTo(0.6);
    expect(rates(r, 1).bread).toBeCloseTo(0);
    const next = tick(r, 1);
    expect(next.stores.bread).toBeCloseTo(cap);
    // Flour that would be lost as bread over the cap is not used: only the 0.6 eaten is baked.
    expect(r.stores.flour + grinding(r) - next.stores.flour).toBeCloseTo(0.6);
  });

  it('bakes only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).bread;
    const r = bakery({ bread: cap - 0.5 });
    // Room for 0.5 and 0.6 eaten: 1.1 allowed, 1 is the baker's output.
    expect(baking(r, 1)).toBeCloseTo(1);
    const tight = bakery({ bread: cap - 0.2 });
    expect(baking(tight, 1)).toBeCloseTo(0.8);
    expect(tick(tight, 1).stores.bread).toBeLessThanOrEqual(cap);
  });

  it('is the same however a span is split into steps', () => {
    const whole = tick(bakery(), 1);
    let parts = bakery();
    for (let i = 0; i < 4; i++) parts = tick(parts, 0.25);
    for (const k of ['grain', 'flour', 'bread'] as const)
      expect(parts.stores[k]).toBeCloseTo(whole.stores[k]);
  });

  it('copes with a zero step', () => {
    const r = bakery();
    expect(rates(r, 0).bread).toBeCloseTo(0.4);
    expect(tick(r, 0).stores).toEqual(r.stores);
  });

  it('holds a tool after the millers: the first tools go to millers, then bakers', () => {
    const base = bakery();
    expect(baking({ ...base, stores: { ...base.stores, tools: 1 } })).toBeCloseTo(1); // the miller's
    expect(baking({ ...base, stores: { ...base.stores, tools: 2 } })).toBeCloseTo(1.5); // the baker's too
  });
});

describe('eating bread before grain (§3)', () => {
  it('eats the bread baked this second before any grain', () => {
    // 18 people eat 1.8 bread a second; 2 bakers bake 2.
    const r = staffed(village(18, { mill: 1, bakery: 2, house: 4 }, { grain: 100 }), {
      miller: 2,
      baker: 2,
    });
    expect(eating(r, 1).grain).toBeCloseTo(0);
    expect(eating(r, 1).bread).toBeCloseTo(1.8);
    expect(rates(r, 1).grain).toBeCloseTo(-grinding(r));
  });

  it('takes the part of a second bread does not cover from grain: 0.9 bread gives 4.5 of 9 food', () => {
    const r = village(18, {}, { grain: 100, bread: 0.9 });
    expect(eating(r, 1).bread).toBeCloseTo(0.9);
    expect(eating(r, 1).grain).toBeCloseTo(4.5);
  });

  it('eats exactly the food needed over a run of part-seconds, bread first and grain for the rest', () => {
    // 6 people eat 3 food a second; 0.25 bread (1.25 food) then grain, over 0.9 s in 9 steps of 0.1 s.
    let r = staffed(village(6, {}, { grain: 100, bread: 0.25 }), {});
    const start = r;
    for (let i = 0; i < 9; i++) r = tick(r, 0.1);
    expect(r.stores.bread).toBe(0);
    expect(start.stores.grain - r.stores.grain).toBeCloseTo(3 * 0.9 - 0.25 * 5);
  });

  it('eats bread in a step shorter than the second without touching the grain', () => {
    const r = staffed(village(6, {}, { grain: 100, bread: 5 }), {});
    const next = tick(r, 0.25);
    expect(next.stores.grain).toBeCloseTo(100);
    expect(next.stores.bread).toBeCloseTo(5 - 0.6 * 0.25);
  });

  it('lifts the food quality of mood while bread is eaten (§7)', () => {
    const bread = staffed(village(6, { mill: 1, bakery: 1, house: 3 }, { grain: 100, bread: 20 }), {
      miller: 1,
      baker: 1,
    });
    expect(moodTarget(bread)).toBeCloseTo(70);
    expect(moodTarget(village(6, { house: 3 }, { grain: 100, bread: 0 }))).toBeCloseTo(50);
  });
});

describe('starving with bakers (§4 Starvation)', () => {
  /** 20 people, no grain, bread or flour, with the given jobs and 2 Mills and 4 Bakeries. */
  const starving = (jobs: Partial<Realm['jobs']>) =>
    staffed(village(20, { mill: 2, bakery: 4 }, { grain: 0 }), jobs);

  it("counts the bakers' bread, worth 5 food, as food made", () => {
    // 6 farmers grow 9 grain/s = 9 food against 10 eaten: short by a tenth.
    expect(shortfall(starving({ farmer: 6 }))).toBeCloseTo(0.1);
    // 2 millers grind 3 of it and 2 bakers bake 2: 6 + 10 = 16 food, enough.
    expect(shortfall(starving({ farmer: 6, miller: 2, baker: 2 }))).toBe(0);
    // Flour is no food by itself: millers with no bakers add nothing, and take grain.
    expect(shortfall(starving({ farmer: 6, miller: 2 }))).toBeGreaterThan(0.1);
  });

  it('works the bakers at × (1 − s) like every job but farming', () => {
    // 2 farmers grow 3 grain/s; 1 miller grinds 1.5, 1 baker bakes 1: 1.5 + 5 = 6.5 food of the 10 eaten, s = 0.35.
    const r = starving({ farmer: 2, miller: 1, baker: 1 });
    expect(shortfall(r)).toBeCloseTo(0.35);
    expect(baking(r)).toBeCloseTo(0.65);
  });

  it('sends bakers away before millers and farmers', () => {
    const r = { ...starving({ farmer: 2, miller: 1, baker: 1 }), idle: 0 };
    const once = loseOne(r);
    expect(once.jobs.baker).toBe(0);
    expect(once.jobs.miller).toBe(1);
    const twice = loseOne(once);
    expect(twice.jobs.miller).toBe(0);
    expect(twice.jobs.farmer).toBe(2);
    expect(loseOne(twice).jobs.farmer).toBe(1);
  });
});

/**
 * Balance run (§18): 36 people in 7 Houses on 2 Wheat farms (6 farm places) for four minutes, on seeds 1 to 5,
 * with no Mill, with 2 Mills and no Bakery, and with 2 Mills and 4 Bakeries. Nothing to build. The claim it
 * checks is in docs/design.md §18.
 */
describe('a realm with Bakeries feeds more people per farmer (§3, §4)', () => {
  const SEEDS = [1, 2, 3, 4, 5];
  function run(seed: number, mill: number, bakery: number): Realm {
    // Two cards kept open for good, so no card, disaster or not, opens (§12): the claim is about food, not luck.
    const calm = [
      { id: 'festival', left: Infinity },
      { id: 'merchant', left: Infinity },
    ] as const;
    let r = village(
      36,
      { house: 7, wheatFarm: 2, mill, bakery },
      { grain: 30 },
      { cards: [...calm] },
      seed,
    );
    // No one answers a petition in this run, so a faction left waiting would strike (§8): keep them at work. The House
    // and camp petitions of this crowded, woodless realm are set aside too: the claim is about food, not mood.
    const at = createRealm(seed).factions;
    for (let i = 0; i < 240 * 4; i++) r = withoutBasic({ ...tick(r, 0.25), factions: at });
    return r;
  }
  /** People alive per farmer at work. */
  const perFarmer = (r: Realm) => population(r) / r.jobs.farmer;

  it('needs far fewer farmers for the same people: 3 against 14 for 36', () => {
    const plain = village(36, { house: 9, wheatFarm: 8 });
    const milled = village(36, { house: 9, wheatFarm: 8, mill: 2 });
    const baked = village(36, { house: 9, wheatFarm: 8, mill: 2, bakery: 4 });
    expect(farmersNeeded(plain)).toBe(14);
    // Flour is no food on its own: a Mill without a Bakery saves no farmers.
    expect(farmersNeeded(milled)).toBeGreaterThanOrEqual(farmersNeeded(plain));
    expect(farmersNeeded(baked)).toBe(3);
  });

  it.each(SEEDS)(
    'on seed %i, Bakeries feed 30 or more, and more per farmer than without',
    (seed) => {
      const plain = run(seed, 0, 0);
      const milled = run(seed, 2, 0);
      const baked = run(seed, 2, 4);
      expect(baked.jobs.farmer).toBe(6);
      expect(plain.jobs.farmer).toBe(6);
      expect(population(baked)).toBeGreaterThanOrEqual(30);
      expect(population(baked) - population(milled)).toBeGreaterThanOrEqual(5);
      expect(population(baked)).toBeGreaterThan(population(plain));
      expect(perFarmer(baked)).toBeGreaterThan(perFarmer(plain));
      expect(perFarmer(baked)).toBeGreaterThan(perFarmer(milled));
      // The baked realm is not starving: its farmers' grain is baked into bread.
      expect(baked.hunger).toBe(0);
      expect(shortfall(baked)).toBe(0);
    },
  );
});
