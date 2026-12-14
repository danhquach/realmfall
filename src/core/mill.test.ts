import { describe, expect, it } from 'vitest';
import {
  BAKERY_COVERS,
  CONSTRUCTION_INFO,
  canOrder,
  createRealm,
  eating,
  everySecond,
  FLOUR_STOCK,
  FLOUR_SURPLUS,
  farmersNeeded,
  grinding,
  loseOne,
  MILL_COVERS,
  millersNeeded,
  order,
  orderCost,
  orderWork,
  PETITION_RULES,
  peopleLine,
  petitionsEverySecond,
  petitionView,
  places,
  population,
  rates,
  shortfall,
  sortJobs,
  storeCaps,
  tick,
  type Realm,
} from './realm.ts';
import { askedFor, withoutBasic } from './basicPetitions.testing.ts';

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
  return {
    grain: 0,
    flour: 0,
    bread: 0,
    wood: 0,
    ore: 0,
    stone: 0,
    hops: 0,
    ale: 0,
    apples: 0,
    horses: 0,
    tools: 0,
    gold: 0,
    spears: 0,
    bows: 0,
    crossbows: 0,
    halberds: 0,
    swords: 0,
    shields: 0,
    armour: 0,
    ...fields,
  };
}

/** The buildings of a plain village: only the ones given stand. */
function built(fields: Partial<Realm['buildings']> = {}): Realm['buildings'] {
  return {
    house: 0,
    wheatFarm: 0,
    camp: 0,
    mill: 0,
    bakery: 0,
    mine: 0,
    blacksmith: 0,
    quarry: 0,
    hopFarm: 0,
    horsePasture: 0,
    stable: 0,
    orchard: 0,
    brewery: 0,
    tavern: 0,
    chapel: 0,
    market: 0,
    well: 0,
    barracks: 0,
    fletcher: 0,
    armory: 0,
    ...fields,
  };
}

/**
 * A village of `people` with `mills` Mills and `bakeries` Bakeries, sorted into places, nothing for people
 * to build: no wood, no camp and housing for exactly everyone, so nothing is queued and no one arrives.
 */
function village(people: number, mills: number, fields: Partial<Realm> = {}, bakeries = 0): Realm {
  const base = createRealm(1);
  return withoutBasic(
    everySecond({
      ...base,
      idle: people,
      jobs: NOBODY,
      mood: 60,
      stores: goods({ grain: 100 }),
      buildings: built({
        house: Math.floor(people / 5),
        wheatFarm: 8,
        mill: mills,
        bakery: bakeries,
      }),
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

describe('the Mill (§5)', () => {
  it('costs 60 wood and 40 work, has 2 miller places and needs nothing', () => {
    const r = createRealm(1);
    expect(CONSTRUCTION_INFO.mill.name).toBe('Mill');
    expect(orderCost(r, 'mill')).toEqual({ wood: 60 });
    expect(orderWork(r, 'mill')).toBe(40);
    expect(canOrder(r, 'mill')).toBe(true);
    expect(places({ ...r, buildings: { ...r.buildings, mill: 3 } }, 'miller')).toBe(6);
    expect(places(r, 'miller')).toBe(0);
  });

  it('costs the same for every Mill, however many stand', () => {
    const r = village(20, 4);
    expect(orderCost(r, 'mill', 2)).toEqual({ wood: 120 });
    expect(orderWork(r, 'mill')).toBe(40);
  });

  it('can be ordered by the lord and is built like any building', () => {
    let r = { ...village(10, 0), stores: { ...createRealm(1).stores, wood: 100 } };
    r = order(r, 'mill');
    // The lord's command goes ahead of what the people plan for themselves (§6).
    expect(r.queue[0]).toMatchObject({ building: 'mill', by: 'command' });
    for (let i = 0; i < 120 && r.buildings.mill === 0; i++) r = tick(r, 1);
    expect(r.buildings.mill).toBe(1);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Mill.');
  });
});

describe('the Mill petition (§8)', () => {
  const opens = (r: Realm) => PETITION_RULES.mill!.shortage(r);

  it('opens at 20 people with no Mill, not at 19', () => {
    expect(opens(village(19, 0))).toBe(false);
    expect(opens(village(20, 0))).toBe(true);
  });

  it('needs at least 10 people the Mills do not cover: population − 30 × Mills ≥ 10', () => {
    expect(opens(village(39, 1))).toBe(false); // 9 uncovered
    expect(opens(village(40, 1))).toBe(true); // 10 uncovered
    expect(opens(village(69, 2))).toBe(false);
    expect(opens(village(70, 2))).toBe(true);
  });

  it('opens through the once-a-second check and says what it gives', () => {
    const r = petitionsEverySecond(village(20, 0));
    // The second just checked banks 1 s toward the next backer.
    expect(r.petitions.filter((p) => p.building === 'mill')).toEqual([
      { building: 'mill', backers: 2, timer: 1, waited: 1 },
    ]);
    expect(r.chronicle.map((c) => c.text)).toContain(
      'People petition for Mill: 2 of 20 ask for it.',
    );
    expect(petitionView(r).find((v) => v.building === 'mill')!.gives).toBe(
      "Millers grind flour for 30 people's bread (2 miller places)",
    );
  });

  it('can come back when people outgrow the Mills', () => {
    let r = petitionsEverySecond(village(20, 0));
    r = order(r, 'mill');
    expect(askedFor(r)).toEqual([]);
    expect(r.queue.map((o) => [o.building, o.by])).toContainEqual(['mill', 'command']);
    // The Mill is built: 20 people are covered, no petition opens.
    r = { ...r, queue: [], buildings: { ...r.buildings, mill: 1 }, time: 100 };
    expect(askedFor(petitionsEverySecond(r))).toEqual([]);
    // People outgrow it.
    r = { ...r, idle: r.idle + 20 };
    expect(askedFor(petitionsEverySecond(r))).toContain('mill');
  });

  it('falls away again once Mills cover the people', () => {
    let r = petitionsEverySecond(village(20, 0));
    r = { ...r, buildings: { ...r.buildings, mill: 1 } };
    for (let i = 0; i < 8; i++) r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(askedFor(r)).toEqual([]);
  });
});

describe('millers in the sort (§4 Jobs)', () => {
  it('has none with no Mill', () => {
    expect(village(30, 0).jobs.miller).toBe(0);
    expect(millersNeeded(village(30, 0))).toBe(0);
  });

  it('keeps one miller on the first flour stock while no Bakery stands', () => {
    expect(village(30, 1).jobs.miller).toBe(1);
    expect(village(30, 2).jobs.miller).toBe(1);
    expect(village(30, 1, {}, 1).jobs.miller).toBe(1); // a Bakery bakes 1 flour a second
  });

  it('puts in as many as the bakers need flour for: ⌈bread ÷ 1.5⌉, up to the places', () => {
    expect(village(18, 1, {}, 2).jobs.miller).toBe(2); // 1.8 bread a second ⌈1.8 ÷ 1.5⌉
    expect(village(10, 1, {}, 1).jobs.miller).toBe(1); // 1 bread a second
    expect(village(36, 2, {}, 4).jobs.miller).toBe(3); // 3.6 bread a second
    expect(village(36, 1, {}, 4).jobs.miller).toBe(2); // places limit it
    // 60 people need 6 bread a second but 4 Bakeries bake only 4: ⌈4 ÷ 1.5⌉.
    expect(village(60, 2, {}, 4).jobs.miller).toBe(3);
  });

  it('counts the mood work speed in the miller output', () => {
    // Unhappy works at × 0.85: 1.275 grain/s each and bakers bake 0.85 each. 42 people need 4.2 bread/s.
    expect(millersNeeded(village(42, 3, { mood: 40 }, 6))).toBe(4);
    expect(millersNeeded(village(42, 3, { mood: 60 }, 6))).toBe(3);
  });

  it('takes millers, then bakers, then farmers, and farmers grow for the grain the millers grind', () => {
    // 2 Wheat farms hold 6 farmers.
    const r = village(36, 2, { buildings: built({ house: 7, wheatFarm: 2, mill: 2, bakery: 4 }) });
    expect(r.jobs.miller).toBe(3);
    expect(r.jobs.baker).toBe(4);
    // 3.6 bread a second need 3.6 flour and 3.6 grain: 1.1 × 3.6 ÷ 1.5 → 3 farmers,
    // and the spare farm places take three more (§4 Jobs step 7).
    expect(farmersNeeded(r)).toBe(3);
    expect(r.jobs.farmer).toBe(6);
    expect(peopleLine(r)).toBe('6 farmers, 3 millers, 4 bakers, 23 idle');
  });

  it('says "1 miller" and "1 baker" for one each', () => {
    const r = village(9, 1, { buildings: built({ house: 2, wheatFarm: 1, mill: 1, bakery: 1 }) });
    expect(peopleLine(r)).toBe('3 farmers, 1 miller, 1 baker, 4 idle');
  });

  it('derives the 30 people a Mill covers and the 10 a Bakery feeds from places and rates', () => {
    expect(MILL_COVERS).toBe(30);
    expect(BAKERY_COVERS).toBe(10);
  });

  it('puts the farmer first for a lone person, whatever the stores hold', () => {
    const lone = (grain: number, flour: number, mills: number, bakeries: number) =>
      sortJobs(
        {
          ...village(1, mills),
          buildings: built({ house: 1, wheatFarm: 2, mill: mills, bakery: bakeries }),
          stores: goods({ grain, flour }),
        },
        false,
      );
    for (const [grain, flour] of [
      [0, 0],
      [10, 0],
      [0, 50],
      [300, 150],
    ] as const)
      expect(lone(grain, flour, 1, 1).jobs).toMatchObject({ farmer: 1, miller: 0, baker: 0 });
    expect(lone(0, 0, 0, 0).jobs).toMatchObject({ farmer: 1, miller: 0 });
  });

  it('takes only as many millers and bakers as the farmers can feed', () => {
    const sorted = (people: number, farms: number, mills: number, camps = 0, bakeries = 4) =>
      sortJobs(
        village(people, mills, {
          buildings: built({
            house: 9,
            wheatFarm: farms,
            camp: camps,
            mill: mills,
            bakery: bakeries,
          }),
        }),
        false,
      ).jobs;
    // 2 people: the farmer grows 1.5 grain/s; a miller and a baker would leave no one to farm.
    expect(sorted(2, 2, 2)).toMatchObject({ farmer: 2, miller: 0, baker: 0 });
    // 3 people: one farmer, one miller and one baker.
    expect(sorted(3, 2, 2)).toMatchObject({ farmer: 1, miller: 1, baker: 1 });
    // 36 people, 2 Mills, 1 Wheat farm (3 farmers grow 4.5 grain/s): 3 millers grind it all, 4 bakers bake.
    expect(sorted(36, 1, 2)).toMatchObject({ farmer: 3, miller: 3, baker: 4 });
    // 8 Wheat farms, 11 camps: 3 farmers feed all the millers and bakers, the rest fill farm places.
    expect(sorted(36, 8, 2, 11)).toMatchObject({ miller: 3, baker: 4, woodcutter: 22 });
  });

  it('gives the same sort at every grain, flour and bread level', () => {
    const at = (grain: number, flour: number, bread: number) =>
      village(36, 2, {
        buildings: built({ house: 9, wheatFarm: 1, mill: 2, bakery: 4 }),
        stores: goods({ grain, flour, bread }),
      }).jobs;
    const first = at(0, 0, 0);
    expect(first).toMatchObject({ farmer: 3, miller: 3, baker: 4 });
    for (const grain of [0, 1, 50, 300])
      for (const flour of [0, 50, 150, 400])
        for (const bread of [0, 5, 150]) expect(at(grain, flour, bread)).toEqual(first);
  });

  it('keeps millers and bakers steady every second, with no flapping, at any flour level', () => {
    for (const flour of [0, 50, 150, 400]) {
      let r = village(36, 2, {
        buildings: built({ house: 9, wheatFarm: 1, mill: 2, bakery: 4 }),
        stores: goods({ flour }),
      });
      const crews = new Set<string>();
      for (let sec = 0; sec < 60 && population(r) === 36; sec++) {
        for (let k = 0; k < 4; k++) r = tick(r, 0.25);
        crews.add(`${r.jobs.miller}/${r.jobs.baker}`);
      }
      expect([...crews]).toEqual(['3/4']);
    }
  });

  it('recovers a lone person with a Mill, empty stores and Wheat farms, instead of falling', () => {
    let r: Realm = {
      ...village(1, 1),
      buildings: built({ house: 1, wheatFarm: 2, mill: 1 }),
      stores: goods(),
    };
    r = sortJobs(r, false);
    for (let i = 0; i < 4 * 24; i++) r = tick(r, 0.25);
    expect(population(r)).toBeGreaterThanOrEqual(1);
    expect(r.stores.grain + r.stores.bread).toBeGreaterThan(5);
  });

  it('is the same for the same realm', () => {
    expect(sortJobs(village(36, 2), false)).toEqual(sortJobs(village(36, 2), false));
  });

  it('sends bakers and millers away before farmers when people leave', () => {
    let r = staffed(village(12, 1, {}, 1), {
      farmer: 4,
      miller: 2,
      baker: 1,
      builder: 1,
      woodcutter: 1,
      miner: 1,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
    });
    r = { ...r, idle: 1 };
    const order: string[] = [];
    while (population(r) > 0) {
      const before = r;
      r = loseOne(r);
      if (r.idle < before.idle) order.push('idle');
      for (const j of ['miner', 'woodcutter', 'builder', 'baker', 'miller', 'farmer'] as const)
        if (r.jobs[j] < before.jobs[j]) order.push(j);
    }
    expect(order).toEqual([
      'idle',
      'miner',
      'woodcutter',
      'builder',
      'baker',
      'miller',
      'miller',
      'farmer',
      'farmer',
      'farmer',
      'farmer',
    ]);
  });
});

describe('what millers make (§3)', () => {
  /** 18 people, 2 of them millers and 2 bakers, a lot of grain and some flour. */
  const mill = (fields: Partial<Realm> = {}) =>
    staffed(
      village(
        18,
        1,
        {
          stores: goods({ grain: 100, flour: 50 }),
          buildings: built({ house: 4, wheatFarm: 8, mill: 1, bakery: 2 }),
          ...fields,
        },
        2,
      ),
      { miller: 2, baker: 2 },
    );

  it('turns 1.5 grain into 1.5 flour per s each', () => {
    const r = rates(mill(), 1);
    // 3 flour/s made, 18 people eat 9 food = 1.8 bread a second, baked from 1.8 flour; grain only goes into the mill.
    expect(r.flour).toBeCloseTo(3 - 2);
    expect(r.grain).toBeCloseTo(-3);
    expect(grinding(mill())).toBeCloseTo(3);
  });

  it('makes flour grain for grain, so the two stores move together', () => {
    const before = mill();
    const after = tick(before, 1);
    expect(before.stores.grain - after.stores.grain).toBeCloseTo(3);
    expect(after.stores.flour - before.stores.flour).toBeCloseTo(3 - 2);
  });

  it('works at the mood work speed', () => {
    expect(grinding(mill({ mood: 40 }))).toBeCloseTo(2 * 1.5 * 0.85); // Unhappy
    expect(grinding(mill({ mood: 85 }))).toBeCloseTo(2 * 1.5 * 1.1); // Joyful
  });

  it('stops when the grain runs out', () => {
    const r = mill({ stores: goods({ grain: 0, flour: 50 }) });
    expect(grinding(r)).toBe(0);
    // The bakers go on with the flour in store: 2 a second.
    expect(rates(r, 1).flour).toBeCloseTo(-2);
  });

  it('grinds only the grain there is within a step, never below zero', () => {
    const r = mill({ stores: goods({ grain: 1, flour: 50 }) });
    // A whole second would want 3 grain; 1 exists.
    expect(grinding(r, 1)).toBeCloseTo(1);
    const next = tick(r, 1);
    expect(next.stores.grain).toBeCloseTo(0);
    expect(next.stores.flour).toBeCloseTo(50 - 2 + 1);
    // And with farmers growing grain they grind that too, 1.5/s of it here.
    const grown = tick(staffed(r, { miller: 2, baker: 2, farmer: 1 }), 1);
    expect(grown.stores.grain).toBeGreaterThanOrEqual(0);
  });

  it('never drives grain or flour below zero over a long run', () => {
    let r = mill({ stores: goods({ grain: 20 }) });
    for (let i = 0; i < 400; i++) {
      r = tick(r, 0.25);
      expect(r.stores.grain).toBeGreaterThanOrEqual(0);
      expect(r.stores.flour).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(r.stores.grain + r.stores.flour)).toBe(true);
    }
  });

  it('is the same however a span is split into steps', () => {
    const whole = tick(mill(), 1);
    let parts = mill();
    for (let i = 0; i < 4; i++) parts = tick(parts, 0.25);
    expect(parts.stores.grain).toBeCloseTo(whole.stores.grain);
    expect(parts.stores.flour).toBeCloseTo(whole.stores.flour);
  });

  it('makes flour from grain that arrives within the step when the store is empty', () => {
    const r = staffed(
      village(
        6,
        1,
        { stores: goods(), buildings: built({ house: 1, wheatFarm: 8, mill: 1, bakery: 1 }) },
        1,
      ),
      { miller: 1, baker: 1, farmer: 1 },
    );
    // One farmer grows 1.5/s, the miller grinds all of it: 1.5 flour/s, the baker bakes 1 and 0.6 bread is eaten.
    expect(grinding(r)).toBeCloseTo(1.5);
    expect(rates(r, 1).grain).toBeCloseTo(0);
    expect(rates(r, 1).flour).toBeCloseTo(0.5);
    expect(rates(r, 1).bread).toBeCloseTo(0.4);
  });

  it('stops when flour is at its cap: they grind only what the bakers bake', () => {
    const cap = storeCaps(createRealm(1)).flour;
    const r = mill({ stores: goods({ grain: 100, flour: cap }) });
    // 18 people need 1.8 bread a second, so 1.8 flour.
    expect(grinding(r)).toBeCloseTo(1.8);
    const next = tick(r, 1);
    expect(next.stores.flour).toBeLessThanOrEqual(cap);
    // No grain is ground into flour that would be lost over the cap.
    expect(next.stores.grain).toBeCloseTo(100 - 1.8);
  });

  it('grinds only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).flour;
    const r = mill({ stores: goods({ grain: 100, flour: cap - 0.5 }) });
    // Room for 0.5 and 1.8 baked: 2.3 flour/s over a second.
    expect(grinding(r, 1)).toBeCloseTo(2.3);
    expect(tick(r, 1).stores.flour).toBeLessThanOrEqual(cap);
  });

  it('copes with a zero step', () => {
    // The Mill goal (§10) is already reached, so a zero step changes nothing.
    const r = { ...mill(), goals: ['mill' as const] };
    expect(rates(r, 0).flour).toBeCloseTo(1);
    expect(tick(r, 0)).toEqual(r);
  });

  it('grinds only a first stock of flour while no Bakery stands', () => {
    const r = staffed(village(10, 1, { stores: goods({ grain: 200 }) }), { miller: 1 });
    expect(FLOUR_STOCK).toBe(30);
    expect(grinding(r, 1)).toBeCloseTo(1.5);
    expect(grinding({ ...r, stores: goods({ grain: 200, flour: 29.5 }) }, 1)).toBeCloseTo(0.5);
    expect(grinding({ ...r, stores: goods({ grain: 200, flour: FLOUR_STOCK }) }, 1)).toBe(0);
    // With a Bakery standing the cap is the Storehouse's.
    const baked = { ...r, buildings: { ...r.buildings, bakery: 1 } };
    expect(
      grinding({ ...baked, stores: goods({ grain: 100, flour: FLOUR_STOCK }) }, 1),
    ).toBeCloseTo(1.5);
  });

  it('grinds only grain above half the grain cap while no Bakery stands: a grain-limited realm grinds none', () => {
    const r = staffed(village(10, 1), { miller: 1 });
    expect(FLOUR_SURPLUS).toBe(0.5);
    const cap = storeCaps(r).grain;
    // At or under half the cap nothing is ground, so no grain goes to flour that no one can eat.
    for (const grain of [0, 100, cap * FLOUR_SURPLUS]) {
      const poor = { ...r, stores: goods({ grain }) };
      expect(grinding(poor, 1)).toBe(0);
      expect(tick(poor, 1).stores.flour).toBe(0);
    }
    // Over it, only the surplus is ground: 0.5 grain over the line is 0.5 flour in a second.
    const over = { ...r, stores: goods({ grain: cap * FLOUR_SURPLUS + 0.5 }) };
    expect(grinding(over, 1)).toBeCloseTo(0.5);
    // With a Bakery standing the rule is gone.
    const baked = { ...r, buildings: { ...r.buildings, bakery: 1 }, stores: goods({ grain: 100 }) };
    expect(grinding(baked, 1)).toBeCloseTo(1.5);
  });

  it('puts one spare person at the Mill while no Bakery stands, and takes no one off food', () => {
    // 20 people on 8 farm places: the farmers needed (4) are sorted first; the seed miller is a spare.
    const r = village(20, 1, { stores: goods({ grain: 100 }) });
    expect(r.jobs.miller).toBe(1);
    expect(r.jobs.farmer).toBeGreaterThanOrEqual(farmersNeeded(r));
    // No spare person, no seed miller: 2 people need their grain farmed.
    expect(village(2, 1).jobs.miller + village(2, 1).jobs.farmer).toBeLessThanOrEqual(2);
    expect(village(2, 1).jobs.farmer).toBe(1);
    // With a Bakery standing the seed rule is off.
    expect(village(20, 1, {}, 1).jobs.miller).toBe(millersNeeded(village(20, 1, {}, 1)));
  });

  it('lets the Bakery petition open once surplus grain has made 30 flour, and costs no growth before', () => {
    let r = staffed(village(40, 1, { stores: goods({ grain: 200 }) }), { miller: 1 });
    r = { ...r, jobs: { ...r.jobs, farmer: 8 }, idle: 40 - 9 };
    expect(askedFor(petitionsEverySecond(r))).not.toContain('bakery');
    for (let i = 0; i < 40; i++) r = tick(r, 1);
    expect(r.stores.flour).toBeCloseTo(FLOUR_STOCK);
    expect(askedFor(petitionsEverySecond(r))).toContain('bakery');
    // The same village short of grain never makes the flour: it grinds nothing, and loses no food to it.
    let poor = staffed(village(40, 1, { stores: goods({ grain: 100 }) }), { miller: 1 });
    poor = { ...poor, jobs: { ...poor.jobs, farmer: 8 }, idle: 40 - 9 };
    expect(tick(poor, 1).stores.flour).toBe(0);
  });

  it('is not eaten: flour is no food on its own', () => {
    // 18 people with 100 flour and no grain, bread or bakers eat nothing from it and start to starve.
    const r = staffed(village(18, 1, { stores: goods({ flour: 100 }) }), { miller: 2 });
    expect(eating(r, 1)).toEqual({ grain: 9, apples: 0, bread: 0 });
    expect(shortfall(r)).toBeCloseTo(1);
  });
});
