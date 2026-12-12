import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  STOREHOUSE,
  STOREHOUSE_MAX,
  BUILD_MAX,
  atMax,
  construct,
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
  AWAY_EVENTS,
  GOOD_EVENTS,
  applyEvent,
  grant,
  eventRng,
  possibleEvents,
  randomEvent,
  canAfford,
  CHRONICLE_KINDS,
  fight,
  WALL,
  CHRONICLE_MAX,
  chronicleView,
  canStart,
  activeSite,
  everySecond,
  refuse,
  peopleBuild,
  siteWaits,
  createRealm,
  eating,
  peopleLine,
  places,
  sortJobs,
  FOOD_VALUE,
  housingCap,
  pay,
  population,
  rates,
  shortfall,
  storeCaps,
  storehouseLevel,
  tick,
  YEAR_SECONDS,
  GOALS,
  GOAL_INFO,
  orderBlock,
  goalProgress,
  nextGoal,
  reachGoals,
  type Building,
  type Realm,
} from './realm.ts';

/**
 * `realm` with every queued order finished, through tick() so the real
 * completion path runs: every order is marked started (paid) with its work done, then one tiny step
 * with at least one builder (and a little food, so no one starves) finishes
 * them in turn. Builders and stores are then put back as they were; finishing
 * an order never touches the stores.
 */
const finishAll = (realm: Realm): Realm => {
  const ready = {
    ...realm,
    queue: realm.queue.map((o) => ({ ...o, started: true, done: o.work })),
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
  it('opens fed with room to spare: +4 grain/s from 6 farmers (design §3)', () => {
    const r = rates(createRealm(1));
    expect(r.grain).toBeCloseTo(4);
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
  /** `people` idle people with `grain` and `bread` in store and no one working. */
  const mouths = (people: number, grain: number, bread: number): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      idle: people,
      jobs: {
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
      },
      stores: { ...realm.stores, grain, bread },
    };
  };

  it('has the seven core goods, bread worth 5 food and grain 1', () => {
    expect(RESOURCES.slice(0, 7)).toEqual([
      'grain',
      'flour',
      'bread',
      'wood',
      'ore',
      'stone',
      'tools',
    ]);
    expect(RESOURCES.slice(7)).toEqual([
      'gold',
      'hops',
      'ale',
      'apples',
      'horses',
      'spears',
      'bows',
      'crossbows',
      'halberds',
      'swords',
      'shields',
      'armour',
    ]);
    expect(FOOD_VALUE).toEqual({ grain: 1, apples: 2, bread: 5 });
  });

  it('eats bread first: 6 people eat 0.6 bread/s and no grain', () => {
    expect(eating(mouths(6, 100, 50))).toEqual({ bread: 0.6, apples: 0, grain: 0 });
    const r = rates(mouths(6, 100, 50));
    expect(r.bread).toBeCloseTo(-0.6);
    expect(r.grain).toBeCloseTo(0);
  });

  it('eats grain once bread runs out: 6 people eat 3 grain/s', () => {
    expect(eating(mouths(6, 100, 0))).toEqual({ bread: 0, apples: 0, grain: 3 });
  });

  it('does not eat flour: it is no food without a baker', () => {
    const r = { ...mouths(6, 100, 0), stores: { ...mouths(6, 100, 0).stores, flour: 100 } };
    expect(eating(r)).toEqual({ bread: 0, apples: 0, grain: 3 });
    expect(rates(r).flour).toBeCloseTo(0);
  });

  it('takes the rest from grain in a second where bread covers part of the need', () => {
    // 6 people need 3 food/s; 0.3 bread gives 1.5 of it and grain the other 1.5.
    const e = eating(mouths(6, 100, 0.3));
    expect(e.bread).toBeCloseTo(0.3);
    expect(e.grain).toBeCloseTo(1.5);
    // In a 0.25 s step 0.3 bread covers the whole step (0.15 bread at 0.6 bread/s).
    const step = eating(mouths(6, 100, 0.3), 0.25);
    expect(step.bread).toBeCloseTo(0.6);
    expect(step.grain).toBeCloseTo(0);
    // 0.06 bread gives 0.3 of the step's 0.75 food; grain gives the other 0.45.
    const after = tick(mouths(6, 100, 0.06), 0.25);
    expect(after.stores.bread).toBe(0);
    expect(after.stores.grain).toBeCloseTo(100 - (0.75 - 0.3));
  });

  it('eats exactly the food needed when bread runs out mid-step', () => {
    // 4 people and 2 farmers need 3 food/s: 0.75 in a 0.25 s step; 0.03 bread (0.15 food) covers part, grain the rest.
    const realm = {
      ...mouths(4, 10, 0.03),
      jobs: {
        farmer: 2,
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
      },
    };
    const after = tick(realm, 0.25);
    const eaten =
      (realm.stores.bread - after.stores.bread) * FOOD_VALUE.bread +
      (realm.stores.grain + 2 * 1.5 * 0.25 - after.stores.grain) * FOOD_VALUE.grain;
    expect(after.stores.bread).toBe(0);
    expect(eaten).toBeCloseTo(6 * 0.5 * 0.25);
  });

  it('a zero step does not poison the stores', () => {
    expect(eating(mouths(6, 100, 0), 0)).toEqual({ bread: 0, apples: 0, grain: 3 });
    expect(tick(mouths(6, 100, 0), 0).stores).toEqual(mouths(6, 100, 0).stores);
  });

  it('is not starving while either grain or bread is left', () => {
    expect(shortfall(mouths(6, 0, 1))).toBe(0);
    expect(shortfall(mouths(6, 1, 0))).toBe(0);
    expect(shortfall(mouths(6, 0, 0))).toBe(1);
  });

  it('grows on grain plus bread over 5', () => {
    // 3 grain + 3 bread = 6 > 5: one person arrives after 4 s.
    const realm = { ...mouths(6, 3, 3), growth: 3.9 };
    expect(population(tick(realm, 0.25))).toBe(7);
    const short = { ...mouths(6, 2.5, 2.5), growth: 3.9 };
    expect(population(tick(short, 0.25))).toBe(6);
    // Flour does not count as food.
    const floury = {
      ...mouths(6, 0, 0),
      stores: { ...mouths(6, 0, 0).stores, flour: 100 },
      growth: 3.9,
    };
    expect(population(tick(floury, 0.25))).toBe(6);
  });

  it('resets hunger on bread alone', () => {
    const hungry = { ...mouths(6, 0, 0), hunger: 3 };
    expect(tick({ ...hungry, stores: { ...hungry.stores, bread: 10 } }, 0.25).hunger).toBe(0);
  });

  it('caps every good at the Storehouse level, losing the rest', () => {
    const realm = mouths(0, 0, 0);
    const full = {
      ...realm,
      idle: 1,
      stores: {
        grain: 1e6,
        flour: 1e6,
        bread: 1e6,
        wood: 1e6,
        ore: 1e6,
        stone: 1e6,
        hops: 1e6,
        ale: 1e6,
        apples: 1e6,
        horses: 1e6,
        tools: 1e6,
        gold: 1e6,
        spears: 1e6,
        bows: 1e6,
        crossbows: 1e6,
        halberds: 1e6,
        swords: 1e6,
        shields: 1e6,
        armour: 1e6,
      },
    };
    expect(tick(full, 0.25).stores).toEqual(storeCaps(full));
    expect(storeCaps(full)).toEqual({
      grain: 300,
      flour: 150,
      bread: 150,
      wood: 200,
      ore: 100,
      stone: 150,
      hops: 100,
      ale: 100,
      apples: 100,
      horses: 100,
      tools: 30,
      gold: 100,
      spears: 100,
      bows: 100,
      crossbows: 100,
      halberds: 100,
      swords: 100,
      shields: 100,
      armour: 100,
    });
  });
});

describe('tick', () => {
  it('integrates rates over dt', () => {
    const next = tick(createRealm(1), 10);
    // +4 grain/s for 4 s, +3.5 once an 11th person arrives, +3 after the 12th at 8 s.
    expect(next.stores.grain).toBeCloseTo(100 + 16 + 14 + 6);
    expect(next.stores.wood).toBeCloseTo(76);
    expect(population(next)).toBe(12);
  });

  it('never drives a store below zero', () => {
    // One big step, ending before the first event at 25 s.
    const realm = {
      ...createRealm(1),
      idle: 10,
      buildings: {
        house: 3,
        wheatFarm: 0,
        camp: 1,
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
      },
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
    expect(realm.buildings).toEqual({
      house: 3,
      wheatFarm: 2,
      camp: 1,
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
    });
    expect(realm.storehouse).toBe(0);
    expect(realm.queue).toEqual([]);
    expect(realm.stores).toEqual({
      grain: 100,
      flour: 0,
      bread: 0,
      wood: 60,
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
    });
    expect(realm.goals).toEqual([]);
    expect(realm.chronicle).toEqual([]);
  });

  it('starts with 10 people: 6 farmers, 2 woodcutters, 2 idle (design §3, §4)', () => {
    const realm = createRealm(7);
    expect(realm.idle).toBe(2);
    expect(realm.jobs).toEqual({
      farmer: 6,
      miller: 0,
      baker: 0,
      woodcutter: 2,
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
    });
    expect(peopleLine(realm)).toBe('6 farmers, 2 woodcutters, 2 idle');
    expect(housingCap(realm)).toBe(15);
  });

  it('has none of the parked systems', () => {
    const keys = Object.keys(createRealm(7));
    for (const parked of [
      'soldiers',
      'traits',
      'slots',
      'offers',
      'challenge',
      'trader',
      'desertion',
      'annexedHousing',
    ])
      expect(keys).not.toContain(parked);
    expect(Object.keys(createRealm(7).stores)).toEqual([...RESOURCES]);
  });

  it('stores the seed as an unsigned 32-bit integer', () => {
    expect(createRealm(-1).seed).toBe(0xffffffff);
    expect(createRealm(2 ** 32 + 5).seed).toBe(5);
  });

  it('returns independent realms', () => {
    const a = createRealm(1);
    a.queue.push({
      building: 'house',
      count: 1,
      cost: {},
      work: 1,
      done: 0,
      started: false,
      waiting: false,
      by: 'command' as const,
      share: 0,
      lift: 0,
    });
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
      goals: ['people20' as const],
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
      jobs: {
        farmer: 9,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 0,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 0,
        keeper: 0,
        builder: 1,
        fletcher: 0,
        armourer: 0,
      },
    };
    // Wood sits at its cap for the whole run: a Storehouse petition would sink mood and
    // change the run, so one is held off with a cool-off that never ends (§8).
    full.refusedUntil = { ...full.refusedUntil, storehouse: Infinity, tavern: Infinity };
    let realm = full;
    for (let i = 0; i < 1000; i++) realm = tick(realm, 0.25);
    expect(realm.time).toBeCloseTo(250, 9);
    const once = tick(full, 250);
    for (const k of RESOURCES) expect(realm.stores[k]).toBeCloseTo(once.stores[k], 6);
  });
});

describe('jobs and places (design §4)', () => {
  /** `people` idle people in a realm with `farms` Wheat farms and `camps` camps, sorted. */
  const village = (people: number, farms: number, camps: number, queue: Realm['queue'] = []) =>
    sortJobs(
      {
        ...createRealm(1),
        idle: people,
        jobs: {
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
        },
        buildings: {
          house: 20,
          wheatFarm: farms,
          camp: camps,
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
        },
        queue,
      },
      queue.length > 0,
    );
  const site = {
    building: 'house' as const,
    count: 1,
    cost: {},
    work: 20,
    done: 0,
    started: false,
    waiting: false,
    by: 'command' as const,
    share: 0,
    lift: 0,
  };

  it('has 3 places per Wheat farm, 2 per camp, 2 + ⌊people / 10⌋ builders and no miners yet', () => {
    const realm = village(34, 4, 3);
    expect(places(realm, 'farmer')).toBe(12);
    expect(places(realm, 'woodcutter')).toBe(6);
    expect(places(realm, 'builder')).toBe(5);
    expect(places(realm, 'miner')).toBe(0);
  });

  it('fills farms for 1.1 × the grain needed first, then camps, then the spare farm places', () => {
    // 30 people eat 15 grain/s: ⌈16.5 / 1.5⌉ = 11 farmers, 6 woodcutters, 1 more farmer, 12 idle.
    const realm = village(30, 4, 3);
    expect(realm.jobs).toEqual({
      farmer: 12,
      miller: 0,
      baker: 0,
      woodcutter: 6,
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
    });
    expect(realm.idle).toBe(12);
  });

  it('feeds people before cutting wood when people are short', () => {
    // 3 people eat 1.5 grain/s: ⌈1.65 / 1.5⌉ = 2 farmers; the last one cuts wood.
    expect(village(3, 2, 1).jobs).toEqual({
      farmer: 2,
      miller: 0,
      baker: 0,
      woodcutter: 1,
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
    });
    // 1 person farms.
    expect(village(1, 2, 1).jobs).toEqual({
      farmer: 1,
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
    });
  });

  it('never puts more farmers than farm places', () => {
    const realm = village(40, 1, 1);
    expect(realm.jobs.farmer).toBe(3);
    expect(realm.jobs.woodcutter).toBe(2);
    expect(realm.idle).toBe(35);
  });

  it('takes builder places, after the farmers food needs, only while a site is queued', () => {
    // 10 people: 4 farmers for food, 3 builders, 2 woodcutters, 1 more farmer.
    const realm = village(10, 2, 1, [site]);
    expect(realm.jobs).toEqual({
      farmer: 5,
      miller: 0,
      baker: 0,
      woodcutter: 2,
      miner: 0,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      smith: 0,
      keeper: 0,
      builder: 3,
      fletcher: 0,
      armourer: 0,
    });
    expect(realm.idle).toBe(0);
    expect(village(10, 2, 1).jobs.builder).toBe(0);
  });

  it('needs fewer farmers while people eat flour', () => {
    const realm = { ...village(12, 4, 0), stores: { ...createRealm(1).stores, flour: 100 } };
    const sorted = sortJobs(realm, false);
    // No grain is eaten, so farmers only fill the spare places.
    expect(sorted.jobs.farmer).toBe(12);
    const busy = sortJobs({ ...realm, queue: [site] }, true);
    expect(busy.jobs.builder).toBe(3);
    expect(busy.jobs.farmer).toBe(9);
  });

  it('makes output only from filled places', () => {
    const none = village(10, 0, 0);
    expect(none.jobs).toEqual({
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
    });
    expect(none.idle).toBe(10);
    expect(rates(none).grain).toBeCloseTo(-5);
    expect(rates(none).wood).toBe(0);
  });

  it('re-sorts once a second: a newcomer waits idle until the next whole second', () => {
    const realm = {
      ...createRealm(1),
      idle: 10,
      jobs: {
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
      },
    };
    const quarter = tick(realm, 0.25);
    expect(quarter.idle).toBe(10);
    const second = tick(tick(tick(quarter, 0.25), 0.25), 0.25);
    expect(second.time).toBe(1);
    expect(second.jobs).toEqual(createRealm(1).jobs);
  });

  it('re-sorts as the realm changes: a queued site draws builders at the next second', () => {
    const realm = order({ ...createRealm(1), time: 0.75 }, 'house');
    expect(realm.jobs.builder).toBe(0);
    const next = tick(realm, 0.25);
    expect(next.jobs.builder).toBe(3);
  });

  it('gives the same assignment for the same seed and decisions', () => {
    let a = createRealm(9);
    let b = createRealm(9);
    for (let i = 0; i < 400; i++) {
      a = tick(i === 40 ? order(a, 'wheatFarm') : a, 0.25);
      b = tick(i === 40 ? order(b, 'wheatFarm') : b, 0.25);
    }
    expect(a.jobs).toEqual(b.jobs);
    expect(a.idle).toBe(b.idle);
    expect(sortJobs(a, true)).toEqual(sortJobs(a, true));
  });

  it('builds only with builders in builder places', () => {
    // 13 people have 3 builder places: 5 builders (people left since the re-sort) build 3 a second.
    const realm = {
      ...createRealm(1),
      idle: 0,
      jobs: {
        farmer: 6,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 0,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 0,
        keeper: 0,
        builder: 5,
        fletcher: 0,
        armourer: 0,
      },
    };
    expect(buildRate(realm)).toBe(3);
  });

  it('writes the People line: counts, singulars, idle, or no one', () => {
    const realm = createRealm(1);
    expect(
      peopleLine({
        ...realm,
        idle: 0,
        jobs: {
          farmer: 1,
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
          builder: 1,
          fletcher: 0,
          armourer: 0,
        },
      }),
    ).toBe('1 farmer, 1 builder');
    expect(
      peopleLine({
        ...realm,
        idle: 1,
        jobs: {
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
        },
      }),
    ).toBe('1 idle');
    expect(
      peopleLine({
        ...realm,
        idle: 0,
        jobs: {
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
        },
      }),
    ).toBe('No one');
  });
});

describe('growth (design §4)', () => {
  const run = (realm: Realm, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.25) realm = tick(realm, 0.25);
    return realm;
  };
  /** `realm` with no wood and no camp, so people can't build more Houses (§6) and housing holds. */
  const still = (realm: Realm): Realm => ({
    ...realm,
    stores: { ...realm.stores, wood: 0 },
    buildings: { ...realm.buildings, camp: 0 },
  });

  it('starts with 10 people under a cap of 15', () => {
    const realm = createRealm(1);
    expect(population(realm)).toBe(10);
    expect(housingCap(realm)).toBe(15);
  });

  it('adds one idle peasant every 4 s below the cap', () => {
    const start = createRealm(1);
    expect(run(start, 3.75).idle).toBe(2);
    expect(run(start, 4).idle).toBe(3);
    expect(run(start, 8).idle).toBe(4);
  });

  it('stops at the housing cap', () => {
    const realm = run(still(createRealm(1)), 60);
    expect(population(realm)).toBe(15);
  });

  it('does not grow when already at the cap', () => {
    const full = still({ ...createRealm(1), idle: 7 });
    expect(population(run(full, 20))).toBe(15);
  });

  it('grows one below the cap, then stops', () => {
    const almost = still({ ...createRealm(1), idle: 6 });
    expect(population(run(almost, 20))).toBe(15);
  });

  it('raises the cap by 5 per house', () => {
    // 4 Wheat farms feed the full 20, so the realm never starves on the way up.
    const realm = still({
      ...createRealm(3),
      buildings: {
        house: 4,
        wheatFarm: 4,
        camp: 1,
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
      },
    });
    expect(housingCap(realm)).toBe(20);
    // Events can take people away again (Plague, §12), so the check is the peak.
    let peak = 0;
    let r = realm;
    for (let i = 0; i < 100 / 0.25; i++) {
      r = tick(r, 0.25);
      peak = Math.max(peak, population(r));
    }
    expect(peak).toBe(20);
  });

  it('needs more than 5 grain', () => {
    // 2 farmers feed 6 people exactly: grain holds at 5 (untimed: no re-sort).
    const hungry = {
      ...createRealm(1),
      stores: {
        grain: 5,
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
      },
      idle: 3,
      jobs: {
        farmer: 2,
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
        builder: 1,
        fletcher: 0,
        armourer: 0,
      },
    };
    expect(untimed(hungry, 20).idle).toBe(3);
  });

  it('restarts the 4 s wait after the cap opens', () => {
    const full = run(still({ ...createRealm(1), idle: 7 }), 10);
    expect(full.growth).toBe(0);
    const opened = { ...full, idle: full.idle - 1 };
    expect(population(run(opened, 3.75))).toBe(14);
    expect(population(run(opened, 4))).toBe(15);
  });

  it('grows with grain just above 5', () => {
    // 3 farmers feed 9 people exactly: grain holds at 5.01 (untimed: no re-sort).
    const fed = {
      ...createRealm(1),
      stores: {
        grain: 5.01,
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
      },
      idle: 4,
      jobs: {
        farmer: 3,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
    };
    expect(rates(fed).grain).toBeCloseTo(0);
    expect(untimed(fed, 4).idle).toBe(5);
  });

  it('empties the bank when grain falls to 5 mid-wait', () => {
    // No farmers: 6 people eat 3 grain/s, so 5.5 grain drops to 4.75 in one step.
    const hungry = {
      ...createRealm(1),
      idle: 3,
      stores: {
        grain: 5.5,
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
      },
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 0,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 0,
        keeper: 0,
        builder: 1,
        fletcher: 0,
        armourer: 0,
      },
      growth: 3,
    };
    const next = tick(hungry, 0.25);
    expect(next.stores.grain).toBeCloseTo(4.75);
    expect(next.growth).toBe(0);
    expect(next.idle).toBe(3);
  });

  it('resumes growth when a house raises the cap mid-run', () => {
    const full = run(still(createRealm(1)), 60);
    expect(population(full)).toBe(15);
    // Crowded for a minute, mood has sunk; put it back to Content so growth runs at × 1 (§7).
    const built = {
      ...full,
      mood: 60,
      buildings: { ...full.buildings, house: full.buildings.house + 1 },
    };
    expect(population(run(built, 4))).toBe(16);
  });

  it('a single 8 s step adds two peasants', () => {
    expect(tick(createRealm(1), 8).idle).toBe(4);
  });
});

describe('starvation (design §4)', () => {
  const run = untimed;
  const empty = {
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
  };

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
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
    };
    expect(shortfall(starving)).toBe(1);
    expect(population(run(starving, 3.75))).toBe(6);
    expect(population(run(starving, 4))).toBe(5);
    expect(population(run(starving, 8))).toBe(4);
    expect(population(run(starving, 16))).toBe(2);
  });

  it('at s = 0.1 one person leaves every 40 s', () => {
    // 10 civilians eat 5 food/s, 3 farmers make 4.5: s = 0.1. Once one leaves, 9 eat 4.5 and s = 0.
    // Mood starts high enough that hunger's pull (§7) leaves it Content, so work stays × 1.
    const short = {
      ...createRealm(1),
      mood: 79,
      stores: { ...empty },
      idle: 5,
      jobs: {
        farmer: 3,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
    };
    expect(shortfall(short)).toBeCloseTo(0.1);
    expect(population(run(short, 39.5))).toBe(10);
    const after = run(short, 40.25);
    expect(population(after)).toBe(9);
    expect(shortfall(after)).toBe(0);
    expect(population(run(after, 60))).toBe(9);
  });

  it('loses idle, miners, woodcutters, then builders (design §4)', () => {
    let realm: Realm = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 1,
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 1,
        miner: 1,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 0,
        keeper: 0,
        builder: 1,
        fletcher: 0,
        armourer: 0,
      },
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
    expect(lost).toEqual(['idle', 'miner', 'woodcutter', 'builder']);
    expect(population(realm)).toBe(0);
  });

  it('cuts wood and ore by (1 − s) but not farming', () => {
    // 6 civilians eat 3, 1 farmer makes 1.5: s = 0.5.
    const realm = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 1,
      jobs: {
        farmer: 1,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 2,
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
      },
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
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
      // No Wheat farm, so the once-a-second re-sort leaves no one farming.
      buildings: {
        house: 3,
        wheatFarm: 0,
        camp: 1,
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
      },
    };
    expect(tick(starving, 8).idle).toBe(2);
  });

  it('does not grow while hungry', () => {
    const starving = {
      ...createRealm(1),
      stores: { ...empty },
      idle: 4,
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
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
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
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
      stores: {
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
      },
      jobs: {
        farmer: 0,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 2,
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
      },
    };
    const realm = run(doomed, 200);
    for (const k of RESOURCES) expect(realm.stores[k]).toBeGreaterThanOrEqual(0);
    expect(population(realm)).toBe(0);
    expect(realm.idle).toBe(0);
    expect(Object.values(realm.jobs).every((n) => n === 0)).toBe(true);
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
      jobs: {
        farmer: 20,
        miller: 0,
        baker: 0,
        woodcutter: 10,
        miner: 10,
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
      },
    };
    const next = untimed(realm, 1000);
    expect(next.stores).toEqual({
      grain: 300,
      flour: 0,
      bread: 0,
      wood: 200,
      ore: 100,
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
    });
    expect(untimed(next, 10).stores).toEqual(next.stores);
  });

  it('clamps a store already over its cap down to the cap', () => {
    const over = {
      ...createRealm(1),
      stores: {
        grain: 900,
        flour: 900,
        bread: 900,
        wood: 900,
        ore: 900,
        stone: 900,
        hops: 900,
        ale: 900,
        apples: 900,
        horses: 900,
        tools: 900,
        gold: 900,
        spears: 900,
        bows: 900,
        crossbows: 900,
        halberds: 900,
        swords: 900,
        shields: 900,
        armour: 900,
      },
    };
    expect(tick(over, 0.25).stores).toEqual(storeCaps(over));
  });

  it('uses the caps of the current Storehouse level', () => {
    const realm = {
      ...createRealm(1),
      storehouse: 2,
      // 12 farmers feed all 36 people, so starvation never cuts wood.
      jobs: {
        farmer: 12,
        miller: 0,
        baker: 0,
        woodcutter: 20,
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
      },
    };
    expect(untimed(realm, 1000).stores.wood).toBe(1500);
  });
});

describe('Storehouse (design §5)', () => {
  const rich = (level: number): Realm => ({
    ...createRealm(1),
    // Storehouse level 2 and up need a Mine (§5).
    buildings: { ...createRealm(1).buildings, mine: 1 },
    storehouse: level,
    stores: { ...storehouseLevel(level).caps },
  });

  it('matches the design table for levels 0–3', () => {
    expect(STOREHOUSE.map((l) => l.caps)).toEqual([
      {
        grain: 300,
        flour: 150,
        bread: 150,
        wood: 200,
        ore: 100,
        stone: 150,
        hops: 100,
        ale: 100,
        apples: 100,
        horses: 100,
        tools: 30,
        gold: 100,
        spears: 100,
        bows: 100,
        crossbows: 100,
        halberds: 100,
        swords: 100,
        shields: 100,
        armour: 100,
      },
      {
        grain: 800,
        flour: 400,
        bread: 400,
        wood: 500,
        ore: 250,
        stone: 400,
        hops: 250,
        ale: 250,
        apples: 250,
        horses: 250,
        tools: 75,
        gold: 250,
        spears: 250,
        bows: 250,
        crossbows: 250,
        halberds: 250,
        swords: 250,
        shields: 250,
        armour: 250,
      },
      {
        grain: 2000,
        flour: 1000,
        bread: 1000,
        wood: 1500,
        ore: 600,
        stone: 1000,
        hops: 600,
        ale: 600,
        apples: 600,
        horses: 600,
        tools: 180,
        gold: 600,
        spears: 600,
        bows: 600,
        crossbows: 600,
        halberds: 600,
        swords: 600,
        shields: 600,
        armour: 600,
      },
      {
        grain: 5000,
        flour: 2500,
        bread: 2500,
        wood: 4000,
        ore: 1500,
        stone: 2500,
        hops: 1500,
        ale: 1500,
        apples: 1500,
        horses: 1500,
        tools: 450,
        gold: 1500,
        spears: 1500,
        bows: 1500,
        crossbows: 1500,
        halberds: 1500,
        swords: 1500,
        shields: 1500,
        armour: 1500,
      },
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
      caps: {
        grain: 15000,
        flour: 7500,
        bread: 7500,
        wood: 12000,
        ore: 4500,
        stone: 7500,
        hops: 4500,
        ale: 4500,
        apples: 4500,
        horses: 4500,
        tools: 1350,
        gold: 4500,
        spears: 4500,
        bows: 4500,
        crossbows: 4500,
        halberds: 4500,
        swords: 4500,
        shields: 4500,
        armour: 4500,
      },
      cost: { wood: 3240, ore: 360 },
    });
    expect(storehouseLevel(5).caps.grain).toBe(45000);
    expect(storehouseLevel(5).cost).toEqual({ wood: 9720, ore: 1080 });
  });

  it('upgrades level by level through the queue, paying as work starts and raising caps when done', () => {
    for (let level = 0; level <= 4; level++) {
      const before = rich(level);
      const cost = orderCost(before, 'storehouse');
      expect(cost).toEqual(storehouseLevel(level + 1).cost);
      const ordered = order(before, 'storehouse');
      expect(ordered.storehouse).toBe(level);
      expect(ordered.stores).toEqual(before.stores);
      const working = construct(ordered, 1);
      expect(storeCaps(working)).toEqual(storeCaps(before));
      const after = finishAll(working);
      expect(after.storehouse).toBe(level + 1);
      for (const k of RESOURCES) {
        expect(working.stores[k]).toBe(before.stores[k] - (cost[k] ?? 0));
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

  it('charges 120 wood for level 1, when work starts', () => {
    const after = order(
      {
        ...createRealm(1),
        stores: {
          grain: 0,
          flour: 0,
          bread: 0,
          wood: 120,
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
        },
      },
      'storehouse',
    );
    const site = { building: 'storehouse', count: 1, cost: { wood: 120 }, work: 30, done: 0 };
    expect(after.queue).toEqual([
      { ...site, started: false, waiting: false, by: 'command' as const, share: 0, lift: 0 },
    ]);
    expect(after.stores.wood).toBe(120);
    expect(construct(after, 1).stores.wood).toBe(0);
  });

  it('queues a level without the stores, but not one that costs more than a cap', () => {
    const poor = {
      ...createRealm(1),
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 59,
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
      },
    };
    const queued = order(poor, 'storehouse');
    expect(queued.queue).toHaveLength(1);
    expect(queued.stores).toEqual(poor.stores);
    // Level 2 costs 360 wood, over the level-0 wood cap of 200: it can't be paid until level 1 stands.
    expect(canOrder(queued, 'storehouse')).toBe(false);
    expect(order(queued, 'storehouse')).toBe(queued);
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
    });
    expect(canAfford(realm, { wood: 60, ore: 1 })).toBe(false);
    expect(pay(realm, { wood: 60, ore: 1 })).toBe(realm);
  });

  it("can't pay a cost above the store cap, however long you wait", () => {
    const realm = {
      ...createRealm(1),
      jobs: {
        farmer: 4,
        miller: 0,
        baker: 0,
        woodcutter: 6,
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
      },
    };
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

  it('every House costs 25 wood and 20 work, however many are built', () => {
    expect(costs('house')).toEqual(Array(6).fill({ wood: 25 }));
    expect(works('house')).toEqual(Array(6).fill(20));
  });

  it('orders without the stores: the site waits for its cost (§6)', () => {
    const realm = { ...createRealm(1), storehouse: 1 };
    const noWood = { ...realm, stores: { ...realm.stores, wood: 24 } };
    const ordered = order(noWood, 'house');
    expect(ordered.queue).toHaveLength(1);
    expect(ordered.stores).toEqual(noWood.stores);
    expect(canStart(ordered, 0)).toBe(false);
    // Each good in the cost must be covered: wood alone isn't enough to start.
    const noOre = { ...realm, stores: { ...realm.stores, wood: 500, ore: 39 } };
    expect(canStart(order(noOre, 'storehouse'), 0)).toBe(false);
  });

  it('does not mutate its input', () => {
    const realm = order(createRealm(1), 'house');
    const before = structuredClone(realm);
    order(realm, 'house');
    cancelOrder(realm, 0);
    tick(realm, 30);
    expect(realm).toEqual(before);
  });

  it('House adds 5 housing', () => {
    expect(housingCap(owning('house', 2))).toBe(10);
    expect(housingCap(createRealm(1))).toBe(15);
  });
});

describe('construction queue (design §5)', () => {
  /** A realm with `builders` builders (20 people or more, so 4 builder places) and room to pay for anything early. */
  const crew = (builders: number): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      idle: 12,
      jobs: { ...realm.jobs, builder: builders },
      stores: {
        grain: 200,
        flour: 0,
        bread: 0,
        wood: 200,
        ore: 50,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        tools: 0,
        gold: 50,
        spears: 50,
        bows: 50,
        crossbows: 50,
        halberds: 50,
        swords: 50,
        shields: 50,
        armour: 50,
      },
    };
  };
  /** `seconds` of play in the loop's 0.25 s steps, untimed so the builders set here stay put. */
  const play = untimed;

  it('One House (20 work) finishes after 20 s with one builder and after 5 s with four', () => {
    const one = order(crew(1), 'house');
    expect(play(one, 19.75).buildings.house).toBe(3);
    expect(play(one, 20).buildings.house).toBe(4);
    expect(play(one, 20).queue).toEqual([]);
    const four = order(crew(4), 'house');
    expect(play(four, 4.75).buildings.house).toBe(3);
    expect(play(four, 5).buildings.house).toBe(4);
  });

  it('does not move with no builders', () => {
    const idle = order(crew(0), 'house');
    const later = play(idle, 100);
    expect(later.buildings.house).toBe(3);
    expect(later.queue).toEqual(idle.queue);
    expect(timeLeft(idle)).toBeNull();
  });

  it('puts all builders on the first order and carries leftover work to the next', () => {
    let realm = order(order(crew(2), 'house'), 'house'); // 20 + 20 work
    expect(realm.queue.map((o) => o.work)).toEqual([20, 20]);
    realm = play(realm, 15); // 30 work: the first is done, 10 goes to the second
    expect(realm.buildings.house).toBe(4);
    expect(realm.queue).toHaveLength(1);
    expect(realm.queue[0]!.done).toBeCloseTo(10);
  });

  it('works at (1 − s) while starving', () => {
    const starving = {
      ...crew(4),
      idle: 13,
      jobs: {
        farmer: 1,
        miller: 0,
        baker: 0,
        woodcutter: 2,
        miner: 0,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 0,
        keeper: 0,
        builder: 4,
        fletcher: 0,
        armourer: 0,
      },
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 200,
        ore: 50,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        tools: 0,
        gold: 50,
        spears: 50,
        bows: 50,
        crossbows: 50,
        halberds: 50,
        swords: 50,
        shields: 50,
        armour: 50,
      },
    };
    const s = shortfall(starving);
    expect(s).toBeGreaterThan(0);
    expect(buildRate(starving)).toBeCloseTo(4 * (1 - s));
  });

  it('fixes cost and build work when ordered', () => {
    const realm = order(crew(1), 'storehouse');
    const more = { ...realm, storehouse: 3 };
    const first = { building: 'storehouse', count: 1, cost: { wood: 120 }, work: 30, done: 0 };
    expect(more.queue[0]).toEqual({
      ...first,
      started: false,
      waiting: false,
      by: 'command' as const,
      share: 0,
      lift: 0,
    });
    expect(orderCost(more, 'storehouse')).toEqual(storehouseLevel(5).cost);
  });

  it(`refuses order ${QUEUE_MAX + 1}`, () => {
    let realm = {
      ...crew(1),
      storehouse: 3,
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 6000,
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
      },
    };
    for (let i = 0; i < QUEUE_MAX; i++) realm = order(realm, 'house');
    expect(realm.queue).toHaveLength(QUEUE_MAX);
    expect(canOrder(realm, 'house')).toBe(false);
    expect(order(realm, 'house')).toBe(realm);
  });

  it('cancel refunds exactly what was paid', () => {
    const before = crew(1);
    const ordered = order(order(before, 'house'), 'storehouse');
    const cancelled = cancelOrder(cancelOrder(ordered, 1), 0);
    expect(cancelled.stores).toEqual(before.stores);
    expect(cancelled.queue).toEqual([]);
  });

  it('loses a refund over the store cap', () => {
    const ordered = construct(order(crew(1), 'house'), 1); // started: 175 wood left of a 200 cap
    const full = { ...ordered, stores: { ...ordered.stores, wood: 190 } };
    expect(cancelOrder(full, 0).stores.wood).toBe(200);
  });

  /** A Storehouse level site as a hand-edited save could hold it: two levels can't be ordered at once (§3 caps). */
  const level = (wood: number, ore: number) => ({
    building: 'storehouse' as const,
    count: 1,
    cost: { wood, ore },
    work: 60,
    done: 0,
    started: false,
    waiting: false,
    by: 'command' as const,
    share: 0,
    lift: 0,
  });

  it('cancelling a level also cancels higher levels queued after it', () => {
    let realm: Realm = {
      ...crew(1),
      buildings: { ...crew(1).buildings, mine: 1 },
      storehouse: 1,
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 500,
        ore: 250,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        tools: 0,
        gold: 250,
        spears: 250,
        bows: 250,
        crossbows: 250,
        halberds: 250,
        swords: 250,
        shields: 250,
        armour: 250,
      },
    };
    realm = order(realm, 'house');
    realm = order(realm, 'storehouse'); // level 2: 360 wood, 40 ore, ahead of the House (§9)
    // Level 3 (1,080 wood) costs more than the level-1 wood cap of 500: it can't be ordered yet.
    expect(canOrder(realm, 'storehouse')).toBe(false);
    realm = { ...realm, queue: [...realm.queue, level(1080, 120)] };
    const cancelled = cancelOrder(realm, 0);
    expect(cancelled.queue.map((o) => o.building)).toEqual(['house']);
    // Nothing was taken, so nothing comes back.
    expect(cancelled.stores).toEqual(realm.stores);
    expect(lines(cancelled).slice(-2)).toEqual([
      'Cancelled Storehouse level 2.',
      'Cancelled Storehouse level 3.',
    ]);
  });

  it('cancelling a higher level keeps the lower one', () => {
    const realm: Realm = {
      ...crew(1),
      buildings: { ...crew(1).buildings, mine: 1 },
      storehouse: 1,
      queue: [level(360, 40), level(1080, 120)],
    };
    expect(cancelOrder(realm, 1).queue).toEqual([realm.queue[0]]);
  });

  it('cancelling one House leaves the others', () => {
    const realm = order(order(order(crew(1), 'house'), 'house'), 'house');
    expect(cancelOrder(realm, 1).queue).toEqual([realm.queue[0], realm.queue[2]]);
  });

  it('ignores a cancel of an order that does not exist', () => {
    const realm = order(crew(1), 'house');
    for (const i of [-1, 1, 0.5, NaN]) expect(cancelOrder(realm, i)).toBe(realm);
  });

  it('House, Wheat farm, camp, Mill, Mine and Storehouse level 1 need nothing, the Bakery a Mill', () => {
    for (const c of CONSTRUCTIONS) {
      if (!['bakery', 'brewery', 'blacksmith', 'barracks', 'armory', 'stable', 'wall'].includes(c))
        expect(unmetNeeds(crew(0), c)).toEqual([]);
    }
    expect(needText({ building: 'wheatFarm', level: 1 })).toBe('Wheat farm');
    expect(needText({ building: 'storehouse', level: 2 })).toBe('Storehouse level 2');
    expect(needText({ people: 15 })).toBe('15 people');
  });

  it('tops each construction at its maximum', () => {
    expect(CONSTRUCTIONS.map((c) => CONSTRUCTION_INFO[c].max)).toEqual([
      ...Array(20).fill(Infinity),
      STOREHOUSE_MAX,
      WALL.max,
    ]);
  });

  it(`stops the Storehouse at level ${STOREHOUSE_MAX}, queued levels counting`, () => {
    const rich = {
      ...crew(1),
      buildings: { ...crew(1).buildings, mine: 1 },
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 1e300,
        ore: 1e300,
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
      },
    };
    const ordered = order({ ...rich, storehouse: STOREHOUSE_MAX - 1 }, 'storehouse');
    expect(ordered.queue).toHaveLength(1);
    expect(canOrder(ordered, 'storehouse')).toBe(false);
    expect(canOrder({ ...rich, storehouse: STOREHOUSE_MAX }, 'storehouse')).toBe(false);
  });

  it('shows each order with its progress and time left at the current builders', () => {
    let realm = { ...crew(2), buildings: { ...crew(2).buildings, house: 1 } };
    realm = order(order(realm, 'storehouse'), 'house');
    realm = play(realm, 4); // 8 of the House's 20 work
    expect(queueView(realm)).toEqual([
      { label: 'House', by: 'command', done: 8, work: 20, secondsLeft: 6, waitsFor: null },
      {
        label: 'Storehouse level 1',
        by: 'command',
        done: 0,
        work: 30,
        secondsLeft: 21,
        waitsFor: null,
      },
    ]);
    const short = { ...realm, stores: { ...realm.stores, wood: 100 } };
    expect(queueView(short)[1]!.waitsFor).toBe('wood: 100 / 120');
    const none = { ...realm, jobs: { ...realm.jobs, builder: 0 } };
    expect(queueView(none).map((o) => o.secondsLeft)).toEqual([null, null]);
    expect(built(finishAll(realm), 'storehouse')).toBe(1);
  });

  it('keeps the queue through a long tick with events while no one is free to build', () => {
    // One farmer with no housing to grow into: food takes the only person, so no builder.
    const lone = {
      ...crew(0),
      idle: 0,
      jobs: {
        farmer: 1,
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
      },
      buildings: {
        house: 0,
        wheatFarm: 1,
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
      },
    };
    const realm = order(lone, 'house');
    const later = tick(realm, 1000);
    expect(later.jobs.builder).toBe(0);
    expect(later.queue).toEqual(realm.queue);
  });
});

describe('build counts (design §5)', () => {
  /** A realm with room and stores for anything. */
  const rich = (): Realm => {
    const realm = createRealm(1);
    return {
      ...realm,
      buildings: { ...realm.buildings, mine: 1 },
      storehouse: 3,
      idle: 0,
      jobs: { ...realm.jobs, builder: 1 },
      stores: {
        grain: 1000,
        flour: 0,
        bread: 0,
        wood: 4000,
        ore: 1000,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        tools: 0,
        gold: 1000,
        spears: 1000,
        bows: 1000,
        crossbows: 1000,
        halberds: 1000,
        swords: 1000,
        shields: 1000,
        armour: 1000,
      },
    };
  };

  it('costs and works count × the one-building price', () => {
    const realm = rich();
    expect(orderCost(realm, 'house', 3)).toEqual({ wood: 75 });
    expect(orderWork(realm, 'house', 3)).toBe(60);
    expect(orderCost(realm, 'house')).toEqual(orderCost(realm, 'house', 1));
  });

  it('keeps the price flat however many are built or queued', () => {
    const realm = { ...rich(), buildings: { ...rich().buildings, house: 9 } };
    expect(orderCost(realm, 'house', 2)).toEqual({ wood: 50 });
    expect(orderWork(realm, 'house', 2)).toBe(40);
    const queued = order(realm, 'house', 5);
    expect(orderCost(queued, 'house', 2)).toEqual({ wood: 50 });
  });

  it(`takes up to ${BUILD_MAX} in one order and pays count × cost when work starts`, () => {
    const realm = rich();
    const next = order(realm, 'house', BUILD_MAX);
    expect(next.queue).toEqual([
      {
        building: 'house',
        count: BUILD_MAX,
        cost: { wood: 250 },
        work: 200,
        done: 0,
        started: false,
        waiting: false,
        by: 'command' as const,
        share: 0,
        lift: 0,
      },
    ]);
    expect(construct(next, 1).stores.wood).toBe(realm.stores.wood - 250);
  });

  it('prices a count above the maximum as the maximum, but refuses to order it', () => {
    const realm = rich();
    expect(orderCost(realm, 'house', BUILD_MAX + 1)).toEqual(orderCost(realm, 'house', BUILD_MAX));
    expect(orderWork(realm, 'house', BUILD_MAX + 1)).toBe(orderWork(realm, 'house', BUILD_MAX));
    expect(canOrder(realm, 'house', BUILD_MAX + 1)).toBe(false);
    expect(order(realm, 'house', BUILD_MAX + 1)).toBe(realm);
  });

  it.each([Number.NaN, 0, -1, 1.5, BUILD_MAX + 1, Infinity, -Infinity])(
    'refuses a count of %s and leaves the realm and its stores alone',
    (count) => {
      const realm = rich();
      expect(canOrder(realm, 'house', count)).toBe(false);
      expect(order(realm, 'house', count)).toBe(realm);
    },
  );

  it('prices an invalid count as one, so the panel never shows NaN or 0', () => {
    const realm = rich();
    for (const count of [Number.NaN, 0, -1, 1.5]) {
      expect(orderCost(realm, 'house', count)).toEqual({ wood: 25 });
      expect(orderWork(realm, 'house', count)).toBe(20);
    }
  });

  it('queues a count the stores cannot pay yet; it starts once they can', () => {
    const realm = { ...rich(), stores: { ...rich().stores, wood: 74 } };
    const ordered = order(realm, 'house', 3);
    expect(ordered.queue[0]).toMatchObject({ count: 3, cost: { wood: 75 }, started: false });
    expect(canStart(ordered, 0)).toBe(false);
    expect(canStart({ ...ordered, stores: { ...ordered.stores, wood: 75 } }, 0)).toBe(true);
  });

  it('refuses a count whose cost is above the store cap', () => {
    // 10 Houses cost 250 wood; a level 0 Storehouse holds 200.
    const realm = { ...rich(), storehouse: 0, stores: { ...rich().stores, wood: 200 } };
    expect(canOrder(realm, 'house', 8)).toBe(true);
    expect(canOrder(realm, 'house', 10)).toBe(false);
  });

  it('counts every queued unit towards the room left below the max', () => {
    const queued = order(order(rich(), 'house', 10), 'house', 10);
    expect(queued.queue).toHaveLength(2);
    expect(queued.queue.reduce((n, o) => n + o.count, 0)).toBe(20);
    expect(atMax(queued, 'house')).toBe(false);
  });

  it('takes a level as one whatever the count', () => {
    const realm = rich();
    const next = order(realm, 'storehouse', 3);
    expect(next.queue).toHaveLength(1);
    expect(next.queue[0]!.count).toBe(1);
    expect(next.queue[0]!.cost).toEqual(orderCost(realm, 'storehouse', 1));
    expect(orderCost(realm, 'storehouse', 3)).toEqual(orderCost(realm, 'storehouse', 1));
  });

  it('fills the queue with one order per call, however many it builds', () => {
    let realm = rich();
    for (let i = 0; i < QUEUE_MAX; i++) realm = order(realm, 'house', BUILD_MAX);
    expect(realm.queue).toHaveLength(QUEUE_MAX);
    expect(canOrder(realm, 'house', 1)).toBe(false);
  });

  it('labels the order "a House" or "3 Houses" in the Chronicle and the queue', () => {
    const one = order(rich(), 'house', 1);
    expect(lines(one).at(-1)).toBe('Ordered a House.');
    const three = order(one, 'house', 3);
    expect(lines(three).at(-1)).toBe('Ordered 3 Houses.');
    expect(queueView(three).map((o) => o.label)).toEqual(['3 Houses', 'House']);
    expect(lines(order(rich(), 'house', 10)).at(-1)).toBe('Ordered 10 Houses.');
  });

  it('finishing a count order builds all of them at once and writes "Built 3 Houses."', () => {
    const ordered = order(rich(), 'house', 3);
    const done = finishAll(ordered);
    expect(done.buildings.house).toBe(6);
    expect(done.queue).toEqual([]);
    expect(lines(done)).toContain('Built 3 Houses.');
    expect(housingCap(done)).toBe(housingCap(rich()) + 15);
    expect(lines(finishAll(order(rich(), 'house', 1)))).toContain('Built a House.');
  });

  it('does not add any of the order before its work is done', () => {
    const ordered = order(rich(), 'house', 3);
    const part = construct(ordered, 59);
    expect(part.buildings.house).toBe(3);
    expect(part.queue[0]).toMatchObject({ count: 3, done: 59 });
    const done = construct(part, 1);
    expect(done.buildings.house).toBe(6);
  });

  it('builds on top of what stands: 3 Houses, 2 more, then 3 more make 8', () => {
    const realm = finishAll(order(finishAll(order(rich(), 'house', 2)), 'house', 3));
    expect(realm.buildings.house).toBe(8);
  });

  it('cancelling a count order refunds its whole cost and writes "Cancelled 3 Houses."', () => {
    const realm = rich();
    const ordered = construct(order(realm, 'house', 3), 1);
    expect(ordered.stores.wood).toBe(realm.stores.wood - 75);
    const back = cancelOrder(ordered, 0);
    expect(back.stores).toEqual(realm.stores);
    expect(back.queue).toEqual([]);
    expect(lines(back).at(-1)).toBe('Cancelled 3 Houses.');
  });

  it('cancelling a count order leaves the other orders and their prices alone', () => {
    const realm = rich();
    // The newest command is first and started (100 wood taken); the others have taken nothing.
    const ordered = construct(order(order(order(realm, 'house', 2), 'house', 3), 'house', 4), 1);
    const back = cancelOrder(ordered, 1);
    expect(back.queue.map((o) => [o.building, o.count])).toEqual([
      ['house', 4],
      ['house', 2],
    ]);
    expect(back.stores.wood).toBe(realm.stores.wood - 100);
    expect(lines(back).at(-1)).toBe('Cancelled 3 Houses.');
  });

  it('shows a count order in the queue with its summed work and time left', () => {
    const realm = order(rich(), 'house', 3);
    expect(queueView(realm)).toEqual([
      { label: '3 Houses', by: 'command', done: 0, work: 60, secondsLeft: 60, waitsFor: null },
    ]);
  });

  it('does not mutate its input', () => {
    const realm = rich();
    const before = structuredClone(realm);
    cancelOrder(finishAll(order(realm, 'house', 4)), 0);
    expect(realm).toEqual(before);
  });
});

describe('people build basic needs (design §6)', () => {
  const at = (fields: Partial<Realm>): Realm => ({ ...createRealm(1), ...fields });
  const kinds = (r: Realm) => r.queue.map((o) => o.building);
  const wood = (n: number) => ({ ...createRealm(1).stores, wood: n });
  const levelSite = {
    building: 'storehouse' as const,
    count: 1,
    cost: { wood: 1 },
    work: 30,
    done: 0,
    started: false,
    waiting: false,
    by: 'command' as const,
    share: 0,
    lift: 0,
  };

  it('start nothing in the opening realm', () => {
    const realm = createRealm(1);
    expect(peopleBuild(realm)).toBe(realm);
  });

  it('start a House once population is at housing − 2', () => {
    const realm = at({ idle: 5 }); // 13 of 15
    expect(kinds(peopleBuild(realm))).toEqual(['house']);
    expect(lines(peopleBuild(realm))).toEqual(['People plan a House.']);
    expect(peopleBuild(at({ idle: 4 })).queue).toEqual([]); // 12 of 15
  });

  it('start a Wheat farm when every farm place is filled and grain plus flour fell', () => {
    expect(kinds(peopleBuild(at({ foodBefore: 101 })))).toEqual(['wheatFarm']);
    expect(peopleBuild(at({ foodBefore: 100 })).queue).toEqual([]);
    const spare = at({ foodBefore: 101, jobs: { ...createRealm(1).jobs, farmer: 5 } });
    expect(peopleBuild(spare).queue).toEqual([]);
  });

  it('start a camp when every camp place is filled and wood is under 30% of its cap', () => {
    expect(kinds(peopleBuild(at({ stores: wood(59) })))).toEqual(['camp']);
    expect(lines(peopleBuild(at({ stores: wood(59) })))).toEqual([
      "People plan a Woodcutter's camp.",
    ]);
    expect(peopleBuild(at({ stores: wood(60) })).queue).toEqual([]);
    const spare = at({ stores: wood(0), jobs: { ...createRealm(1).jobs, woodcutter: 1 } });
    expect(peopleBuild(spare).queue).toEqual([]);
  });

  it('queue Wheat farm, House, camp in that order, one of each, while the queue has room', () => {
    const all = at({ idle: 5, foodBefore: 1000, stores: wood(0) });
    const once = peopleBuild(all);
    expect(kinds(once)).toEqual(['wheatFarm', 'house', 'camp']);
    expect(once.queue.every((o) => !o.started && o.count === 1)).toBe(true);
    expect(peopleBuild(once)).toBe(once);
    const full = { ...all, queue: Array(QUEUE_MAX).fill(levelSite) };
    expect(peopleBuild(full)).toBe(full);
    const two = { ...all, queue: Array(QUEUE_MAX - 2).fill(levelSite) };
    expect(kinds(peopleBuild(two)).slice(-2)).toEqual(['wheatFarm', 'house']);
  });

  it('costs the same for every House, however many stand', () => {
    const many = at({
      idle: 5,
      buildings: {
        house: 40,
        wheatFarm: 2,
        camp: 1,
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
      },
    });
    expect(orderCost(many, 'house')).toEqual({ wood: 25 });
    expect(orderWork(many, 'house')).toBe(20);
  });

  it('grows the village: people plan, start and finish Houses, one site worked at a time', () => {
    let realm = createRealm(1);
    let worked = 0;
    for (let i = 0; i < 4 * 300; i++) {
      realm = tick(realm, 0.25);
      // A petition left waiting drags mood down (§7), so the lord grants each one.
      for (const p of realm.petitions) realm = grant(realm, p.building);
      worked = Math.max(worked, realm.queue.filter((o) => o.started).length);
    }
    expect(realm.buildings.house).toBeGreaterThan(3);
    expect(population(realm)).toBeGreaterThan(15);
    expect(worked).toBe(1);
    for (const line of ['People plan a House.', 'Work starts on a House.', 'Built a House.'])
      expect(lines(realm)).toContain(line);
  });
});

describe('building sites (design §6)', () => {
  const withWood = (n: number) => ({
    ...createRealm(1),
    stores: { ...createRealm(1).stores, wood: n },
  });

  it('takes the cost when work starts, not when queued', () => {
    const queued = order(createRealm(1), 'house');
    expect(queued.stores.wood).toBe(60);
    expect(queued.jobs.builder).toBe(0);
    // At the next whole second builders take their places; the step after, work starts.
    const sorted = tick({ ...queued, time: 0.75 }, 0.25);
    expect(sorted.jobs.builder).toBe(3);
    expect(sorted.queue[0]!.started).toBe(false);
    const working = tick(sorted, 0.25);
    expect(working.queue[0]).toMatchObject({
      started: true,
      waiting: false,
      by: 'command' as const,
      share: 0,
      lift: 0,
      done: 0.75,
    });
    // 25 taken; 2 woodcutters cut 0.4 wood in each step.
    expect(working.stores.wood).toBeCloseTo(60 + 0.8 - 25);
    expect(lines(working).at(-1)).toBe('Work starts on a House.');
  });

  it('waits while its cost is short, says so once, and draws no builders', () => {
    const poor = order(withWood(10), 'house');
    const once = everySecond(poor);
    expect(lines(once)).toEqual([
      'Ordered a House.',
      "People plan a Woodcutter's camp.",
      'The House waits for wood: 10 / 25.',
    ]);
    expect(once.queue[0]!.waiting).toBe(true);
    expect(once.jobs.builder).toBe(0);
    expect(lines(everySecond(once))).toEqual(lines(once));
    // Once the wood is in, builders come and work starts.
    const paid = everySecond({ ...once, stores: { ...once.stores, wood: 25 } });
    expect(paid.jobs.builder).toBe(3);
    expect(construct(paid, 1).queue[0]!.started).toBe(true);
  });

  it('says what a count or a level waits for', () => {
    const three = siteWaits(order(withWood(10), 'house', 3));
    expect(lines(three).at(-1)).toBe('3 Houses wait for wood: 10 / 75.');
    const level = {
      ...withWood(400),
      buildings: { ...createRealm(1).buildings, mine: 1 },
      storehouse: 1,
    };
    expect(lines(siteWaits(order(level, 'storehouse'))).at(-1)).toBe(
      'Storehouse level 2 waits for ore: 0 / 40.',
    );
    // A hand-edited cost reads as a short number, as other Chronicle lines do.
    const huge = { ...order(withWood(10), 'house'), queue: [] as Realm['queue'] };
    const site = { ...order(withWood(10), 'house').queue[0]!, cost: { wood: 1e300 } };
    expect(lines(siteWaits({ ...huge, queue: [site] })).at(-1)).toBe(
      'The House waits for wood: 10 / 1.00e+300.',
    );
  });

  it('works the next site whose cost is in store while the first waits', () => {
    // Storehouse level 1 (120 wood) waits; the House (25) behind it is worked.
    let realm = order(order(withWood(50), 'house'), 'storehouse');
    expect(activeSite(realm)).toBe(1);
    // The House is worked first, so it is done first: 20 work, then 30 more at 3 builders.
    // The level waiting for wood has no time; the House is worked first.
    const crewed = { ...realm, jobs: { ...realm.jobs, builder: 3 } };
    expect(queueView(crewed).map((o) => o.secondsLeft)).toEqual([null, 20 / 3]);
    const paid = { ...crewed, stores: { ...crewed.stores, wood: 500 } };
    // Once its wood is in, the level is the first that can start, so it goes first.
    expect(queueView(paid).map((o) => o.secondsLeft)).toEqual([30 / 3, 50 / 3]);
    realm = construct(realm, 1);
    expect(realm.queue.map((o) => o.started)).toEqual([false, true]);
    expect(realm.stores.wood).toBe(25);
  });

  it('finishes a started site before starting another', () => {
    const started = construct(order(order(withWood(50), 'house'), 'storehouse'), 1);
    const rich = { ...started, stores: { ...started.stores, wood: 200 } };
    // The Storehouse level could start now, but the House was started first.
    expect(activeSite(rich)).toBe(1);
    const built1 = construct(rich, 19);
    expect(built1.buildings.house).toBe(4);
    expect(built1.queue.map((o) => o.building)).toEqual(['storehouse']);
    const next = construct(built1, 1);
    expect(next.queue[0]!.started).toBe(true);
    expect(next.stores.wood).toBe(80);
  });

  it('starts a level only once the level below it stands or is done', () => {
    const level = (wood: number) => ({
      building: 'storehouse' as const,
      count: 1,
      cost: { wood },
      work: 30,
      done: 0,
      started: false,
      waiting: false,
      by: 'command' as const,
      share: 0,
      lift: 0,
    });
    const realm = { ...withWood(10), storehouse: 1, queue: [level(1000), level(1)] };
    expect(canStart(realm, 1)).toBe(false);
    expect(activeSite(realm)).toBe(-1);
  });

  it('loses work when no site can start', () => {
    const poor = order(withWood(0), 'house');
    expect(construct(poor, 5)).toBe(poor);
  });

  it('gives back on cancel only what a started site took', () => {
    const queued = order(createRealm(1), 'house');
    expect(cancelOrder(queued, 0).stores).toEqual(queued.stores);
    const started = construct(queued, 1);
    expect(started.stores.wood).toBe(35);
    expect(cancelOrder(started, 0).stores.wood).toBe(60);
    expect(lines(cancelOrder(started, 0)).at(-1)).toBe('Cancelled a House.');
  });

  it('writes sites planned, started, waiting, finished and cancelled as Buildings lines, and orders and cancels as Commands', () => {
    let realm = everySecond(order(withWood(10), 'house'));
    realm = construct({ ...realm, stores: { ...realm.stores, wood: 100 } }, 25);
    realm = cancelOrder(realm, 0);
    expect(lines(realm)).toEqual([
      'Ordered a House.',
      "People plan a Woodcutter's camp.",
      'The House waits for wood: 10 / 25.',
      'Work starts on a House.',
      'Built a House.',
      "Work starts on a Woodcutter's camp.",
      "Cancelled a Woodcutter's camp.",
    ]);
    expect(new Set(realm.chronicle.map((c) => c.kind))).toEqual(new Set(['buildings', 'commands']));
    expect(realm.chronicle.filter((c) => c.kind === 'commands').map((c) => c.text)).toEqual([
      'Ordered a House.',
      "Cancelled a Woodcutter's camp.",
    ]);
  });
});

describe('years (design §11)', () => {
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

describe('events (design §12)', () => {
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
      stores: {
        grain: 290,
        flour: 0,
        bread: 0,
        wood: 0,
        ore: 100,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        tools: 0,
        gold: 100,
        spears: 100,
        bows: 100,
        crossbows: 100,
        halberds: 100,
        swords: 100,
        shields: 100,
        armour: 100,
      },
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

  it('Plague is skipped while population ≤ 6', () => {
    const six = {
      ...base(),
      idle: 0,
      jobs: {
        farmer: 4,
        miller: 0,
        baker: 0,
        woodcutter: 2,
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
      },
    };
    expect(population(six)).toBe(6);
    expect(possibleEvents(six)).not.toContain('plague');
    expect(possibleEvents({ ...six, idle: 1 })).toContain('plague');
    // Every roll still lands one of the other events; none is a plague.
    for (const value of [0, 0.2, 0.4, 0.6, 0.8, 0.999999]) {
      const after = randomEvent(six, roll(value));
      expect(after.chronicle.filter((c) => c.kind === 'events')).toHaveLength(1);
      expect(after.chronicle.some((c) => /Plague/.test(c.text))).toBe(false);
    }
  });

  it("picks each of the design's ten events, equally likely", () => {
    // A Mine stands, so a Rich vein can happen, and 5 of 15 housing is free (§12).
    const realm = { ...base(), buildings: { ...base().buildings, mine: 1 } };
    expect(possibleEvents(realm)).toEqual([...EVENTS]);
    expect(EVENTS).toEqual([
      'harvest',
      'vein',
      'travellers',
      'festival',
      'merchant',
      'fire',
      'flood',
      'drought',
      'plague',
      'collapse',
    ]);
    const titles = EVENTS.map((_, i) => {
      const lines = randomEvent(realm, roll((i + 0.5) / EVENTS.length)).chronicle.filter(
        (c) => c.kind === 'events',
      );
      return lines.at(-1)!.text.split(':')[0];
    });
    expect(titles).toEqual([
      'Bountiful harvest',
      'Rich vein',
      'Travellers at the gate',
      'Festival',
      'Merchant',
      'Fire',
      'Flood',
      'Drought',
      'Plague',
      'Mine collapse',
    ]);
  });

  it('only the good events and the disasters happen while away (§11)', () => {
    expect([...GOOD_EVENTS]).toEqual(['harvest', 'vein']);
    expect([...AWAY_EVENTS]).toEqual([
      'harvest',
      'vein',
      'fire',
      'flood',
      'drought',
      'plague',
      'collapse',
    ]);
  });

  it('no event touches gold or rivals (§12)', () => {
    const realm = { ...base(), buildings: { ...base().buildings, mine: 1 } };
    for (const e of EVENTS) {
      const text = applyEvent(realm, e)
        .chronicle.map((c) => c.text)
        .join(' ');
      expect(text).not.toMatch(/gold|rival|soldier|raid/i);
    }
  });

  it('Travellers at the gate needs 3 free housing to open', () => {
    const realm = base();
    // Cap 15: 12 people leave 3 free, 13 leave 2.
    expect(possibleEvents({ ...realm, idle: realm.idle + 2 })).toContain('travellers');
    expect(possibleEvents({ ...realm, idle: realm.idle + 3 })).not.toContain('travellers');
  });

  it('tick runs one event every 25 s of game time, rolled on eventRng(seed, n)', () => {
    const realm = base();
    const events = (r: Realm) => r.chronicle.filter((c) => c.kind === 'events');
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
    const next = order(start(), 'house');
    expect(next.chronicle).toEqual([{ year: 3, kind: 'commands', text: 'Ordered a House.' }]);
  });

  it('writes orders placed, finished and cancelled', () => {
    let realm = start();
    realm = order(realm, 'house');
    realm = order(realm, 'storehouse');
    realm = order(realm, 'house');
    realm = order(realm, 'house');
    realm = cancelOrder(realm, 3);
    realm = finishAll(realm);
    expect(lines(realm)).toEqual([
      'Ordered a House.',
      'Ordered Storehouse level 1.',
      'Ordered a House.',
      'Ordered a House.',
      'Cancelled a House.',
      'Built a House.',
      'Built a House.',
      'Raised the Storehouse to level 1.',
      'Goal reached: Storehouse level 1.',
    ]);
  });

  it('writes events during tick, each in the year it landed', () => {
    const realm = { ...createRealm(5), time: 280, year: 36 };
    const next = tick(realm, 35);
    const yearAt = (t: number) => 1 + Math.floor(t / YEAR_SECONDS);
    // Events land at 300 s and 305 s... only the 300 s one falls in 280-315, then 325 is out.
    const events = next.chronicle.filter((c) => c.kind === 'events');
    expect(events.map((c) => c.year)).toEqual([yearAt(300)]);
  });

  it('writes nothing when an action does nothing', () => {
    const broke = {
      ...start(),
      stores: {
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
      },
    };
    let full = broke;
    for (let i = 0; i < QUEUE_MAX; i++) full = order(full, 'house');
    const quiet = { ...full, chronicle: [] };
    for (const r of [order(quiet, 'house'), order(broke, 'house', 0), cancelOrder(broke, 0)]) {
      expect(r.chronicle).toEqual([]);
    }
  });

  it(`keeps the latest ${CHRONICLE_MAX}, dropping the oldest`, () => {
    const old = Array.from({ length: CHRONICLE_MAX }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `old ${i}`,
    }));
    const next = order({ ...start(), chronicle: old }, 'house');
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle[0]!.text).toBe('old 1');
    expect(next.chronicle.at(-1)).toEqual({ year: 3, kind: 'commands', text: 'Ordered a House.' });
    expect(old).toHaveLength(CHRONICLE_MAX);
  });

  it(`trims a longer Chronicle to ${CHRONICLE_MAX} on the next line`, () => {
    const old = Array.from({ length: 250 }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `old ${i}`,
    }));
    const next = order({ ...start(), chronicle: old }, 'house');
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle[0]!.text).toBe('old 51');
  });

  it(`stays at ${CHRONICLE_MAX} over a long run`, () => {
    // Every petition refused for good, so no waiting petition sours the mood and the realm lives on.
    const first = createRealm(3);
    const refused = { ...first.refusedUntil };
    for (const c of CONSTRUCTIONS) refused[c] = Infinity;
    const next = tick({ ...first, refusedUntil: refused }, EVENT.every * 300);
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
      jobs: {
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
      },
    };
    const asked = {
      ...base,
      petitions: [{ building: 'storehouse' as const, backers: 2, timer: 0, waited: 0 }],
    };
    const cases: [Realm, Realm, string[]][] = [
      [order(base, 'house'), base, ['commands']],
      [order(base, 'storehouse'), base, ['commands']],
      [order(asked, 'storehouse'), asked, ['commands', 'petitions']],
      [cancelOrder(order(base, 'house'), 0), order(base, 'house'), ['commands']],
      [finishAll(order(base, 'house')), order(base, 'house'), ['buildings']],
      [refuse(asked, 'storehouse'), asked, ['petitions']],
      [applyEvent(base, 'harvest'), base, ['events']],
      [applyEvent({ ...base, idle: 10 }, 'plague'), base, ['events']],
      [applyEvent(base, 'vein'), base, ['events']],
      [randomEvent(base, rng), base, ['events']],
      [awaySummary(base, base, 3600), base, ['away']],
      [reachGoals({ ...base, storehouse: 1 }), base, ['realm']],
      [tick(nobody, 0.25), nobody, ['realm']],
      [fight(base, 1, { ...base.army, spearman: 2 }, false), base, ['army']],
    ];
    for (const [after, before, expected] of cases) expect(kinds(after, before)).toEqual(expected);
    const seen = new Set(cases.flatMap(([a, b]) => kinds(a, b)));
    expect([...seen].sort()).toEqual([...CHRONICLE_KINDS].sort());
  });

  it('tags event lines written during tick', () => {
    const next = tick(createRealm(5), EVENT.every * 20);
    const events = next.chronicle.filter((c) => /^(Bountiful|Plague|Rich)/.test(c.text));
    expect(events.length).toBeGreaterThan(0);
    for (const c of events) expect(c.kind).toBe('events');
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
    realm = order({ ...realm, stores: { ...realm.stores, wood: 100 } }, 'house');
    expect(realm.chronicle).toHaveLength(CHRONICLE_MAX);
    const view = chronicleView(realm.chronicle, new Set(['commands', 'buildings'] as const));
    expect(view[0]).toEqual({ year: 99, kind: 'commands', text: 'Ordered a House.' });
    // line 0 (events) fell off the oldest end; the oldest buildings line left is line 1.
    expect(view.at(-1)!.text).toBe('line 1');
    expect(view).toHaveLength(1 + old.slice(1).filter((e) => e.kind === 'buildings').length);
  });
});

describe('Goals (design §10)', () => {
  const start = (): Realm => createRealm(9);
  const goalLines = (r: Realm) => r.chronicle.filter((c) => /^Goal reached/.test(c.text));
  /** A realm with every goal's count met. */
  const everything = (): Realm => ({
    ...start(),
    idle: 100,
    storehouse: 2,
    mood: 85,
    buildings: { ...start().buildings, mill: 1, bakery: 0, mine: 1, tavern: 1 },
    stores: { ...start().stores, tools: 20 },
    jobs: {
      farmer: 6,
      miller: 2,
      baker: 0,
      woodcutter: 2,
      miner: 3,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      smith: 0,
      keeper: 1,
      builder: 0,
      fletcher: 0,
      armourer: 0,
    },
  });

  it("lists the design's goals in order with their progress", () => {
    expect([...GOALS]).toEqual([
      'people20',
      'mill',
      'storehouse1',
      'mine',
      'tools10',
      'tavern',
      'people50',
      'storehouse2',
      'joyful',
      'people100',
    ]);
    const realm = start();
    expect(goalProgress(realm).map((p) => `${p.text}: ${p.count} / ${p.target}`)).toEqual([
      '20 people: 10 / 20',
      'A Mill stands: 0 / 1',
      'Storehouse level 1: 0 / 1',
      'A Mine stands: 0 / 1',
      '10 workers with tools: 0 / 10',
      'A Tavern stands: 0 / 1',
      '50 people: 10 / 50',
      'Storehouse level 2: 0 / 2',
      'Mood Joyful (80 or more): 60 / 80',
      '100 people: 10 / 100',
    ]);
    expect(goalProgress(realm).every((p) => !p.reached)).toBe(true);
  });

  it('counts the whole population, workers with tools and the mood', () => {
    const realm = {
      ...start(),
      idle: 10,
      mood: 64.7,
      stores: { ...start().stores, tools: 7 },
      jobs: {
        farmer: 20,
        miller: 0,
        baker: 0,
        woodcutter: 5,
        miner: 2,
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
      },
    };
    const by = Object.fromEntries(goalProgress(realm).map((p) => [p.goal, p.count]));
    expect(by.people50).toBe(37);
    expect(by.tools10).toBe(7);
    expect(by.joyful).toBe(64);
  });

  it('caps counts at the target and trims bad values', () => {
    const at = (r: Realm, g: string) => goalProgress(r).find((p) => p.goal === g)!.count;
    expect(at({ ...start(), storehouse: 25 }, 'storehouse2')).toBe(2);
    expect(at({ ...start(), storehouse: -3 }, 'storehouse1')).toBe(0);
    expect(at({ ...start(), storehouse: 1.7 }, 'storehouse2')).toBe(1);
    expect(at({ ...start(), mood: 100 }, 'joyful')).toBe(80);
    expect(at({ ...start(), mood: 79.99 }, 'joyful')).toBe(79);
  });

  it('marks a reached goal reached, even if its count drops later', () => {
    const realm = { ...start(), goals: ['people20' as const] };
    const p = goalProgress(realm)[0]!;
    expect(p.count).toBeLessThan(p.target);
    expect(p.reached).toBe(true);
  });

  describe('Next line', () => {
    it('names the first goal not reached, with its progress', () => {
      expect(nextGoal(start())).toBe('Next: 20 people (10 / 20).');
      expect(nextGoal({ ...start(), goals: ['people20'] })).toBe('Next: A Mill stands (0 / 1).');
    });

    it('goes by order, not by which goals happen to be reached', () => {
      // A later goal reached early doesn't move "Next" past an earlier open one.
      expect(nextGoal({ ...start(), goals: ['mine', 'tavern'] })).toBe(
        'Next: 20 people (10 / 20).',
      );
    });

    it('always shows a goal while any remains', () => {
      for (let i = 0; i < GOALS.length; i++) {
        expect(nextGoal({ ...start(), goals: GOALS.slice(0, i) })).toBe(
          `Next: ${GOAL_INFO[GOALS[i]!].text} (${goalProgress(start())[i]!.count} / ${GOAL_INFO[GOALS[i]!].target}).`,
        );
      }
    });

    it('says so once every goal is reached', () => {
      expect(nextGoal({ ...start(), goals: [...GOALS] })).toBe('Every goal reached.');
    });
  });

  it('writes one Realm line when a goal is reached, and not again', () => {
    let realm: Realm = { ...start(), storehouse: 1 };
    realm = tick(realm, 0.25);
    expect(realm.goals).toEqual(['storehouse1']);
    expect(goalLines(realm)).toEqual([
      { year: 1, kind: 'realm', text: 'Goal reached: Storehouse level 1.' },
    ]);
    realm = tick(realm, 0.25);
    realm = tick(realm, 5);
    expect(goalLines(realm)).toHaveLength(1);
    expect(realm.goals).toEqual(['storehouse1']);
  });

  it('stays reached after its count drops: no second line', () => {
    let realm = tick({ ...start(), buildings: { ...start().buildings, mill: 1 } }, 0.25);
    expect(realm.goals).toEqual(['mill']);
    realm = tick({ ...realm, buildings: { ...realm.buildings, mill: 0 } }, 1);
    realm = tick({ ...realm, buildings: { ...realm.buildings, mill: 1 } }, 1);
    expect(realm.goals).toEqual(['mill']);
    expect(goalLines(realm)).toHaveLength(1);
  });

  it('writes a line for each goal reached together, in order', () => {
    const realm = reachGoals(everything());
    expect(realm.goals).toEqual([...GOALS]);
    expect(goalLines(realm).map((c) => c.text)).toEqual(
      GOALS.map((g) => `Goal reached: ${GOAL_INFO[g].text}.`),
    );
    expect(goalLines(realm).every((c) => c.kind === 'realm')).toBe(true);
  });

  it('reaches Joyful only at mood 80 or more', () => {
    expect(reachGoals({ ...start(), mood: 79.9 }).goals).not.toContain('joyful');
    expect(reachGoals({ ...start(), mood: 80 }).goals).toContain('joyful');
  });

  it('gives no reward: the realm matches one that had already reached it', () => {
    const fresh = tick({ ...start(), storehouse: 1 }, 0.25);
    const had = tick({ ...start(), storehouse: 1, goals: ['storehouse1'] }, 0.25);
    expect({ ...fresh, chronicle: [], goals: [] }).toEqual({ ...had, chronicle: [], goals: [] });
  });

  it('unlocks nothing: no order, grant or petition reads the goals', () => {
    const none = everything();
    const all = { ...none, goals: [...GOALS] };
    for (const c of CONSTRUCTIONS) {
      expect(orderBlock(all, c)).toBe(orderBlock(none, c));
      expect(unmetNeeds(all, c)).toEqual(unmetNeeds(none, c));
    }
    // A minute of play is the same with every goal reached as with none.
    const a = tick(none, 60);
    const b = tick(all, 60);
    expect({ ...a, chronicle: [], goals: [] }).toEqual({ ...b, chronicle: [], goals: [] });
    expect(a.petitions).toEqual(b.petitions);
  });

  it('writes nothing before a goal is reached', () => {
    expect(goalLines(tick(start(), 5))).toEqual([]);
  });
});
