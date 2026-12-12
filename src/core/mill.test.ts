import { describe, expect, it } from 'vitest';
import {
  CONSTRUCTION_INFO,
  canOrder,
  createRealm,
  eating,
  everySecond,
  farmersNeeded,
  grant,
  grinding,
  loseOne,
  MILL_COVERS,
  millersNeeded,
  moodTarget,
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

const NOBODY = {
  farmer: 0,
  miller: 0,
  woodcutter: 0,
  miner: 0,
  smith: 0,
  keeper: 0,
  builder: 0,
  fletcher: 0,
  armourer: 0,
};

/**
 * A village of `people` with `mills` Mills, sorted into places, nothing for people to build:
 * no wood, no camp and housing for exactly everyone, so nothing is queued and no one arrives.
 */
function village(people: number, mills: number, fields: Partial<Realm> = {}): Realm {
  const base = createRealm(1);
  return everySecond({
    ...base,
    idle: people,
    jobs: NOBODY,
    mood: 60,
    stores: {
      grain: 100,
      flour: 0,
      wood: 0,
      ore: 0,
      tools: 0,
      gold: 0,
      spears: 0,
      bows: 0,
      crossbows: 0,
      halberds: 0,
      swords: 0,
      shields: 0,
      armour: 0,
    },
    buildings: {
      house: Math.floor(people / 5),
      wheatFarm: 8,
      camp: 0,
      mill: mills,
      mine: 0,
      blacksmith: 0,
      tavern: 0,
      barracks: 0,
      fletcher: 0,
      armory: 0,
    },
    ...fields,
  });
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

  it('needs at least 10 people the Mills do not cover: population − 18 × Mills ≥ 10', () => {
    expect(opens(village(27, 1))).toBe(false); // 9 uncovered
    expect(opens(village(28, 1))).toBe(true); // 10 uncovered
    expect(opens(village(45, 2))).toBe(false);
    expect(opens(village(46, 2))).toBe(true);
  });

  it('opens through the once-a-second check and says what it gives', () => {
    const r = petitionsEverySecond(village(20, 0));
    // The second just checked banks 1 s toward the next backer.
    expect(r.petitions).toEqual([{ building: 'mill', backers: 2, timer: 1 }]);
    expect(r.chronicle.map((c) => c.text)).toContain(
      'People petition for Mill: 2 of 20 ask for it.',
    );
    expect(petitionView(r)[0]!.gives).toBe('Millers make flour for 18 people (2 miller places)');
  });

  it('can come back when people outgrow the Mills', () => {
    let r = petitionsEverySecond(village(20, 0));
    r = grant(r, 'mill');
    expect(r.petitions).toEqual([]);
    expect(r.queue.map((o) => [o.building, o.by])).toContainEqual(['mill', 'petition']);
    // The Mill is built: 20 people are covered, no petition opens.
    r = { ...r, queue: [], buildings: { ...r.buildings, mill: 1 }, time: 100 };
    expect(petitionsEverySecond(r).petitions).toEqual([]);
    // People outgrow it.
    r = { ...r, idle: r.idle + 8 };
    expect(petitionsEverySecond(r).petitions.map((p) => p.building)).toEqual(['mill']);
  });

  it('falls away again once Mills cover the people', () => {
    let r = petitionsEverySecond(village(20, 0));
    r = { ...r, buildings: { ...r.buildings, mill: 1 } };
    for (let i = 0; i < 8; i++) r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.petitions).toEqual([]);
  });
});

describe('millers in the sort (§4 Jobs)', () => {
  it('has none with no Mill', () => {
    expect(village(30, 0).jobs.miller).toBe(0);
    expect(millersNeeded(village(30, 0))).toBe(4); // asked for, but there are no places
  });

  it('puts in as many as flour for everyone needs: ⌈population ÷ 6 ÷ 1.5⌉, up to the places', () => {
    expect(village(18, 1).jobs.miller).toBe(2);
    expect(village(10, 1).jobs.miller).toBe(2); // ⌈1.67 ÷ 1.5⌉
    expect(village(9, 2).jobs.miller).toBe(1); // ⌈1.5 ÷ 1.5⌉; the rest of the places stay empty
    expect(village(36, 2).jobs.miller).toBe(4);
    expect(village(36, 1).jobs.miller).toBe(2); // places limit it
    expect(village(60, 2).jobs.miller).toBe(4);
  });

  it('counts the mood work speed in the miller output', () => {
    // Unhappy works at × 0.85: 1.275 grain/s each, so 18 people (3 flour/s) need 3 millers.
    expect(millersNeeded(village(18, 3, { mood: 40 }))).toBe(3);
    expect(millersNeeded(village(18, 3, { mood: 60 }))).toBe(2);
  });

  it('takes millers before farmers, and farmers grow for the grain the millers grind', () => {
    // 2 Wheat farms hold 6 farmers.
    const r = village(36, 2, {
      buildings: {
        house: 7,
        wheatFarm: 2,
        camp: 0,
        mill: 2,
        mine: 0,
        blacksmith: 0,
        tavern: 0,
        barracks: 0,
        fletcher: 0,
        armory: 0,
      },
    });
    expect(r.jobs.miller).toBe(4);
    // 4 millers grind 6 grain/s into flour for all 36 (6 flour/s): 1.1 × 6 ÷ 1.5 → 5 farmers,
    // and the spare farm place takes one more (§4 Jobs step 6).
    expect(farmersNeeded(r)).toBe(5);
    expect(r.jobs.farmer).toBe(6);
    expect(peopleLine(r)).toBe('6 farmers, 4 millers, 26 idle');
  });

  it('says "1 miller" for one', () => {
    const r = village(9, 1, {
      buildings: {
        house: 2,
        wheatFarm: 1,
        camp: 0,
        mill: 1,
        mine: 0,
        blacksmith: 0,
        tavern: 0,
        barracks: 0,
        fletcher: 0,
        armory: 0,
      },
    });
    expect(peopleLine(r)).toBe('3 farmers, 1 miller, 5 idle');
  });

  it('derives the 18 people a Mill covers from its places and rates', () => {
    expect(MILL_COVERS).toBe(18);
  });

  it('puts the farmer first for a lone person, whatever the stores hold', () => {
    const lone = (grain: number, flour: number, mills: number) =>
      sortJobs(
        {
          ...village(1, mills),
          buildings: {
            house: 1,
            wheatFarm: 2,
            camp: 0,
            mill: mills,
            mine: 0,
            blacksmith: 0,
            tavern: 0,
            barracks: 0,
            fletcher: 0,
            armory: 0,
          },
          stores: {
            grain,
            flour,
            wood: 0,
            ore: 0,
            tools: 0,
            gold: 0,
            spears: 0,
            bows: 0,
            crossbows: 0,
            halberds: 0,
            swords: 0,
            shields: 0,
            armour: 0,
          },
        },
        false,
      );
    for (const [grain, flour] of [
      [0, 0],
      [10, 0],
      [0, 50],
      [300, 150],
    ] as const)
      expect(lone(grain, flour, 1).jobs).toMatchObject({ farmer: 1, miller: 0 });
    expect(lone(0, 0, 0).jobs).toMatchObject({ farmer: 1, miller: 0 });
  });

  it('takes only as many millers as the farmers can feed', () => {
    const sorted = (people: number, farms: number, mills: number, camps = 0) =>
      sortJobs(
        village(people, mills, {
          buildings: {
            house: 9,
            wheatFarm: farms,
            camp: camps,
            mill: mills,
            mine: 0,
            blacksmith: 0,
            tavern: 0,
            barracks: 0,
            fletcher: 0,
            armory: 0,
          },
        }),
        false,
      ).jobs;
    // 2 people: the farmer grows 1.5 grain/s, enough for 1 miller.
    expect(sorted(2, 2, 2)).toMatchObject({ farmer: 1, miller: 1 });
    // 36 people, 2 Mills, 1 Wheat farm (3 farmers grow 4.5 grain/s): 3 millers, not the 4 places.
    expect(sorted(36, 1, 2)).toMatchObject({ farmer: 3, miller: 3 });
    // 8 Wheat farms, 11 camps: 5 farmers feed all 4 millers, whatever the stores.
    expect(sorted(36, 8, 2, 11)).toMatchObject({ farmer: 10, miller: 4, woodcutter: 22 });
  });

  it('sorts 36 people, 8 Wheat farms, 11 camps and 2 Mills to 5 farmers and 4 millers by need', () => {
    for (const stores of [
      { grain: 0, flour: 0 },
      { grain: 300, flour: 150 },
      { grain: 0, flour: 400 },
    ]) {
      const r = village(36, 2, {
        buildings: {
          house: 9,
          wheatFarm: 8,
          camp: 11,
          mill: 2,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
        stores: {
          ...stores,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      });
      expect(r.jobs.miller).toBe(4);
      expect(farmersNeeded(r)).toBe(5);
      // 36 − 4 millers − 22 woodcutters leaves 10 for the Wheat farms (5 needed, the rest spare).
      expect(r.jobs).toMatchObject({ farmer: 10, miller: 4, woodcutter: 22 });
    }
  });

  it('gives the same sort at every grain and flour level', () => {
    const at = (grain: number, flour: number) =>
      village(36, 2, {
        buildings: {
          house: 9,
          wheatFarm: 1,
          camp: 0,
          mill: 2,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
        stores: {
          grain,
          flour,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      }).jobs;
    const first = at(0, 0);
    expect(first).toMatchObject({ farmer: 3, miller: 3 });
    for (const grain of [0, 1, 50, 300])
      for (const flour of [0, 50, 150, 400]) expect(at(grain, flour)).toEqual(first);
  });

  it('keeps millers steady every second, with no flapping, at any flour level', () => {
    for (const flour of [0, 50, 150, 400]) {
      let r = village(36, 2, {
        buildings: {
          house: 9,
          wheatFarm: 1,
          camp: 0,
          mill: 2,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
        stores: {
          grain: 0,
          flour,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      });
      const millers = new Set<number>();
      for (let sec = 0; sec < 60 && population(r) === 36; sec++) {
        for (let k = 0; k < 4; k++) r = tick(r, 0.25);
        millers.add(r.jobs.miller);
      }
      expect([...millers]).toEqual([3]);
    }
  });

  it('recovers a lone person with a Mill, empty stores and Wheat farms, instead of falling', () => {
    let r: Realm = {
      ...village(1, 1),
      buildings: {
        house: 1,
        wheatFarm: 2,
        camp: 0,
        mill: 1,
        mine: 0,
        blacksmith: 0,
        tavern: 0,
        barracks: 0,
        fletcher: 0,
        armory: 0,
      },
      stores: {
        grain: 0,
        flour: 0,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    };
    r = sortJobs(r, false);
    for (let i = 0; i < 4 * 24; i++) r = tick(r, 0.25);
    expect(population(r)).toBeGreaterThanOrEqual(1);
    expect(r.stores.grain + r.stores.flour).toBeGreaterThan(5);
  });

  it('is the same for the same realm', () => {
    expect(sortJobs(village(36, 2), false)).toEqual(sortJobs(village(36, 2), false));
  });

  it('sends millers away before farmers when people leave', () => {
    let r = staffed(village(10, 1), { farmer: 4, miller: 2, builder: 1, woodcutter: 1, miner: 1 });
    r = { ...r, idle: 1 };
    const order: string[] = [];
    while (population(r) > 0) {
      const before = r;
      r = loseOne(r);
      if (r.idle < before.idle) order.push('idle');
      for (const j of ['miner', 'woodcutter', 'builder', 'miller', 'farmer'] as const)
        if (r.jobs[j] < before.jobs[j]) order.push(j);
    }
    expect(order).toEqual([
      'idle',
      'miner',
      'woodcutter',
      'builder',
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
  /** 6 people, 2 of them millers, a lot of grain and some flour. */
  const mill = (fields: Partial<Realm> = {}) =>
    staffed(
      village(6, 1, {
        stores: {
          grain: 100,
          flour: 50,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
        buildings: {
          house: 2,
          wheatFarm: 8,
          camp: 0,
          mill: 1,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
        ...fields,
      }),
      { miller: 2 },
    );

  it('turns 1.5 grain into 1.5 flour per s each', () => {
    const r = rates(mill(), 1);
    // 3 flour/s made, 6 people eat 3 food = 1 flour/s; grain only goes into the mill.
    expect(r.flour).toBeCloseTo(3 - 1);
    expect(r.grain).toBeCloseTo(-3);
    expect(grinding(mill())).toBeCloseTo(3);
  });

  it('makes flour grain for grain, so the two stores move together', () => {
    const before = mill();
    const after = tick(before, 1);
    expect(before.stores.grain - after.stores.grain).toBeCloseTo(3);
    expect(after.stores.flour - before.stores.flour).toBeCloseTo(2);
  });

  it('works at the mood work speed', () => {
    expect(grinding(mill({ mood: 40 }))).toBeCloseTo(2 * 1.5 * 0.85); // Unhappy
    expect(grinding(mill({ mood: 85 }))).toBeCloseTo(2 * 1.5 * 1.1); // Joyful
  });

  it('stops when the grain runs out', () => {
    const r = mill({
      stores: {
        grain: 0,
        flour: 50,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
    expect(grinding(r)).toBe(0);
    expect(rates(r, 1).flour).toBeCloseTo(-1);
  });

  it('grinds only the grain there is within a step, never below zero', () => {
    const r = mill({
      stores: {
        grain: 1,
        flour: 50,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
    // A whole second would want 3 grain; 1 exists.
    expect(grinding(r, 1)).toBeCloseTo(1);
    const next = tick(r, 1);
    expect(next.stores.grain).toBeCloseTo(0);
    expect(next.stores.flour).toBeCloseTo(50 - 1 + 1);
    // And with farmers growing grain they grind that too, 1.5/s of it here.
    const grown = tick(staffed(r, { miller: 2, farmer: 1 }), 1);
    expect(grown.stores.grain).toBeGreaterThanOrEqual(0);
  });

  it('never drives grain or flour below zero over a long run', () => {
    let r = mill({
      stores: {
        grain: 20,
        flour: 0,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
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
      village(6, 1, {
        stores: {
          grain: 0,
          flour: 0,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      }),
      { miller: 2, farmer: 1 },
    );
    // One farmer grows 1.5/s, the millers grind all of it: 1.5 flour/s, 1 eaten.
    expect(grinding(r)).toBeCloseTo(1.5);
    expect(rates(r, 1).grain).toBeCloseTo(0);
    expect(rates(r, 1).flour).toBeCloseTo(0.5);
  });

  it('stops when flour is at its cap: they grind only what people eat', () => {
    const cap = storeCaps(createRealm(1)).flour;
    const r = mill({
      stores: {
        grain: 100,
        flour: cap,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
    expect(grinding(r)).toBeCloseTo(1); // 6 people eat 1 flour/s
    expect(rates(r, 1).flour).toBeCloseTo(0);
    const next = tick(r, 1);
    expect(next.stores.flour).toBeCloseTo(cap);
    // No grain is ground into flour that would be lost over the cap.
    expect(next.stores.grain).toBeCloseTo(99);
  });

  it('grinds only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).flour;
    const r = mill({
      stores: {
        grain: 100,
        flour: cap - 0.5,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
    // Room for 0.5 and 1 eaten: 1.5 flour/s over a second.
    expect(grinding(r, 1)).toBeCloseTo(1.5);
    expect(tick(r, 1).stores.flour).toBeCloseTo(cap);
  });

  it('copes with a zero step', () => {
    // The Mill goal (§10) is already reached, so a zero step changes nothing.
    const r = { ...mill(), goals: ['mill' as const] };
    expect(rates(r, 0).flour).toBeCloseTo(2);
    expect(tick(r, 0)).toEqual(r);
  });

  it('is eaten first: people eat flour made this second before grain', () => {
    const r = staffed(
      village(18, 1, {
        stores: {
          grain: 100,
          flour: 0,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      }),
      { miller: 2 },
    );
    // 18 people eat 3 flour/s; the 2 millers make exactly that, so no grain is eaten.
    expect(eating(r, 1).grain).toBeCloseTo(0);
    expect(eating(r, 1).flour).toBeCloseTo(3);
    expect(rates(r, 1).grain).toBeCloseTo(-3);
  });

  it('lifts the food quality of mood while flour is eaten (§7)', () => {
    // All the food is eaten as flour: 50 + 20.
    expect(moodTarget(mill())).toBeCloseTo(70);
    const bare = staffed(
      village(6, 0, {
        buildings: {
          house: 2,
          wheatFarm: 8,
          camp: 0,
          mill: 0,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
      }),
      {
        farmer: 2,
      },
    );
    expect(moodTarget(bare)).toBeCloseTo(50);
  });
});

describe('starving with millers (§4 Starvation)', () => {
  /** 20 people, stores empty, farmers and millers as given. */
  const starving = (jobs: Partial<Realm['jobs']>) =>
    staffed(
      village(20, 2, {
        stores: {
          grain: 0,
          flour: 0,
          wood: 0,
          ore: 0,
          tools: 0,
          gold: 0,
          spears: 0,
          bows: 0,
          crossbows: 0,
          halberds: 0,
          swords: 0,
          shields: 0,
          armour: 0,
        },
      }),
      jobs,
    );

  it("counts the millers' flour, worth 3 food, as food made", () => {
    // 6 farmers grow 9 grain/s = 9 food against 10 eaten: short by a tenth without millers.
    expect(shortfall(starving({ farmer: 6 }))).toBeCloseTo(0.1);
    // With 2 millers grinding 3 of it: 6 + 9 = 15 food, enough.
    expect(shortfall(starving({ farmer: 6, miller: 2 }))).toBe(0);
  });

  it('works the millers at × (1 − s) like every job but farming', () => {
    // 2 farmers grow 3 grain/s, 2 millers grind all 3: 9 food of the 10 eaten, s = 0.1.
    const r = starving({ farmer: 2, miller: 2 });
    expect(shortfall(r)).toBeCloseTo(0.1);
    expect(grinding(r)).toBeCloseTo(3 * 0.9);
  });

  it('makes flour at the penalised rate, and eats it', () => {
    const r = starving({ farmer: 2, miller: 2 });
    // 2.7 flour/s made and eaten at once (8.1 food); the other 1.9 food/s comes from grain.
    expect(rates(r, 1).flour).toBeCloseTo(0);
    expect(rates(r, 1).grain).toBeCloseTo(3 - 1.9 - 2.7);
  });

  it('sends millers away before farmers', () => {
    const r = { ...starving({ farmer: 2, miller: 2 }), idle: 0 };
    const once = loseOne(loseOne(r));
    expect(once.jobs.miller).toBe(0);
    expect(once.jobs.farmer).toBe(2);
  });
});

describe('a realm with enough Mills feeds the same people on fewer farmers (§4)', () => {
  /** Under 25 s, so no event (§11) lands in the run. 36 people in 7 Houses with `farms` Wheat farms and `mills` Mills, run for `seconds`; nothing to build. */
  function run(mills: number, farms: number, seconds: number): Realm {
    let r = village(36, mills, {
      buildings: {
        house: 7,
        wheatFarm: farms,
        camp: 0,
        mill: mills,
        mine: 0,
        blacksmith: 0,
        tavern: 0,
        barracks: 0,
        fletcher: 0,
        armory: 0,
      },
      stores: {
        grain: 30,
        flour: 0,
        wood: 0,
        ore: 0,
        tools: 0,
        gold: 0,
        spears: 0,
        bows: 0,
        crossbows: 0,
        halberds: 0,
        swords: 0,
        shields: 0,
        armour: 0,
      },
    });
    for (let i = 0; i < seconds * 4; i++) r = tick(r, 0.25);
    return r;
  }

  it('needs fewer farmers with Mills for the same people', () => {
    const none = village(36, 0);
    const milled = village(36, 2);
    expect(population(none)).toBe(population(milled));
    expect(farmersNeeded(none)).toBe(14); // 1.1 × 18 grain/s ÷ 1.5
    expect(farmersNeeded(milled)).toBe(5);
    expect(milled.jobs.miller).toBe(4);
    expect(farmersNeeded(milled) + milled.jobs.miller).toBeLessThan(farmersNeeded(none));
  });

  it('leaves more people for other work once farm places are not spare', () => {
    // 11 Woodcutter's camps give 22 places, so 14 farmers and 22 woodcutters take all 36 people.
    const place = (mills: number) =>
      village(36, mills, {
        buildings: {
          house: 7,
          wheatFarm: 8,
          camp: 11,
          mill: mills,
          mine: 0,
          blacksmith: 0,
          tavern: 0,
          barracks: 0,
          fletcher: 0,
          armory: 0,
        },
      });
    expect(place(0).jobs.farmer).toBe(14);
    expect(place(0).idle).toBe(0);
    const milled = place(2);
    // 4 millers and 22 woodcutters; farmers need only 5, and the spare people fill the Wheat farms.
    expect(milled.jobs.farmer).toBeLessThan(place(0).jobs.farmer);
    expect(milled.jobs.woodcutter).toBe(22);
  });

  it('feeds 36 people on 6 farmers with 2 Mills, where 6 farmers alone starve them', () => {
    // 2 Wheat farms hold 6 farmers: 9 grain/s against 18 eaten.
    const plain = run(0, 2, 24);
    expect(population(plain)).toBeLessThan(36);
    const milled = run(2, 2, 24);
    expect(milled.jobs.farmer).toBe(6);
    expect(milled.jobs.miller).toBe(4);
    expect(population(milled)).toBe(36);
    expect(milled.hunger).toBe(0);
    expect(shortfall(milled)).toBe(0);
    expect(milled.stores.grain).toBeGreaterThan(0);
    // The millers' flour is eaten as it is made: all 18 food a second as 6 flour.
    expect(eating(milled).flour).toBeCloseTo(6);
  });

  it('feeds the same people on fewer farmers than the plain realm needs, and lifts mood', () => {
    const none = run(0, 5, 24); // 15 places: the 14 farmers needed
    const milled = run(2, 2, 24); // 6 places
    expect(population(none)).toBe(36);
    expect(population(milled)).toBe(36);
    expect(milled.jobs.farmer).toBeLessThan(none.jobs.farmer);
    for (const r of [none, milled]) {
      expect(r.hunger).toBe(0);
      expect(r.stores.grain + r.stores.flour).toBeGreaterThan(5);
    }
    expect(milled.mood).toBeGreaterThan(none.mood);
  });
});
