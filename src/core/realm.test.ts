import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  STOREHOUSE,
  STOREHOUSE_MAX,
  UPGRADE_MAX,
  BUILD_MAX,
  atMax,
  construct,
  upgradeBonus,
  assign,
  awaySummary,
  built,
  buildRate,
  cancelOrder,
  canOrder,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  needText,
  order,
  orderCost,
  orderWork,
  QUEUE_MAX,
  queueView,
  timeLeft,
  unmetNeeds,
  EVENT,
  EVENTS,
  applyEvent,
  eventRng,
  possibleEvents,
  randomEvent,
  canAfford,
  CHRONICLE_KINDS,
  CHRONICLE_MAX,
  chronicleView,
  createRealm,
  eating,
  FOOD_VALUE,
  housingCap,
  pay,
  population,
  rates,
  shortfall,
  storeCaps,
  storehouseLevel,
  tick,
  unassign,
  YEAR_SECONDS,
  MILESTONES,
  milestoneProgress,
  nextGoal,
  reachMilestones,
  type Building,
  type Realm,
} from './realm.ts';

/**
 * `realm` with every queued order finished, through tick() so the real
 * completion path runs: every order's work is marked done, then one tiny step
 * with at least one builder (and a little food, so no one starves) finishes
 * them in turn. Builders and stores are then put back as they were; finishing
 * an order never touches the stores.
 */
const finishAll = (realm: Realm): Realm => {
  const ready = {
    ...realm,
    queue: realm.queue.map((o) => ({ ...o, done: o.work })),
    jobs: { ...realm.jobs, builder: Math.max(1, realm.jobs.builder) },
    stores: { ...realm.stores, grain: 1 },
  };
  const done = tick(ready, 0.001);
  return { ...done, stores: realm.stores, jobs: { ...done.jobs, builder: realm.jobs.builder } };
};

/** The Chronicle's texts, oldest first. */
const lines = (r: Realm) => r.chronicle.map((c) => c.text);

/**
 * Runs `seconds` of 0.25 s ticks with the clock rewound before each, so no
 * year or event (§11) lands: for tests of the economy alone.
 */
const untimed = (realm: Realm, seconds: number): Realm => {
  for (let t = 0; t < seconds; t += 0.25) realm = tick({ ...realm, time: 0 }, 0.25);
  return realm;
};

describe('rates', () => {
  it('opens with a thin +1.0 grain/s surplus (design §3)', () => {
    const r = rates(createRealm(1));
    expect(r.grain).toBeCloseTo(1.0);
    expect(r.wood).toBeCloseTo(1.6);
    expect(r.ore).toBe(0);
  });

  it('idle peasants eat but add no output', () => {
    const base = rates(createRealm(1));
    const realm = createRealm(1);
    realm.idle += 2;
    const r = rates(realm);
    expect(r.grain).toBeCloseTo(base.grain - 1);
    expect(r.wood).toBeCloseTo(base.wood);
  });
});

describe('goods and eating (design §3)', () => {
  /** `people` idle people with `grain` and `flour` in store and no one working. */
  const mouths = (people: number, grain: number, flour: number): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      idle: people,
      jobs: { farmer: 0, woodcutter: 0, miner: 0, builder: 0 },
      stores: { ...realm.stores, grain, flour },
    };
  };

  it('has the five goods, flour worth 3 food and grain 1', () => {
    expect(RESOURCES).toEqual(['grain', 'flour', 'wood', 'ore', 'tools']);
    expect(FOOD_VALUE).toEqual({ grain: 1, flour: 3 });
  });

  it('eats flour first: 6 people eat 1 flour/s and no grain', () => {
    expect(eating(mouths(6, 100, 50))).toEqual({ flour: 1, grain: 0 });
    const r = rates(mouths(6, 100, 50));
    expect(r.flour).toBeCloseTo(-1);
    expect(r.grain).toBeCloseTo(0);
  });

  it('eats grain once flour runs out: 6 people eat 3 grain/s', () => {
    expect(eating(mouths(6, 100, 0))).toEqual({ flour: 0, grain: 3 });
  });

  it('takes the rest from grain in a second where flour covers part of the need', () => {
    // 6 people need 3 food/s; 0.5 flour gives 1.5 of it and grain the other 1.5.
    const e = eating(mouths(6, 100, 0.5));
    expect(e.flour).toBeCloseTo(0.5);
    expect(e.grain).toBeCloseTo(1.5);
    // In a 0.25 s step 0.5 flour covers the whole step (0.25 flour at 1 flour/s).
    const step = eating(mouths(6, 100, 0.5), 0.25);
    expect(step.flour).toBeCloseTo(1);
    expect(step.grain).toBeCloseTo(0);
    // 0.1 flour gives 0.3 of the step's 0.75 food; grain gives the other 0.45.
    const after = tick(mouths(6, 100, 0.1), 0.25);
    expect(after.stores.flour).toBe(0);
    expect(after.stores.grain).toBeCloseTo(100 - (0.75 - 0.3));
  });

  it('eats exactly the food needed when flour runs out mid-step', () => {
    // 6 people need 0.75 food in a 0.25 s step; 0.05 flour (0.15 food) covers part, grain the rest.
    const realm = {
      ...mouths(4, 10, 0.05),
      jobs: { farmer: 2, woodcutter: 0, miner: 0, builder: 0 },
    };
    const after = tick(realm, 0.25);
    const eaten =
      (realm.stores.flour - after.stores.flour) * FOOD_VALUE.flour +
      (realm.stores.grain + 2 * 1.5 * 0.25 - after.stores.grain) * FOOD_VALUE.grain;
    expect(after.stores.flour).toBe(0);
    expect(eaten).toBeCloseTo(6 * 0.5 * 0.25);
  });

  it('a zero step does not poison the stores', () => {
    expect(eating(mouths(6, 100, 0), 0)).toEqual({ flour: 0, grain: 3 });
    expect(tick(mouths(6, 100, 0), 0).stores).toEqual(mouths(6, 100, 0).stores);
  });

  it('is not starving while either grain or flour is left', () => {
    expect(shortfall(mouths(6, 0, 1))).toBe(0);
    expect(shortfall(mouths(6, 1, 0))).toBe(0);
    expect(shortfall(mouths(6, 0, 0))).toBe(1);
  });

  it('grows on grain plus flour over 5', () => {
    // 3 grain + 3 flour = 6 > 5: one person arrives after 4 s.
    const realm = { ...mouths(6, 3, 3), growth: 3.9 };
    expect(population(tick(realm, 0.25))).toBe(7);
    const short = { ...mouths(6, 2.5, 2.5), growth: 3.9 };
    expect(population(tick(short, 0.25))).toBe(6);
  });

  it('resets hunger on flour alone', () => {
    const hungry = { ...mouths(6, 0, 0), hunger: 3 };
    expect(tick({ ...hungry, stores: { ...hungry.stores, flour: 10 } }, 0.25).hunger).toBe(0);
  });

  it('caps every good at the Storehouse level, losing the rest', () => {
    const realm = mouths(0, 0, 0);
    const full = {
      ...realm,
      idle: 1,
      stores: { grain: 1e6, flour: 1e6, wood: 1e6, ore: 1e6, tools: 1e6 },
    };
    expect(tick(full, 0.25).stores).toEqual(storeCaps(full));
    expect(storeCaps(full)).toEqual({ grain: 300, flour: 150, wood: 200, ore: 100, tools: 30 });
  });
});

describe('tick', () => {
  it('integrates rates over dt', () => {
    const next = tick(createRealm(1), 10);
    expect(next.stores.grain).toBeCloseTo(110);
    expect(next.stores.wood).toBeCloseTo(76);
  });

  it('never drives a store below zero', () => {
    // One big step, ending before the first event at 25 s.
    const realm = {
      ...createRealm(1),
      idle: 10,
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 1 },
    };
    const next = tick(realm, EVENT.every - 1);
    expect(next.stores.grain).toBe(0);
  });

  it('does not mutate its input', () => {
    const realm = createRealm(1);
    const before = structuredClone(realm);
    tick(realm, 5);
    expect(realm).toEqual(before);
  });
});

describe('createRealm', () => {
  it('holds the Phase 1 state, starting empty (design §3)', () => {
    const realm = createRealm(7);
    expect(realm.seed).toBe(7);
    expect(realm.name).toBe('Hearthmoor');
    expect(realm.time).toBe(0);
    expect(realm.year).toBe(1);
    expect(realm.buildings).toEqual({ hut: 0, hutLevel: 1 });
    expect(realm.storehouse).toBe(0);
    expect(realm.queue).toEqual([]);
    expect(realm.stores).toEqual({ grain: 100, flour: 0, wood: 60, ore: 0, tools: 0 });
    expect(realm.milestones).toEqual([]);
    expect(realm.chronicle).toEqual([]);
  });

  it('starts with 3 idle peasants and 1 builder (design §3)', () => {
    const realm = createRealm(7);
    expect(realm.idle).toBe(3);
    expect(realm.jobs).toEqual({ farmer: 4, woodcutter: 2, miner: 0, builder: 1 });
  });

  it('has none of the parked systems', () => {
    const keys = Object.keys(createRealm(7));
    for (const parked of [
      'soldiers',
      'rivals',
      'traits',
      'slots',
      'offers',
      'challenge',
      'trader',
      'desertion',
      'annexedHousing',
    ])
      expect(keys).not.toContain(parked);
    expect(Object.keys(createRealm(7).stores)).toEqual(['grain', 'flour', 'wood', 'ore', 'tools']);
  });

  it('stores the seed as an unsigned 32-bit integer', () => {
    expect(createRealm(-1).seed).toBe(0xffffffff);
    expect(createRealm(2 ** 32 + 5).seed).toBe(5);
  });

  it('returns independent realms', () => {
    const a = createRealm(1);
    a.queue.push({ building: 'hut', count: 1, cost: {}, work: 1, done: 0 });
    a.stores.grain = 0;
    expect(createRealm(1).queue).toEqual([]);
    expect(createRealm(1).stores.grain).toBe(100);
  });
});

describe('tick purity and time', () => {
  // tick rolls no dice yet; this guards determinism once systems draw from the seed.
  it('is deterministic for a given seed', () => {
    let a = createRealm(42);
    let b = createRealm(42);
    for (let i = 0; i < 500; i++) {
      a = tick(a, 0.25);
      b = tick(b, 0.25);
    }
    expect(a).toEqual(b);
  });

  it('leaves a populated input untouched', () => {
    const realm = {
      ...createRealm(3),
      milestones: ['people' as const],
      chronicle: [{ year: 1, kind: 'events' as const, text: 'A reign begins.' }],
    };
    const before = structuredClone(realm);
    tick(realm, 0.25);
    expect(realm).toEqual(before);
  });

  it.each([Infinity, -Infinity, NaN])('returns the realm unchanged for a %s step', (dt) => {
    const realm = createRealm(3);
    expect(tick(realm, dt)).toBe(realm);
  });

  it('1 000 ticks of 0.25 s equal 250 s of game time', () => {
    // A full house (15 of 15) rules out growth, so rates stay fixed and one big step must match.
    const full = {
      ...createRealm(1),
      jobs: { farmer: 9, woodcutter: 2, miner: 0, builder: 1 },
    };
    let realm = full;
    for (let i = 0; i < 1000; i++) realm = tick(realm, 0.25);
    expect(realm.time).toBeCloseTo(250, 9);
    const once = tick(full, 250);
    for (const k of RESOURCES) expect(realm.stores[k]).toBeCloseTo(once.stores[k], 6);
  });
});

describe('assign / unassign (design §4)', () => {
  it('moves idle peasants into a job and back', () => {
    let realm = assign(createRealm(1), 'miner', 2);
    expect(realm.idle).toBe(1);
    expect(realm.jobs.miner).toBe(2);
    realm = unassign(realm, 'miner', 1);
    expect(realm.idle).toBe(2);
    expect(realm.jobs.miner).toBe(1);
  });

  it('defaults to one peasant', () => {
    const realm = assign(createRealm(1), 'farmer');
    expect(realm.idle).toBe(2);
    expect(realm.jobs.farmer).toBe(5);
  });

  it('cannot assign more than the idle pool', () => {
    const realm = assign(createRealm(1), 'woodcutter', 99);
    expect(realm.idle).toBe(0);
    expect(realm.jobs.woodcutter).toBe(5);
    expect(assign(realm, 'farmer', 1)).toBe(realm);
  });

  it('cannot unassign more than the job holds', () => {
    const realm = unassign(createRealm(1), 'woodcutter', 99);
    expect(realm.idle).toBe(5);
    expect(realm.jobs.woodcutter).toBe(0);
    expect(unassign(realm, 'woodcutter', 1)).toBe(realm);
    expect(unassign(realm, 'miner', 1)).toBe(realm);
  });

  it('moves builders like any other job', () => {
    const realm = assign(createRealm(1), 'builder', 2);
    expect(realm.jobs.builder).toBe(3);
    expect(unassign(realm, 'builder', 3).idle).toBe(4);
  });

  it('keeps population constant', () => {
    const start = createRealm(1);
    let realm = start;
    realm = assign(realm, 'miner', 2);
    realm = unassign(realm, 'farmer', 3);
    realm = assign(realm, 'woodcutter', 4);
    expect(population(realm)).toBe(population(start));
  });

  it.each([0, -3, 0.5, NaN, Infinity, -Infinity])('treats a count of %s as a no-op', (n) => {
    const realm = createRealm(1);
    expect(assign(realm, 'farmer', n)).toBe(realm);
    expect(unassign(realm, 'farmer', n)).toBe(realm);
  });

  it('floors fractional counts', () => {
    const realm = assign(createRealm(1), 'farmer', 2.9);
    expect(realm.jobs.farmer).toBe(6);
  });

  it('does not mutate its input', () => {
    const realm = createRealm(1);
    const before = structuredClone(realm);
    assign(realm, 'miner', 2);
    unassign(realm, 'farmer', 2);
    expect(realm).toEqual(before);
  });
});

describe('growth (design §4)', () => {
  const run = (realm: Realm, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.25) realm = tick(realm, 0.25);
    return realm;
  };

  it('starts with 10 people under a cap of 15', () => {
    const realm = createRealm(1);
    expect(population(realm)).toBe(10);
    expect(housingCap(realm)).toBe(15);
  });

  it('adds one idle peasant every 4 s below the cap', () => {
    const start = createRealm(1);
    expect(run(start, 3.75).idle).toBe(3);
    expect(run(start, 4).idle).toBe(4);
    expect(run(start, 8).idle).toBe(5);
  });

  it('stops at the housing cap', () => {
    const realm = run(createRealm(1), 60);
    expect(population(realm)).toBe(15);
    expect(realm.idle).toBe(8);
  });

  it('does not grow when already at the cap', () => {
    const full = { ...createRealm(1), idle: 8 };
    expect(run(full, 20).idle).toBe(8);
  });

  it('grows one below the cap, then stops', () => {
    const almost = { ...createRealm(1), idle: 7 };
    const realm = run(almost, 20);
    expect(realm.idle).toBe(8);
    expect(population(realm)).toBe(15);
  });

  it('raises the cap by 5 per hut', () => {
    // 9 farmers feed the full 20, so the realm never starves on the way up.
    const realm = {
      ...createRealm(1),
      jobs: { farmer: 9, woodcutter: 2, miner: 0, builder: 0 },
      buildings: { ...createRealm(1).buildings, hut: 1 },
    };
    expect(housingCap(realm)).toBe(20);
    expect(population(run(realm, 100))).toBe(20);
  });

  it('needs more than 5 grain', () => {
    // 2 farmers feed 6 civilians exactly: food holds at 5.
    const hungry = {
      ...createRealm(1),
      stores: { grain: 5, flour: 0, wood: 0, ore: 0, tools: 0 },
      jobs: { farmer: 2, woodcutter: 0, miner: 0, builder: 1 },
    };
    expect(run(hungry, 20).idle).toBe(3);
  });

  it('restarts the 4 s wait after the cap opens', () => {
    const full = run({ ...createRealm(1), idle: 8 }, 10);
    expect(full.growth).toBe(0);
    const opened = { ...full, idle: 7 };
    expect(run(opened, 3.75).idle).toBe(7);
    expect(run(opened, 4).idle).toBe(8);
  });

  it('grows with grain just above 5', () => {
    // 3 farmers feed 9 civilians exactly: food holds at 5.01.
    const fed = {
      ...createRealm(1),
      stores: { grain: 5.01, flour: 0, wood: 0, ore: 0, tools: 0 },
      idle: 4,
      jobs: { farmer: 3, woodcutter: 2, miner: 0, builder: 0 },
    };
    expect(rates(fed).grain).toBeCloseTo(0);
    expect(run(fed, 4).idle).toBe(5);
  });

  it('empties the bank when grain falls to 5 mid-wait', () => {
    // No farmers: 6 civilians eat 3 food/s, so 5.5 food drops to 4.75 in one step.
    const hungry = {
      ...createRealm(1),
      stores: { grain: 5.5, flour: 0, wood: 0, ore: 0, tools: 0 },
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 1 },
      growth: 3,
    };
    const next = tick(hungry, 0.25);
    expect(next.stores.grain).toBeCloseTo(4.75);
    expect(next.growth).toBe(0);
    expect(next.idle).toBe(3);
  });

  it('resumes growth when a hut raises the cap mid-run', () => {
    const full = run(createRealm(1), 60);
    expect(population(full)).toBe(15);
    const built = { ...full, buildings: { ...full.buildings, hut: 1 } };
    expect(population(run(built, 4))).toBe(16);
  });

  it('a single 8 s step adds two peasants', () => {
    expect(tick(createRealm(1), 8).idle).toBe(5);
  });
});

describe('starvation (design §4)', () => {
  const run = untimed;
  const empty = { grain: 0, flour: 0, wood: 0, ore: 0, tools: 0 };

  it('s is 0 while any grain is left or production covers what is eaten', () => {
    expect(shortfall(createRealm(1))).toBe(0);
    const fed = { ...createRealm(1), stores: { ...empty } };
    expect(shortfall(fed)).toBe(0);
  });

  it('at s = 1 one person leaves every 4 s', () => {
    // No farmers: 6 civilians eat 3 food/s and nothing is produced.
    const starving = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 4,
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 0 },
    };
    expect(shortfall(starving)).toBe(1);
    expect(population(run(starving, 3.75))).toBe(6);
    expect(population(run(starving, 4))).toBe(5);
    expect(population(run(starving, 8))).toBe(4);
    expect(population(run(starving, 16))).toBe(2);
  });

  it('at s = 0.1 one person leaves every 40 s', () => {
    // 10 civilians eat 5 food/s, 3 farmers make 4.5: s = 0.1. Once one leaves, 9 eat 4.5 and s = 0.
    const short = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 5,
      jobs: { farmer: 3, woodcutter: 2, miner: 0, builder: 0 },
    };
    expect(shortfall(short)).toBeCloseTo(0.1);
    expect(population(run(short, 39.5))).toBe(10);
    const after = run(short, 40.25);
    expect(population(after)).toBe(9);
    expect(shortfall(after)).toBe(0);
    expect(population(run(after, 60))).toBe(9);
  });

  it('loses idle, builders, miners, then woodcutters', () => {
    let realm: Realm = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 1,
      jobs: { farmer: 0, woodcutter: 1, miner: 1, builder: 1 },
    };
    const lost: string[] = [];
    for (let i = 0; i < 400 && population(realm) > 0; i++) {
      const next = untimed(realm, 0.25);
      if (next.idle < realm.idle) lost.push('idle');
      for (const job of ['builder', 'miner', 'woodcutter', 'farmer'] as const) {
        if (next.jobs[job] < realm.jobs[job]) lost.push(job);
      }
      realm = next;
    }
    expect(lost).toEqual(['idle', 'builder', 'miner', 'woodcutter']);
    expect(population(realm)).toBe(0);
  });

  it('cuts wood and ore by (1 − s) but not farming', () => {
    // 6 civilians eat 3, 1 farmer makes 1.5: s = 0.5.
    const realm = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 1,
      jobs: { farmer: 1, woodcutter: 2, miner: 2, builder: 0 },
    };
    expect(shortfall(realm)).toBeCloseTo(0.5);
    const r = rates(realm);
    expect(r.grain).toBeCloseTo(1.5 - 3);
    expect(r.wood).toBeCloseTo(1.6 * 0.5);
    expect(r.ore).toBeCloseTo(0.8 * 0.5);
    const fed = rates({ ...realm, stores: { ...empty, grain: 1 } });
    expect(fed.wood).toBeCloseTo(1.6);
    expect(fed.ore).toBeCloseTo(0.8);
  });

  it('a single 8 s step at s = 1 loses two people', () => {
    const starving = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 4,
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 0 },
    };
    expect(tick(starving, 8).idle).toBe(2);
  });

  it('does not grow while hungry', () => {
    const starving = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 4,
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 0 },
      growth: 3.75,
    };
    const next = tick(starving, 0.25);
    expect(next.idle).toBe(4);
    expect(next.growth).toBe(0);
  });

  it('resets hunger once grain is above 0', () => {
    const starving = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 4,
      jobs: { farmer: 0, woodcutter: 2, miner: 0, builder: 0 },
    };
    const hungry = run(starving, 1.5);
    expect(hungry.hunger).toBeCloseTo(1.5);
    const fed = tick({ ...hungry, stores: { ...hungry.stores, grain: 10 } }, 0.25);
    expect(fed.hunger).toBe(0);
    expect(population(fed)).toBe(6);
    // Back at 0 food, the full 4 s must pass again before anyone leaves.
    const again = { ...fed, stores: { ...fed.stores, grain: 0 } };
    expect(population(run(again, 3.75))).toBe(6);
    expect(population(run(again, 4))).toBe(5);
  });

  it('never drives a store below zero or a headcount below zero', () => {
    const doomed = {
      ...createRealm(1),
      stores: { grain: 0, flour: 0, wood: 0, ore: 0, tools: 0 },
      jobs: { farmer: 0, woodcutter: 2, miner: 2, builder: 0 },
    };
    const realm = run(doomed, 200);
    for (const k of RESOURCES) expect(realm.stores[k]).toBeGreaterThanOrEqual(0);
    expect(population(realm)).toBe(0);
    expect(realm.idle).toBe(0);
    expect(Object.values(realm.jobs)).toEqual([0, 0, 0, 0]);
  });
});

describe('store caps (design §3)', () => {
  it('starts every store under its level 0 cap', () => {
    const realm = createRealm(1);
    expect(realm.storehouse).toBe(0);
    for (const k of RESOURCES) expect(realm.stores[k]).toBeLessThan(storeCaps(realm)[k]);
  });

  it('stops each store at its cap and loses the rest', () => {
    const realm = {
      ...createRealm(1),
      idle: 0,
      jobs: { farmer: 20, woodcutter: 10, miner: 10, builder: 0 },
    };
    const next = untimed(realm, 1000);
    expect(next.stores).toEqual({ grain: 300, flour: 0, wood: 200, ore: 100, tools: 0 });
    expect(untimed(next, 10).stores).toEqual(next.stores);
  });

  it('clamps a store already over its cap down to the cap', () => {
    const over = {
      ...createRealm(1),
      stores: { grain: 900, flour: 900, wood: 900, ore: 900, tools: 900 },
    };
    expect(tick(over, 0.25).stores).toEqual(storeCaps(over));
  });

  it('uses the caps of the current Storehouse level', () => {
    const realm = {
      ...createRealm(1),
      storehouse: 2,
      // 12 farmers feed all 36 people, so starvation never cuts wood.
      jobs: { farmer: 12, woodcutter: 20, miner: 0, builder: 0 },
    };
    expect(untimed(realm, 1000).stores.wood).toBe(1500);
  });
});

describe('Storehouse (design §5)', () => {
  const rich = (level: number): Realm => ({
    ...createRealm(1),
    storehouse: level,
    stores: { ...storehouseLevel(level).caps },
  });

  it('matches the design table for levels 0–3', () => {
    expect(STOREHOUSE.map((l) => l.caps)).toEqual([
      { grain: 300, flour: 150, wood: 200, ore: 100, tools: 30 },
      { grain: 800, flour: 400, wood: 500, ore: 250, tools: 75 },
      { grain: 2000, flour: 1000, wood: 1500, ore: 600, tools: 180 },
      { grain: 5000, flour: 2500, wood: 4000, ore: 1500, tools: 450 },
    ]);
    expect(STOREHOUSE.map((l) => l.cost)).toEqual([
      {},
      { wood: 120 },
      { wood: 360, ore: 40 },
      { wood: 1080, ore: 120 },
    ]);
  });

  it('multiplies caps and cost by 3 at level 4, and again at 5', () => {
    expect(storehouseLevel(4)).toEqual({
      caps: { grain: 15000, flour: 7500, wood: 12000, ore: 4500, tools: 1350 },
      cost: { wood: 3240, ore: 360 },
    });
    expect(storehouseLevel(5).caps.grain).toBe(45000);
    expect(storehouseLevel(5).cost).toEqual({ wood: 9720, ore: 1080 });
  });

  it('upgrades level by level through the queue, paying on order and raising caps when done', () => {
    for (let level = 0; level <= 4; level++) {
      const before = rich(level);
      const cost = orderCost(before, 'storehouse');
      expect(cost).toEqual(storehouseLevel(level + 1).cost);
      const ordered = order(before, 'storehouse');
      expect(ordered.storehouse).toBe(level);
      expect(storeCaps(ordered)).toEqual(storeCaps(before));
      const after = finishAll(ordered);
      expect(after.storehouse).toBe(level + 1);
      for (const k of RESOURCES) {
        expect(ordered.stores[k]).toBe(before.stores[k] - (cost[k] ?? 0));
        expect(storeCaps(after)[k]).toBeGreaterThan(storeCaps(before)[k]);
      }
    }
  });

  it('takes 30 × 2ⁿ build work per level: 30, 60, 120…', () => {
    expect([0, 1, 2, 3].map((level) => orderWork(rich(level), 'storehouse'))).toEqual([
      30, 60, 120, 240,
    ]);
  });

  it('prices a queued level on top of the levels already queued', () => {
    const first = order(rich(1), 'storehouse');
    expect(first.queue[0]).toMatchObject({ cost: { wood: 360, ore: 40 }, work: 60 });
    expect(orderCost(first, 'storehouse')).toEqual(storehouseLevel(3).cost);
    expect(orderWork(first, 'storehouse')).toBe(120);
  });

  it('charges 120 wood for level 1', () => {
    const after = order(
      { ...createRealm(1), stores: { grain: 0, flour: 0, wood: 120, ore: 0, tools: 0 } },
      'storehouse',
    );
    expect(after.queue).toEqual([
      { building: 'storehouse', count: 1, cost: { wood: 120 }, work: 30, done: 0 },
    ]);
    expect(after.stores.wood).toBe(0);
  });

  it("can't upgrade without the stores", () => {
    const poor = { ...createRealm(1), stores: { grain: 0, flour: 0, wood: 59, ore: 0, tools: 0 } };
    expect(order(poor, 'storehouse')).toBe(poor);
    // Level 2 needs ore too: wood alone isn't enough.
    const noOre = { ...rich(1), stores: { grain: 0, flour: 0, wood: 600, ore: 29, tools: 0 } };
    expect(order(noOre, 'storehouse')).toBe(noOre);
  });

  it('does not mutate its input', () => {
    const realm = rich(2);
    const before = structuredClone(realm);
    finishAll(order(realm, 'storehouse'));
    expect(realm).toEqual(before);
  });
});

describe('canAfford / pay', () => {
  it('pays only when every store covers its share', () => {
    const realm = createRealm(1);
    expect(canAfford(realm, { grain: 100, wood: 60 })).toBe(true);
    expect(pay(realm, { grain: 100, wood: 60 }).stores).toEqual({
      grain: 0,
      flour: 0,
      wood: 0,
      ore: 0,
      tools: 0,
    });
    expect(canAfford(realm, { wood: 60, ore: 1 })).toBe(false);
    expect(pay(realm, { wood: 60, ore: 1 })).toBe(realm);
  });

  it("can't pay a cost above the store cap, however long you wait", () => {
    const realm = { ...createRealm(1), jobs: { farmer: 4, woodcutter: 6, miner: 0, builder: 0 } };
    expect(canAfford(tick(realm, 10000), { wood: 201 })).toBe(false);
  });
});

describe('buildings (design §5)', () => {
  const owning = (building: Building, n: number): Realm => {
    const realm = createRealm(1);
    return { ...realm, buildings: { ...realm.buildings, [building]: n } };
  };
  const costs = (building: Building, ns = [0, 1, 2, 3, 4, 5]) =>
    ns.map((n) => orderCost(owning(building, n), building));
  const works = (building: Building, ns = [0, 1, 2, 3, 4, 5]) =>
    ns.map((n) => orderWork(owning(building, n), building));

  it('every Hut costs 25 wood and 20 work, however many are built', () => {
    expect(costs('hut')).toEqual(Array(6).fill({ wood: 25 }));
    expect(works('hut')).toEqual(Array(6).fill(20));
  });

  it("can't order without the stores", () => {
    const realm = { ...createRealm(1), storehouse: 1 };
    const noWood = { ...realm, stores: { ...realm.stores, wood: 24 } };
    expect(order(noWood, 'hut')).toBe(noWood);
    // Each resource in the cost must be covered: wood alone isn't enough.
    const noOre = { ...realm, stores: { ...realm.stores, wood: 600, ore: 29 }, storehouse: 2 };
    expect(order(noOre, 'storehouse')).toBe(noOre);
  });

  it('does not mutate its input', () => {
    const realm = order(createRealm(1), 'hut');
    const before = structuredClone(realm);
    order(realm, 'hut');
    cancelOrder(realm, 0);
    tick(realm, 30);
    expect(realm).toEqual(before);
  });

  it('Hut adds 5 housing', () => {
    expect(housingCap(owning('hut', 2))).toBe(housingCap(createRealm(1)) + 10);
  });
});

describe('construction queue (design §5)', () => {
  /** A realm with `builders` builders and room to pay for anything early. */
  const crew = (builders: number): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      idle: 0,
      jobs: { ...realm.jobs, builder: builders },
      stores: { grain: 200, flour: 0, wood: 200, ore: 50, tools: 0 },
    };
  };
  /** `seconds` of play in the loop's 0.25 s steps. */
  const play = (realm: Realm, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.25) realm = tick(realm, 0.25);
    return realm;
  };

  it('One Hut (20 work) finishes after 20 s with one builder and after 5 s with four', () => {
    const one = order(crew(1), 'hut');
    expect(play(one, 19.75).buildings.hut).toBe(0);
    expect(play(one, 20).buildings.hut).toBe(1);
    expect(play(one, 20).queue).toEqual([]);
    const four = order(crew(4), 'hut');
    expect(play(four, 4.75).buildings.hut).toBe(0);
    expect(play(four, 5).buildings.hut).toBe(1);
  });

  it('does not move with no builders', () => {
    const idle = order(crew(0), 'hut');
    const later = play(idle, 100);
    expect(later.buildings.hut).toBe(0);
    expect(later.queue).toEqual(idle.queue);
    expect(timeLeft(idle)).toBeNull();
  });

  it('puts all builders on the first order and carries leftover work to the next', () => {
    let realm = order(order(crew(2), 'hut'), 'hut'); // 20 + 20 work
    expect(realm.queue.map((o) => o.work)).toEqual([20, 20]);
    realm = tick(realm, 15); // 30 work: the first is done, 10 goes to the second
    expect(realm.buildings.hut).toBe(1);
    expect(realm.queue).toHaveLength(1);
    expect(realm.queue[0]!.done).toBeCloseTo(10);
  });

  it('works at (1 − s) while starving', () => {
    const starving = {
      ...crew(4),
      jobs: { farmer: 1, woodcutter: 2, miner: 0, builder: 4 },
      stores: { grain: 0, flour: 0, wood: 200, ore: 50, tools: 0 },
    };
    const s = shortfall(starving);
    expect(s).toBeGreaterThan(0);
    expect(buildRate(starving)).toBeCloseTo(4 * (1 - s));
  });

  it('fixes cost and build work when ordered', () => {
    const realm = order(crew(1), 'storehouse');
    const more = { ...realm, storehouse: 3 };
    const first = { building: 'storehouse', count: 1, cost: { wood: 120 }, work: 30, done: 0 };
    expect(more.queue[0]).toEqual(first);
    expect(orderCost(more, 'storehouse')).toEqual(storehouseLevel(5).cost);
  });

  it(`refuses order ${QUEUE_MAX + 1}`, () => {
    let realm = {
      ...crew(1),
      storehouse: 3,
      stores: { grain: 0, flour: 0, wood: 6000, ore: 0, tools: 0 },
    };
    for (let i = 0; i < QUEUE_MAX; i++) realm = order(realm, 'hut');
    expect(realm.queue).toHaveLength(QUEUE_MAX);
    expect(canOrder(realm, 'hut')).toBe(false);
    expect(order(realm, 'hut')).toBe(realm);
  });

  it('cancel refunds exactly what was paid', () => {
    const before = crew(1);
    const ordered = order(order(before, 'hut'), 'storehouse');
    const cancelled = cancelOrder(cancelOrder(ordered, 1), 0);
    expect(cancelled.stores).toEqual(before.stores);
    expect(cancelled.queue).toEqual([]);
  });

  it('loses a refund over the store cap', () => {
    const ordered = order(crew(1), 'hut'); // 175 wood left of a 200 cap
    const full = { ...ordered, stores: { ...ordered.stores, wood: 190 } };
    expect(cancelOrder(full, 0).stores.wood).toBe(200);
  });

  it('cancelling a level also cancels higher levels queued after it', () => {
    let realm: Realm = {
      ...crew(1),
      storehouse: 2,
      buildings: { ...crew(1).buildings, hut: 1 },
      stores: { grain: 0, flour: 0, wood: 600, ore: 100, tools: 0 },
    };
    realm = order(realm, 'hutLevel'); // level 2: 150 wood
    realm = order(realm, 'hut');
    realm = order(realm, 'hutLevel'); // level 3: 300 wood
    expect(realm.stores).toMatchObject({ wood: 125 });
    const cancelled = cancelOrder(realm, 0);
    expect(cancelled.queue.map((o) => o.building)).toEqual(['hut']);
    expect(cancelled.stores).toMatchObject({ wood: 575 });
    expect(lines(cancelled).slice(-2)).toEqual([
      'Cancelled Huts level 2.',
      'Cancelled Huts level 3.',
    ]);
  });

  it('cancelling a higher level keeps the lower one', () => {
    let realm: Realm = {
      ...crew(1),
      storehouse: 2,
      buildings: { ...crew(1).buildings, hut: 1 },
      stores: { grain: 0, flour: 0, wood: 2000, ore: 400, tools: 0 },
    };
    realm = order(order(realm, 'hutLevel'), 'hutLevel');
    expect(cancelOrder(realm, 1).queue).toEqual([realm.queue[0]]);
  });

  it('cancelling one Hut leaves the others', () => {
    const realm = order(order(order(crew(1), 'hut'), 'hut'), 'hut');
    expect(cancelOrder(realm, 1).queue).toEqual([realm.queue[0], realm.queue[2]]);
  });

  it('ignores a cancel of an order that does not exist', () => {
    const realm = order(crew(1), 'hut');
    for (const i of [-1, 1, 0.5, NaN]) expect(cancelOrder(realm, i)).toBe(realm);
  });

  it('Huts level needs a finished Hut', () => {
    expect(canOrder(crew(1), 'hutLevel')).toBe(false);
    expect(unmetNeeds(crew(1), 'hutLevel').map(needText)).toEqual(['Hut']);
    const queuedOnly = order(crew(1), 'hut');
    expect(canOrder(queuedOnly, 'hutLevel')).toBe(false);
    expect(canOrder(finishAll(queuedOnly), 'hutLevel')).toBe(true);
  });

  it('Hut and Storehouse need nothing', () => {
    expect(unmetNeeds(crew(0), 'hut')).toEqual([]);
    expect(unmetNeeds(crew(0), 'storehouse')).toEqual([]);
  });

  it('tops each construction at its maximum', () => {
    expect(CONSTRUCTIONS.map((c) => CONSTRUCTION_INFO[c].max)).toEqual([
      Infinity,
      UPGRADE_MAX,
      STOREHOUSE_MAX,
    ]);
  });

  it(`stops the Storehouse at level ${STOREHOUSE_MAX}, queued levels counting`, () => {
    const rich = {
      ...crew(1),
      stores: { grain: 0, flour: 0, wood: 1e300, ore: 1e300, tools: 0 },
    };
    const ordered = order({ ...rich, storehouse: STOREHOUSE_MAX - 1 }, 'storehouse');
    expect(ordered.queue).toHaveLength(1);
    expect(canOrder(ordered, 'storehouse')).toBe(false);
    expect(canOrder({ ...rich, storehouse: STOREHOUSE_MAX }, 'storehouse')).toBe(false);
  });

  it('shows each order with its progress and time left at the current builders', () => {
    let realm = { ...crew(2), buildings: { ...crew(2).buildings, hut: 1 } };
    realm = order(order(realm, 'hut'), 'storehouse');
    realm = tick(realm, 4); // 8 of the Hut's 20 work
    expect(queueView(realm)).toEqual([
      { label: 'Hut', done: 8, work: 20, secondsLeft: 6 },
      { label: 'Storehouse level 1', done: 0, work: 30, secondsLeft: 21 },
    ]);
    const none = { ...realm, jobs: { ...realm.jobs, builder: 0 } };
    expect(queueView(none).map((o) => o.secondsLeft)).toEqual([null, null]);
    expect(built(finishAll(realm), 'storehouse')).toBe(1);
  });

  it('keeps the queue through a long tick with events', () => {
    const realm = order(crew(0), 'hut');
    expect(tick(realm, 1000).queue).toEqual(realm.queue);
  });
});

describe('build counts (design §5)', () => {
  /** A realm with room and stores for anything. */
  const rich = (): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      storehouse: 3,
      idle: 0,
      jobs: { ...realm.jobs, builder: 1 },
      stores: { grain: 1000, flour: 0, wood: 4000, ore: 1000, tools: 0 },
    };
  };

  it('costs and works count × the one-building price', () => {
    const realm = rich();
    expect(orderCost(realm, 'hut', 3)).toEqual({ wood: 75 });
    expect(orderWork(realm, 'hut', 3)).toBe(60);
    expect(orderCost(realm, 'hut')).toEqual(orderCost(realm, 'hut', 1));
  });

  it('keeps the price flat however many are built or queued', () => {
    const realm = { ...rich(), buildings: { ...rich().buildings, hut: 9 } };
    expect(orderCost(realm, 'hut', 2)).toEqual({ wood: 50 });
    expect(orderWork(realm, 'hut', 2)).toBe(40);
    const queued = order(realm, 'hut', 5);
    expect(orderCost(queued, 'hut', 2)).toEqual({ wood: 50 });
  });

  it(`takes up to ${BUILD_MAX} in one order and pays count × cost`, () => {
    const realm = rich();
    const next = order(realm, 'hut', BUILD_MAX);
    expect(next.queue).toEqual([
      { building: 'hut', count: BUILD_MAX, cost: { wood: 250 }, work: 200, done: 0 },
    ]);
    expect(next.stores.wood).toBe(realm.stores.wood - 250);
  });

  it('prices a count above the maximum as the maximum, but refuses to order it', () => {
    const realm = rich();
    expect(orderCost(realm, 'hut', BUILD_MAX + 1)).toEqual(orderCost(realm, 'hut', BUILD_MAX));
    expect(orderWork(realm, 'hut', BUILD_MAX + 1)).toBe(orderWork(realm, 'hut', BUILD_MAX));
    expect(canOrder(realm, 'hut', BUILD_MAX + 1)).toBe(false);
    expect(order(realm, 'hut', BUILD_MAX + 1)).toBe(realm);
  });

  it.each([Number.NaN, 0, -1, 1.5, BUILD_MAX + 1, Infinity, -Infinity])(
    'refuses a count of %s and leaves the realm and its stores alone',
    (count) => {
      const realm = rich();
      expect(canOrder(realm, 'hut', count)).toBe(false);
      expect(order(realm, 'hut', count)).toBe(realm);
    },
  );

  it('prices an invalid count as one, so the panel never shows NaN or 0', () => {
    const realm = rich();
    for (const count of [Number.NaN, 0, -1, 1.5]) {
      expect(orderCost(realm, 'hut', count)).toEqual({ wood: 25 });
      expect(orderWork(realm, 'hut', count)).toBe(20);
    }
  });

  it('refuses a count the stores cannot pay in full', () => {
    const realm = { ...rich(), stores: { ...rich().stores, wood: 74 } };
    expect(canOrder(realm, 'hut', 3)).toBe(false);
    expect(order(realm, 'hut', 3)).toBe(realm);
    expect(canOrder(realm, 'hut', 2)).toBe(true);
  });

  it('refuses a count whose cost is above the store cap', () => {
    // 10 Huts cost 250 wood; a level 0 Storehouse holds 200.
    const realm = { ...rich(), storehouse: 0, stores: { ...rich().stores, wood: 200 } };
    expect(canOrder(realm, 'hut', 8)).toBe(true);
    expect(canOrder(realm, 'hut', 10)).toBe(false);
  });

  it('counts every queued unit towards the room left below the max', () => {
    const queued = order(order(rich(), 'hut', 10), 'hut', 10);
    expect(queued.queue).toHaveLength(2);
    expect(queued.queue.reduce((n, o) => n + o.count, 0)).toBe(20);
    expect(atMax(queued, 'hut')).toBe(false);
  });

  it('takes a level as one whatever the count', () => {
    const realm = rich();
    const next = order(realm, 'storehouse', 3);
    expect(next.queue).toHaveLength(1);
    expect(next.queue[0]!.count).toBe(1);
    expect(next.queue[0]!.cost).toEqual(orderCost(realm, 'storehouse', 1));
    expect(orderCost(realm, 'storehouse', 3)).toEqual(orderCost(realm, 'storehouse', 1));
    const level = order({ ...realm, buildings: { ...realm.buildings, hut: 1 } }, 'hutLevel', 4);
    expect(level.queue[0]!.count).toBe(1);
    expect(level.stores.wood).toBe(realm.stores.wood - 150);
  });

  it('fills the queue with one order per call, however many it builds', () => {
    let realm = rich();
    for (let i = 0; i < QUEUE_MAX; i++) realm = order(realm, 'hut', BUILD_MAX);
    expect(realm.queue).toHaveLength(QUEUE_MAX);
    expect(canOrder(realm, 'hut', 1)).toBe(false);
  });

  it('labels the order "a Hut" or "3 Huts" in the Chronicle and the queue', () => {
    const one = order(rich(), 'hut', 1);
    expect(lines(one).at(-1)).toBe('Ordered a Hut.');
    const three = order(one, 'hut', 3);
    expect(lines(three).at(-1)).toBe('Ordered 3 Huts.');
    expect(queueView(three).map((o) => o.label)).toEqual(['Hut', '3 Huts']);
    expect(lines(order(rich(), 'hut', 10)).at(-1)).toBe('Ordered 10 Huts.');
  });

  it('finishing a count order builds all of them at once and writes "Built 3 Huts."', () => {
    const ordered = order(rich(), 'hut', 3);
    const done = finishAll(ordered);
    expect(done.buildings.hut).toBe(3);
    expect(done.queue).toEqual([]);
    expect(lines(done)).toContain('Built 3 Huts.');
    expect(housingCap(done)).toBe(housingCap(rich()) + 15);
    expect(lines(finishAll(order(rich(), 'hut', 1)))).toContain('Built a Hut.');
  });

  it('does not add any of the order before its work is done', () => {
    const ordered = order(rich(), 'hut', 3);
    const part = construct(ordered, 59);
    expect(part.buildings.hut).toBe(0);
    expect(part.queue[0]).toMatchObject({ count: 3, done: 59 });
    const done = construct(part, 1);
    expect(done.buildings.hut).toBe(3);
  });

  it('builds on top of what stands: 2 Huts, then 3 more make 5', () => {
    const realm = finishAll(order(finishAll(order(rich(), 'hut', 2)), 'hut', 3));
    expect(realm.buildings.hut).toBe(5);
  });

  it('cancelling a count order refunds its whole cost and writes "Cancelled 3 Huts."', () => {
    const realm = rich();
    const ordered = order(realm, 'hut', 3);
    expect(ordered.stores.wood).toBe(realm.stores.wood - 75);
    const back = cancelOrder(ordered, 0);
    expect(back.stores).toEqual(realm.stores);
    expect(back.queue).toEqual([]);
    expect(lines(back).at(-1)).toBe('Cancelled 3 Huts.');
  });

  it('cancelling a count order leaves the other orders and their prices alone', () => {
    const realm = rich();
    const ordered = order(order(order(realm, 'hut', 2), 'hut', 3), 'hut', 4);
    const back = cancelOrder(ordered, 1);
    expect(back.queue.map((o) => [o.building, o.count])).toEqual([
      ['hut', 2],
      ['hut', 4],
    ]);
    expect(back.stores.wood).toBe(realm.stores.wood - 50 - 100);
    expect(lines(back).at(-1)).toBe('Cancelled 3 Huts.');
  });

  it('shows a count order in the queue with its summed work and time left', () => {
    const realm = order(rich(), 'hut', 3);
    expect(queueView(realm)).toEqual([{ label: '3 Huts', done: 0, work: 60, secondsLeft: 60 }]);
  });

  it('does not mutate its input', () => {
    const realm = rich();
    const before = structuredClone(realm);
    cancelOrder(finishAll(order(realm, 'hut', 4)), 0);
    expect(realm).toEqual(before);
  });
});

describe('Huts level (design §5)', () => {
  const rich = (): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      storehouse: 3,
      idle: 0,
      jobs: { ...realm.jobs, builder: 1 },
      buildings: { ...realm.buildings, hut: 1 },
      stores: { grain: 1000, flour: 0, wood: 4000, ore: 1000, tools: 0 },
    };
  };
  const at = (kind: 'hutLevel', level: number): Realm => ({
    ...rich(),
    buildings: { ...rich().buildings, [kind]: level },
  });

  it('starts at level 1', () => {
    expect(createRealm(1).buildings.hutLevel).toBe(1);
  });

  it('names the kind Huts, topped at level 5', () => {
    expect(UPGRADE_MAX).toBe(5);
    expect(CONSTRUCTION_INFO.hutLevel.name).toBe('Huts');
    expect(CONSTRUCTION_INFO.hutLevel.max).toBe(UPGRADE_MAX);
    expect(CONSTRUCTION_INFO.hutLevel.levelled).toBe(true);
  });

  it('adds half a level-1 effect per level: 1, 1.5, 2, 2.5, 3', () => {
    expect([1, 2, 3, 4, 5].map(upgradeBonus)).toEqual([1, 1.5, 2, 2.5, 3]);
  });

  it('doubles the cost and work per level: Huts 150, 300, 600, 1200 wood', () => {
    const cost = (level: number) => orderCost(at('hutLevel', level), 'hutLevel');
    const work = (level: number) => orderWork(at('hutLevel', level), 'hutLevel');
    expect([1, 2, 3, 4].map(cost)).toEqual([
      { wood: 150 },
      { wood: 300 },
      { wood: 600 },
      { wood: 1200 },
    ]);
    expect([1, 2, 3, 4].map(work)).toEqual([60, 120, 240, 480]);
  });

  it('prices a queued level on top of the levels already queued', () => {
    const first = order(at('hutLevel', 1), 'hutLevel');
    expect(first.queue[0]).toMatchObject({ cost: { wood: 150 }, work: 60, count: 1 });
    expect(orderCost(first, 'hutLevel')).toEqual({ wood: 300 });
    expect(orderWork(first, 'hutLevel')).toBe(120);
  });

  it('stops at level 5, queued levels counting', () => {
    const top = at('hutLevel', 5);
    expect(atMax(top, 'hutLevel')).toBe(true);
    expect(canOrder(top, 'hutLevel')).toBe(false);
    expect(order(top, 'hutLevel')).toBe(top);
    const queued = order(at('hutLevel', 4), 'hutLevel');
    expect(canOrder(queued, 'hutLevel')).toBe(false);
  });

  it('needs one of its building built: a queued one is not enough', () => {
    const none = { ...rich(), buildings: { ...rich().buildings, hut: 0 } };
    expect(unmetNeeds(none, 'hutLevel')).toEqual([{ building: 'hut', level: 1 }]);
    expect(canOrder(none, 'hutLevel')).toBe(false);
    expect(order(none, 'hutLevel')).toBe(none);
    expect(canOrder(order(none, 'hut'), 'hutLevel')).toBe(false);
    expect(canOrder(finishAll(order(none, 'hut')), 'hutLevel')).toBe(true);
    expect(needText({ building: 'hut', level: 1 })).toBe('Hut');
  });

  it('refuses without the stores, or when the cost is above the store cap', () => {
    const poor = { ...at('hutLevel', 1), stores: { ...rich().stores, wood: 149 } };
    expect(canOrder(poor, 'hutLevel')).toBe(false);
    const small = { ...at('hutLevel', 1), storehouse: 0, stores: { ...rich().stores, wood: 200 } };
    expect(canOrder(small, 'hutLevel')).toBe(true);
    const deep = { ...small, buildings: { ...small.buildings, hutLevel: 3 } };
    expect(canOrder(deep, 'hutLevel')).toBe(false);
  });

  it('labels a level "Huts level 2" and raises it with "Raised Huts to level 2."', () => {
    const realm = at('hutLevel', 1);
    const ordered = order(realm, 'hutLevel');
    expect(lines(ordered).at(-1)).toBe('Ordered Huts level 2.');
    expect(queueView(ordered).map((o) => o.label)).toEqual(['Huts level 2']);
    const done = finishAll(ordered);
    expect(done.buildings.hutLevel).toBe(2);
    expect(lines(done)).toContain('Raised Huts to level 2.');
  });

  it('cancels a queued level with a full refund and cancels the levels after it', () => {
    const realm = at('hutLevel', 1);
    const two = order(order(realm, 'hutLevel'), 'hutLevel');
    expect(queueView(two).map((o) => o.label)).toEqual(['Huts level 2', 'Huts level 3']);
    const back = cancelOrder(two, 0);
    expect(back.queue).toEqual([]);
    expect(back.stores).toEqual(realm.stores);
    expect(lines(back).slice(-2)).toEqual(['Cancelled Huts level 2.', 'Cancelled Huts level 3.']);
  });

  it('a Hut order after a Huts level order is unaffected by the level', () => {
    const realm = order(at('hutLevel', 2), 'hut', 2);
    expect(realm.queue[0]!.cost).toEqual({ wood: 50 });
  });

  it('housing is 15 + floor(huts × 5 × bonus)', () => {
    const housing = (huts: number, level: number) =>
      housingCap({
        ...rich(),
        buildings: { ...rich().buildings, hut: huts, hutLevel: level },
      });
    expect(housing(0, 1)).toBe(15);
    expect(housing(4, 1)).toBe(35);
    expect(housing(4, 2)).toBe(45);
    expect(housing(4, 3)).toBe(55);
    expect(housing(4, 5)).toBe(75);
    // 1 Hut at level 2 houses 7.5, rounded down.
    expect(housing(1, 2)).toBe(22);
    expect(housing(3, 2)).toBe(15 + 22);
  });

  it('a finished Huts level raises the housing cap at once', () => {
    const realm = { ...at('hutLevel', 1), buildings: { ...rich().buildings, hut: 4 } };
    expect(housingCap(finishAll(order(realm, 'hutLevel')))).toBe(housingCap(realm) + 10);
  });
});

describe('years (design §10)', () => {
  it('is 8 s of game time', () => {
    expect(YEAR_SECONDS).toBe(8);
  });

  it('advances exactly once per 8 s in fixed steps', () => {
    let realm = createRealm(1);
    const seen: number[] = [];
    for (let i = 1; i <= 96; i++) {
      realm = tick(realm, 0.25);
      seen.push(realm.year);
    }
    // Steps 1–31 are year 1; step 32 lands on 8 s and starts year 2, and so on.
    expect(seen.slice(0, 31).every((y) => y === 1)).toBe(true);
    expect(seen[31]).toBe(2);
    expect(seen[63]).toBe(3);
    expect(seen[95]).toBe(4);
    expect(realm.year).toBe(4);
  });

  it('stays in year 1 until 8 s have passed', () => {
    expect(tick(createRealm(1), 7.99).year).toBe(1);
    expect(tick(createRealm(1), 8).year).toBe(2);
  });

  it('advances every year passed in one large dt', () => {
    const realm = tick(createRealm(1), 8 * 25 + 3);
    expect(realm.year).toBe(26);
    expect(tick(realm, 5).year).toBe(27);
  });

  it('gives the same year however time is sliced', () => {
    let small = createRealm(9);
    for (let i = 0; i < 400; i++) small = tick(small, 0.25);
    const big = tick(createRealm(9), 100);
    expect(small.year).toBe(13);
    expect(big.year).toBe(13);
  });

  it('does not move the year for a zero or negative dt', () => {
    const realm = createRealm(2);
    expect(tick(realm, 0).year).toBe(1);
    expect(tick(realm, -100).year).toBe(1);
  });
});

describe('events (design §11)', () => {
  const roll = (value: number) => () => value;
  /** Seed 5 with 4 idle and 6 workers: population 10, under every cap. */
  const base = (): Realm => ({ ...createRealm(5), storehouse: 1 });
  const last = (r: Realm) => r.chronicle.at(-1)!;

  it('Bountiful harvest gives 50 + 3 × population grain', () => {
    const realm = base();
    const after = applyEvent(realm, 'harvest');
    expect(after.stores.grain).toBe(100 + 50 + 3 * 10);
    expect(last(after)).toEqual({ year: 1, kind: 'events', text: 'Bountiful harvest: +80 grain.' });
  });

  it('Rich vein gives 15 ore', () => {
    const realm = base();
    const vein = applyEvent(realm, 'vein');
    expect(vein.stores).toEqual({ ...realm.stores, ore: 15 });
    expect(last(vein).text).toBe('Rich vein: +15 ore.');
  });

  it('gains stop at the store cap and say only what was kept (§3)', () => {
    const realm = {
      ...createRealm(5),
      stores: { grain: 290, flour: 0, wood: 0, ore: 100, tools: 0 },
    };
    const harvest = applyEvent(realm, 'harvest');
    expect(harvest.stores.grain).toBe(300);
    expect(last(harvest).text).toBe('Bountiful harvest: +10 grain.');
    expect(applyEvent(realm, 'vein').stores.ore).toBe(100);
    expect(last(applyEvent(realm, 'vein')).text).toBe('Rich vein: +0 ore.');
    // A store already over its cap is never lowered.
    const over = { ...realm, stores: { ...realm.stores, ore: 900 } };
    expect(applyEvent(over, 'vein').stores.ore).toBe(900);
  });

  it('Plague takes 2 people, idle first and farmers last', () => {
    const realm = { ...base(), idle: 1, jobs: { farmer: 3, woodcutter: 2, miner: 1, builder: 0 } };
    const after = applyEvent(realm, 'plague');
    expect(population(after)).toBe(population(realm) - 2);
    expect(after.idle).toBe(0);
    expect(after.jobs).toEqual({ farmer: 3, woodcutter: 2, miner: 0, builder: 0 });
    expect(last(after).text).toBe('Plague: 2 people died.');
  });

  it('Plague is skipped while population ≤ 6', () => {
    const six = { ...base(), idle: 0, jobs: { farmer: 4, woodcutter: 2, miner: 0, builder: 0 } };
    expect(population(six)).toBe(6);
    expect(possibleEvents(six)).not.toContain('plague');
    expect(possibleEvents({ ...six, idle: 1 })).toContain('plague');
    // Every roll still lands one of the other events; none is a plague.
    for (const value of [0, 0.2, 0.4, 0.6, 0.8, 0.999999]) {
      const after = randomEvent(six, roll(value));
      expect(population(after)).toBe(6);
      expect(after.chronicle).toHaveLength(1);
      expect(last(after).text).not.toMatch(/Plague/);
    }
  });

  it('picks each of the three events, equally likely', () => {
    const realm = base();
    expect(possibleEvents(realm)).toEqual([...EVENTS]);
    expect(EVENTS).toEqual(['harvest', 'plague', 'vein']);
    const titles = [0, 0.4, 0.8].map((v) => last(randomEvent(realm, roll(v))).text);
    expect(titles.map((t) => t.split(':')[0])).toEqual([
      'Bountiful harvest',
      'Plague',
      'Rich vein',
    ]);
  });

  it('tick runs one event every 25 s of game time, rolled on eventRng(seed, n)', () => {
    const realm = base();
    const events = (r: Realm) => r.chronicle;
    expect(events(tick(realm, EVENT.every - 0.25))).toHaveLength(0);
    let stepped = realm;
    for (let t = 0; t < EVENT.every * 4; t += 0.25) stepped = tick(stepped, 0.25);
    expect(events(stepped)).toHaveLength(4);
    // Events take the year of their moment: 25 s is in year 4, 50 s in year 7.
    expect(events(stepped).map((c) => c.year)).toEqual([4, 7, 10, 13]);
    // The first event is the one a direct roll on eventRng(seed, 1) picks.
    const first = randomEvent(realm, eventRng(realm.seed, 1));
    const title = (text: string) => text.split(':')[0];
    expect(title(events(stepped)[0]!.text)).toBe(title(last(first).text));
  });

  it('a big step splits at each event, matching steps of exactly 25 s', () => {
    const realm = base();
    let split = realm;
    for (let i = 0; i < 12; i++) split = tick(split, EVENT.every);
    expect(tick(realm, EVENT.every * 12)).toEqual(split);
  });

  it('replays the same events from the same seed', () => {
    const run = (seed: number) => {
      let r = createRealm(seed);
      for (let t = 0; t < EVENT.every * 10; t += 0.25) r = tick(r, 0.25);
      return r.chronicle;
    };
    expect(run(42)).toEqual(run(42));
    expect(eventRng(42, 1)()).not.toBe(eventRng(42, 2)());
    expect(eventRng(42, 1)()).not.toBe(eventRng(43, 1)());
  });
});

describe('Chronicle (design §12)', () => {
  /** A realm in year 3 with wood and ore to spend. */
  const start = (): Realm => {
    const realm = createRealm(11);
    return { ...realm, year: 3, stores: { ...realm.stores, wood: 250, ore: 20 } };
  };

  it('tags each line with the year it happened', () => {
    const next = order(start(), 'hut');
    expect(next.chronicle).toEqual([{ year: 3, kind: 'buildings', text: 'Ordered a Hut.' }]);
  });

  it('writes orders placed, finished and cancelled', () => {
    let realm = start();
    realm = order(realm, 'hut');
    realm = order(realm, 'storehouse');
    realm = order(realm, 'hut');
    realm = order(realm, 'hut');
    realm = cancelOrder(realm, 3);
    realm = finishAll(realm);
    expect(lines(realm)).toEqual([
      'Ordered a Hut.',
      'Ordered Storehouse level 1.',
      'Ordered a Hut.',
      'Ordered a Hut.',
      'Cancelled a Hut.',
      'Built a Hut.',
      'Raised the Storehouse to level 1.',
      'Built a Hut.',
    ]);
  });

  it('writes events during tick, each in the year it landed', () => {
    const realm = { ...createRealm(5), time: 280, year: 36 };
    const next = tick(realm, 35);
    const yearAt = (t: number) => 1 + Math.floor(t / YEAR_SECONDS);
    // Events land at 300 s and 305 s... only the 300 s one falls in 280-315, then 325 is out.
    expect(next.chronicle.map((c) => c.year)).toEqual([yearAt(300)]);
  });

  it('writes nothing when an action does nothing', () => {
    const broke = { ...start(), stores: { grain: 0, flour: 0, wood: 0, ore: 0, tools: 0 } };
    for (const r of [order(broke, 'hut'), order(broke, 'storehouse'), cancelOrder(broke, 0)]) {
      expect(r.chronicle).toEqual([]);
    }
  });

  it(`keeps the latest ${CHRONICLE_MAX}, dropping the oldest`, () => {
    const old = Array.from({ length: CHRONICLE_MAX }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `old ${i}`,
    }));
    const next = order({ ...start(), chronicle: old }, 'hut');
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle[0]!.text).toBe('old 1');
    expect(next.chronicle.at(-1)).toEqual({ year: 3, kind: 'buildings', text: 'Ordered a Hut.' });
    expect(old).toHaveLength(CHRONICLE_MAX);
  });

  it(`trims a longer Chronicle to ${CHRONICLE_MAX} on the next line`, () => {
    const old = Array.from({ length: 250 }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `old ${i}`,
    }));
    const next = order({ ...start(), chronicle: old }, 'hut');
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle[0]!.text).toBe('old 51');
  });

  it(`stays at ${CHRONICLE_MAX} over a long run`, () => {
    const next = tick(createRealm(3), EVENT.every * 300);
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle.at(-1)!.year).toBe(next.year);
  });

  it('tags every line with exactly one kind', () => {
    const base = start();
    const rng = () => 0.5;
    /** The kinds of the lines `after` added. */
    const kinds = (after: Realm, before: Realm = base) =>
      after.chronicle.slice(before.chronicle.length).map((c) => c.kind);
    const nobody = {
      ...base,
      idle: 0,
      jobs: { farmer: 0, woodcutter: 0, miner: 0, builder: 0 },
    };
    const cases: [Realm, Realm, string[]][] = [
      [order(base, 'hut'), base, ['buildings']],
      [order(base, 'storehouse'), base, ['buildings']],
      [cancelOrder(order(base, 'hut'), 0), order(base, 'hut'), ['buildings']],
      [finishAll(order(base, 'hut')), order(base, 'hut'), ['buildings']],
      [applyEvent(base, 'harvest'), base, ['events']],
      [applyEvent({ ...base, idle: 10 }, 'plague'), base, ['events']],
      [applyEvent(base, 'vein'), base, ['events']],
      [randomEvent(base, rng), base, ['events']],
      [awaySummary(base, base, 3600), base, ['away']],
      [reachMilestones({ ...base, storehouse: 3 }), base, ['realm']],
      [tick(nobody, 0.25), nobody, ['realm']],
    ];
    for (const [after, before, expected] of cases) expect(kinds(after, before)).toEqual(expected);
    const seen = new Set(cases.flatMap(([a, b]) => kinds(a, b)));
    expect([...seen].sort()).toEqual([...CHRONICLE_KINDS].sort());
  });

  it('tags event lines written during tick', () => {
    const next = tick(createRealm(5), EVENT.every * 20);
    expect(next.chronicle.length).toBeGreaterThan(0);
    for (const c of next.chronicle) expect(c.kind).toBe('events');
  });
});

describe('chronicleView (design §12)', () => {
  const entry = (i: number) => ({
    year: 1 + Math.floor(i / 3),
    // A fixed rotation, so adding a kind doesn't reshuffle these fixtures.
    kind: (['events', 'buildings', 'away', 'realm'] as const)[i % 4]!,
    text: `line ${i}`,
  });

  it('shows every line newest first with every kind on', () => {
    const all = Array.from({ length: 12 }, (_, i) => entry(i));
    expect(chronicleView(all, new Set(CHRONICLE_KINDS))).toEqual([...all].reverse());
  });

  it('shows exactly the lines of the kinds turned on, keeping order and years', () => {
    const all = Array.from({ length: 12 }, (_, i) => entry(i));
    const view = chronicleView(all, new Set(['events', 'buildings'] as const));
    expect(view.map((e) => e.text)).toEqual([
      'line 9',
      'line 8',
      'line 5',
      'line 4',
      'line 1',
      'line 0',
    ]);
    expect(view.map((e) => e.year)).toEqual([4, 3, 2, 2, 1, 1]);
  });

  it('shows nothing with every kind off, and leaves the Chronicle untouched', () => {
    const all = Array.from({ length: 12 }, (_, i) => entry(i));
    const before = structuredClone(all);
    expect(chronicleView(all, new Set())).toEqual([]);
    expect(all).toEqual(before);
  });

  it(`hidden lines still count toward the ${CHRONICLE_MAX}-line cap`, () => {
    const old = Array.from({ length: CHRONICLE_MAX }, (_, i) => entry(i));
    let realm: Realm = { ...createRealm(11), year: 99, chronicle: old };
    realm = order({ ...realm, stores: { ...realm.stores, wood: 100 } }, 'hut');
    expect(realm.chronicle).toHaveLength(CHRONICLE_MAX);
    const view = chronicleView(realm.chronicle, new Set(['buildings'] as const));
    expect(view[0]).toEqual({ year: 99, kind: 'buildings', text: 'Ordered a Hut.' });
    // line 0 (events) fell off the oldest end; the oldest buildings line left is line 1.
    expect(view.at(-1)!.text).toBe('line 1');
    expect(view).toHaveLength(1 + old.slice(1).filter((e) => e.kind === 'buildings').length);
  });
});

describe('Goals panel (design §10)', () => {
  const start = (): Realm => createRealm(9);

  it('lists every milestone with its count against the target', () => {
    const realm = { ...start(), storehouse: 1 };
    expect(milestoneProgress(realm)).toEqual([
      {
        milestone: 'people',
        goal: '50 people',
        count: population(realm),
        target: 50,
        reached: false,
      },
      { milestone: 'storehouse', goal: 'Storehouse level 3', count: 1, target: 3, reached: false },
    ]);
    expect(milestoneProgress(realm).map((p) => p.milestone)).toEqual([...MILESTONES]);
    expect([...MILESTONES]).toEqual(['people', 'storehouse']);
  });

  it('counts the whole population toward 50 people', () => {
    const realm = {
      ...start(),
      idle: 10,
      jobs: { farmer: 20, woodcutter: 5, miner: 2, builder: 0 },
    };
    expect(milestoneProgress(realm)[0]!.count).toBe(37);
  });

  it('marks reached milestones, even if the count drops later', () => {
    const realm = { ...start(), milestones: ['people' as const], idle: 0 };
    const people = milestoneProgress(realm)[0]!;
    expect(people.count).toBeLessThan(people.target);
    expect(people.reached).toBe(true);
  });

  it('agrees with the tick: a reached milestone shows reached after it', () => {
    const reached = tick({ ...start(), storehouse: 3 }, 0.25);
    expect(milestoneProgress(reached)[1]).toMatchObject({ count: 3, reached: true });
  });

  it('caps counts at the target and trims bad values', () => {
    expect(milestoneProgress({ ...start(), storehouse: 25 })[1]!.count).toBe(3);
    expect(milestoneProgress({ ...start(), storehouse: -3 })[1]!.count).toBe(0);
    expect(milestoneProgress({ ...start(), storehouse: 1.7 })[1]!.count).toBe(1);
  });

  describe('Next hint', () => {
    it('names the first open milestone with its progress', () => {
      const realm = start();
      // Huts level is locked without a Hut, but upgrades are left out of the hint.
      expect(unmetNeeds(realm, 'hutLevel')).toHaveLength(1);
      expect(nextGoal(realm)).toBe(`Next: 50 people (${population(realm)} / 50).`);
    });

    it('skips reached milestones', () => {
      const realm = { ...start(), milestones: ['people' as const], storehouse: 2 };
      expect(nextGoal(realm)).toBe('Next: Storehouse level 3 (2 / 3).');
    });

    it('always shows something while any milestone remains', () => {
      for (let i = 0; i < MILESTONES.length; i++) {
        const realm = { ...start(), milestones: MILESTONES.slice(0, i) };
        expect(nextGoal(realm)).toMatch(/^Next: .+ \(\d+ \/ \d+\)\.$/);
      }
    });

    it('says so once every milestone is reached', () => {
      expect(nextGoal({ ...start(), milestones: [...MILESTONES] })).toBe(
        'Every milestone reached.',
      );
    });
  });
});

describe('milestones (design §10)', () => {
  const milestoneLines = (r: Realm) => r.chronicle.filter((c) => /^Milestone reached/.test(c.text));

  it('writes one Realm line when a milestone is reached, and not again', () => {
    let realm: Realm = { ...createRealm(9), storehouse: 3 };
    realm = tick(realm, 0.25);
    expect(realm.milestones).toEqual(['storehouse']);
    expect(milestoneLines(realm)).toEqual([
      { year: 1, kind: 'realm', text: 'Milestone reached: Storehouse level 3.' },
    ]);
    realm = tick(realm, 0.25);
    realm = tick(realm, 5);
    expect(milestoneLines(realm)).toHaveLength(1);
    expect(realm.milestones).toEqual(['storehouse']);
  });

  it('writes a line for each milestone reached together', () => {
    const realm = tick({ ...createRealm(9), idle: 50, storehouse: 3 }, 0.25);
    expect(realm.milestones).toEqual(['people', 'storehouse']);
    expect(milestoneLines(realm).map((c) => c.text)).toEqual([
      'Milestone reached: 50 people.',
      'Milestone reached: Storehouse level 3.',
    ]);
  });

  it('gives no reward: the stores match a realm that had already reached it', () => {
    const fresh = tick({ ...createRealm(9), storehouse: 3 }, 0.25);
    const had = tick({ ...createRealm(9), storehouse: 3, milestones: ['storehouse'] }, 0.25);
    expect(fresh.stores).toEqual(had.stores);
    expect(fresh.idle).toBe(had.idle);
  });

  it('writes nothing before a goal is reached', () => {
    expect(milestoneLines(tick(createRealm(9), 5))).toEqual([]);
  });
});
