import { describe, expect, it } from 'vitest';
import {
  ARMS,
  armoured,
  armourHeld,
  armyLine,
  armyPower,
  beats,
  buildingDetail,
  cancelTraining,
  civilians,
  counter,
  createRealm,
  DESERT_EVERY,
  everySecond,
  farmersNeeded,
  foodNeeded,
  isFallen,
  leavingUnit,
  loseOne,
  MAKES,
  mixFactor,
  order,
  orderBlock,
  orderCost,
  orderWork,
  PETITIONABLE,
  places,
  population,
  POWER,
  RECIPES,
  rates,
  realmPower,
  recruits,
  shownArms,
  soldiers,
  storeCaps,
  tick,
  train,
  trainBlock,
  trainingStep,
  trainingView,
  TRAIN,
  unitRows,
  UNIT_INFO,
  UNITS,
  unmetNeeds,
  upkeep,
  upkeepCharged,
  upkeepOwed,
  type Building,
  type Realm,
  type Resource,
  type Unit,
} from './realm.ts';

const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

/** The starting realm with `built` buildings and `stores` laid over it, then `over` fields. */
function camp(
  built: Partial<Record<Building, number>> = {},
  stores: Partial<Record<Resource, number>> = {},
  over: Partial<Realm> = {},
): Realm {
  const r = createRealm(1);
  return {
    ...r,
    buildings: { ...r.buildings, ...built },
    stores: { ...r.stores, ...stores },
    ...over,
  };
}

const none = { spearman: 0, archer: 0, crossbowman: 0, halberdier: 0, swordsman: 0, cavalry: 0 };
const army = (a: Partial<Record<Unit, number>>) => ({ ...none, ...a });

/** A realm with a standing Barracks, spears in store and `idle` idle people. */
const barracks = (idle = 5, n = 1): Realm =>
  camp({ barracks: n }, { spears: 20, bows: 20, swords: 20, shields: 20 }, { idle });

/** A realm with a Barracks and a Stable, for cavalry (§21). */
const stable = (idle = 5): Realm =>
  camp({ barracks: 1, stable: 1 }, { spears: 20, bows: 20, swords: 20, shields: 20 }, { idle });

/** Runs whole seconds of live play. */
const run = (r: Realm, seconds: number) => {
  for (let t = 0; t < seconds * 4; t++) r = tick(r, 0.25);
  return r;
};

describe('the counter table (design §21)', () => {
  it('has every type beat at least one type and be beaten by at least one', () => {
    for (const u of UNITS) {
      expect(UNITS.filter((e) => beats(u, e)).length).toBeGreaterThanOrEqual(1);
      expect(UNITS.filter((e) => beats(e, u)).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('has no two types beat each other, no type beat itself and none beat all the others', () => {
    for (const a of UNITS) {
      expect(beats(a, a)).toBe(false);
      for (const b of UNITS) expect(beats(a, b) && beats(b, a)).toBe(false);
      expect(UNITS.filter((e) => e !== a).every((e) => beats(a, e))).toBe(false);
    }
  });

  it('fights at ×1.5 against a type it beats, ×0.67 against one that beats it, else ×1', () => {
    expect(counter('spearman', 'cavalry')).toBe(1.5);
    expect(counter('cavalry', 'spearman')).toBe(0.67);
    expect(counter('spearman', 'spearman')).toBe(1);
    expect(counter('archer', 'crossbowman')).toBe(1);
  });

  it('matches the table in the design doc', () => {
    const section = design.slice(design.indexOf('### Counters'), design.indexOf('### Army power'));
    const byName = (name: string) => UNITS.find((u) => UNIT_INFO[u].name === name)!;
    const rows = section
      .split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| Unit') && !l.startsWith('|---'))
      .map((l) => l.split('|').map((c) => c.trim()));
    expect(rows).toHaveLength(UNITS.length);
    for (const [, name, wins, loses] of rows) {
      const u = byName(name!);
      const listed = (cell: string) => cell.split(', ').map(byName).sort();
      expect(listed(wins!)).toEqual(UNITS.filter((e) => beats(u, e)).sort());
      expect(listed(loses!)).toEqual(UNITS.filter((e) => beats(e, u)).sort());
    }
  });
});

describe('army power (design §21)', () => {
  it('weights a unit by the enemy mix: a spearman against half cavalry, half archers', () => {
    expect(mixFactor('spearman', { cavalry: 5, archer: 5 })).toBeCloseTo(
      0.5 * 1.5 + 0.5 * 0.67,
      12,
    );
    expect(armyPower({ spearman: 1 }, { cavalry: 5, archer: 5 })).toBeCloseTo(2 * 1.085, 12);
  });

  it('is the sum of base powers against an empty enemy mix', () => {
    expect(mixFactor('archer', {})).toBe(1);
    expect(mixFactor('archer', { cavalry: 0 })).toBe(1);
    expect(armyPower({ spearman: 3, cavalry: 2, crossbowman: 1 }, {})).toBe(3 * 2 + 2 * 4 + 3);
    expect(armyPower({}, { spearman: 4 })).toBe(0);
  });

  it('adds 25% for archers only when defending', () => {
    expect(armyPower({ archer: 4 }, {})).toBe(8);
    expect(armyPower({ archer: 4 }, {}, { defending: true })).toBe(10);
    expect(armyPower({ spearman: 4 }, {}, { defending: true })).toBe(8);
  });

  it('multiplies an armoured soldier by 1.25, no more armour than soldiers counting', () => {
    expect(armyPower({ spearman: 4 }, {}, { armoured: { spearman: 2 } })).toBe(2 * (4 + 0.5));
    expect(armyPower({ spearman: 4 }, {}, { armoured: { spearman: 9 } })).toBe(2 * 5);
    expect(POWER.armoured).toBe(1.25);
  });

  it('hands armour out in table order, whole pieces only, never more than the soldiers', () => {
    const a = army({ spearman: 2, archer: 3, swordsman: 1 });
    expect(armourHeld(0, a)).toEqual(none);
    expect(armourHeld(1.9, a)).toEqual(army({ spearman: 1 }));
    expect(armourHeld(4, a)).toEqual(army({ spearman: 2, archer: 2 }));
    expect(armourHeld(99, a)).toEqual(a);
  });

  it('reads the armour in store for the realm', () => {
    const r = { ...camp({}, { armour: 1.9 }), army: army({ spearman: 3 }) };
    expect(armoured(r)).toBe(1);
    expect(realmPower(r, {})).toBe(2 * (3 + 0.25));
    expect(realmPower({ ...r, army: army({ archer: 2 }) }, {}, true)).toBe(2 * 1.25 * (2 + 0.25));
    expect(armoured({ ...r, army: none })).toBe(0);
  });

  it('picks who leaves: highest upkeep, then the most numerous, then table order', () => {
    expect(leavingUnit(none)).toBeNull();
    expect(leavingUnit(army({ spearman: 9, cavalry: 1 }))).toBe('cavalry');
    expect(leavingUnit(army({ spearman: 2, archer: 3 }))).toBe('archer');
    expect(leavingUnit(army({ spearman: 3, archer: 3 }))).toBe('spearman');
  });
});

describe('the buildings (design §5, §21)', () => {
  it('has the costs, work and requirements of the table', () => {
    const r = camp();
    expect(orderCost(r, 'barracks')).toEqual({ wood: 80, ore: 20 });
    expect(orderWork(r, 'barracks')).toBe(60);
    expect(orderCost(r, 'fletcher')).toEqual({ wood: 60 });
    expect(orderWork(r, 'fletcher')).toBe(40);
    expect(orderCost(r, 'armory')).toEqual({ wood: 80, ore: 30 });
    expect(orderWork(r, 'armory')).toBe(60);
  });

  it('needs a Mine for the Barracks and a Blacksmith for the Armory; a Fletcher needs nothing', () => {
    const r = camp();
    expect(orderBlock(r, 'barracks')).toBe('Needs: Mine');
    expect(orderBlock(r, 'armory')).toBe('Needs: Blacksmith');
    expect(orderBlock(r, 'fletcher')).toBeNull();
    expect(unmetNeeds(camp({ mine: 1 }), 'barracks')).toEqual([]);
    expect(unmetNeeds(camp({ blacksmith: 1 }), 'armory')).toEqual([]);
  });

  it('builds more at the same price, however many stand', () => {
    expect(orderCost(camp({ barracks: 3 }), 'barracks')).toEqual({ wood: 80, ore: 20 });
  });

  it('is ordered by command only: no petition for them', () => {
    for (const c of ['barracks', 'fletcher', 'armory'] as const)
      expect(PETITIONABLE).not.toContain(c);
    const ordered = order(camp({}, { wood: 100 }), 'fletcher');
    expect(ordered.queue.map((o) => [o.building, o.by])).toEqual([['fletcher', 'command']]);
  });

  it('gives workplaces their places: 1 fletcher, 2 armourers, none for the Barracks', () => {
    const r = camp({ fletcher: 2, armory: 3, barracks: 4 });
    expect(places(r, 'fletcher')).toBe(2);
    expect(places(r, 'armourer')).toBe(6);
    expect(buildingDetail(camp({ fletcher: 1 }), 'fletcher')).toBe('0 of 1 fletcher');
    expect(buildingDetail(camp({ armory: 1 }), 'armory')).toBe('0 of 2 armourers');
    expect(buildingDetail(camp({ barracks: 2 }), 'barracks')).toBe('0 of 2 training');
  });

  it('sorts fletchers and armourers into their places after the miners', () => {
    const r = everySecond(
      camp(
        { fletcher: 1, armory: 1, mine: 1, house: 20 },
        {},
        { idle: 40, jobs: createRealm(1).jobs },
      ),
    );
    expect(r.jobs.fletcher).toBe(1);
    expect(r.jobs.armourer).toBe(2);
    expect(r.jobs.miner).toBe(3);
    // Short of people, the miners fill before the fletchers and armourers.
    const few = everySecond(camp({ fletcher: 1, armory: 1, mine: 1, house: 20 }, {}, { idle: 3 }));
    expect(few.jobs.miner).toBe(3);
    // The Fletcher's place fills before the Armory's, and both before the spare farm places.
    expect([few.jobs.fletcher, few.jobs.armourer, few.jobs.farmer]).toEqual([1, 0, 5]);
  });
});

describe('making weapons (design §21)', () => {
  const fletchery = (stores: Partial<Record<Resource, number>> = {}, tools = 0) => ({
    ...camp({ fletcher: 1 }, { wood: 100, ore: 50, tools, ...stores }),
    jobs: { ...createRealm(1).jobs, fletcher: 1 },
  });
  const armoury = (stores: Partial<Record<Resource, number>> = {}, workers = 2) => ({
    ...camp({ armory: 1 }, { wood: 100, ore: 50, ...stores }),
    jobs: { ...createRealm(1).jobs, armourer: workers },
  });

  it('has a recipe for every good and a maker for each', () => {
    const made = [...MAKES.fletcher, ...MAKES.armourer].sort();
    expect(made).toEqual([...ARMS].sort());
    expect(Object.keys(RECIPES).sort()).toEqual([...ARMS].sort());
  });

  it('makes bows at 2 wood per 5 s per worker, taking the first good in the table on a tie', () => {
    const r = rates(fletchery(), 1);
    expect(r.bows).toBeCloseTo(1 / 5, 12);
    expect(r.crossbows).toBe(0);
    expect(r.wood - rates({ ...fletchery(), jobs: createRealm(1).jobs }, 1).wood).toBeCloseTo(
      -0.4,
      12,
    );
    expect(r.ore).toBe(rates({ ...fletchery(), jobs: createRealm(1).jobs }, 1).ore);
  });

  it('works on the good with the smallest stock', () => {
    const r = rates(fletchery({ bows: 5, crossbows: 2 }), 1);
    expect(r.bows).toBe(0);
    expect(r.crossbows).toBeCloseTo(1 / 8, 12);
    const flipped = rates(fletchery({ bows: 2, crossbows: 5 }), 1);
    expect(flipped.bows).toBeCloseTo(1 / 5, 12);
    expect(flipped.crossbows).toBe(0);
  });

  it('skips a good whose inputs are out, and one at its cap', () => {
    const noOre = fletchery({ ore: 0, bows: 9, crossbows: 0 });
    // No miners: no ore exists, so no crossbows even though they are the smallest stock.
    expect(rates({ ...noOre, jobs: { ...noOre.jobs, miner: 0 } }, 1).crossbows).toBe(0);
    expect(rates({ ...noOre, jobs: { ...noOre.jobs, miner: 0 } }, 1).bows).toBeCloseTo(0.2, 12);
    const cap = storeCaps(camp()).bows;
    const full = rates(fletchery({ bows: cap, crossbows: 40 }), 1);
    expect(full.bows).toBe(0);
    expect(full.crossbows).toBeCloseTo(1 / 8, 12);
    const both = rates(fletchery({ bows: cap, crossbows: cap }), 1);
    expect(both.bows + both.crossbows).toBe(0);
  });

  it('makes only what fits under the cap and uses only what exists', () => {
    const cap = storeCaps(camp()).bows;
    // Room for a tenth of a bow, over one second: it makes that, not a fifth of a bow's worth.
    const nearly = rates(fletchery({ bows: cap - 0.1, crossbows: cap }), 1);
    expect(nearly.bows).toBeCloseTo(0.1, 12);
    // 0.05 wood in store, none cut, a quarter-second step: 0.2 wood a second, so 0.1 bows a second.
    const poor = {
      ...fletchery({ wood: 0.05 }),
      jobs: { ...createRealm(1).jobs, fletcher: 1, woodcutter: 0 },
    };
    expect(rates(poor, 0.25).bows).toBeCloseTo(0.1, 12);
    const next = tick({ ...poor, time: 0.25 }, 0.25);
    expect(next.stores.wood).toBeGreaterThanOrEqual(0);
    expect(next.stores.wood).toBeCloseTo(0, 9);
    expect(next.stores.bows).toBeCloseTo(0.025, 9);
  });

  it('shares wood and ore in the order smiths, fletchers, armourers', () => {
    const r = {
      ...camp({ blacksmith: 1, armory: 1 }, { wood: 100, ore: 0.05 }),
      jobs: { ...createRealm(1).jobs, smith: 1, armourer: 2, farmer: 6, woodcutter: 0 },
    };
    // 0.05 ore over a quarter second is 0.2 ore/s: the smith takes it all (a tool per 5 s uses 0.2).
    const x = rates(r, 0.25);
    expect(x.tools).toBeCloseTo(0.2, 12);
    expect(x.ore).toBeCloseTo(-0.2, 12);
    // The armourers are left without ore: spears and swords wait, so they make shields (wood only).
    expect(x.spears + x.halberds + x.swords + x.armour).toBe(0);
    expect(x.shields).toBeCloseTo(2 / 4, 12);
  });

  it('has an Armory work the least-stocked of its five goods, with ore and wood', () => {
    const r = rates(armoury({ spears: 3, halberds: 3, swords: 1, shields: 2, armour: 4 }), 1);
    expect(r.swords).toBeCloseTo(2 / 6, 12);
    expect(r.ore - rates({ ...armoury(), jobs: createRealm(1).jobs }, 1).ore).toBeCloseTo(
      -2 * (2 / 6),
      12,
    );
    const tie = rates(armoury(), 1);
    expect(tie.spears).toBeCloseTo(2 / 5, 12);
    expect(tie.wood - rates({ ...armoury(), jobs: createRealm(1).jobs }, 1).wood).toBeCloseTo(
      -0.4,
      12,
    );
  });

  it('works 50% faster with a tool and at the mood work speed, and slower while starving', () => {
    // The tools go to the farmers and woodcutters first (§5): the ninth reaches the fletcher.
    expect(rates(fletchery({}, 8), 1).bows).toBeCloseTo(0.2, 12);
    expect(rates(fletchery({}, 9), 1).bows).toBeCloseTo(0.3, 12);
    expect(rates({ ...fletchery(), mood: 90 }, 1).bows).toBeCloseTo(0.22, 12);
    expect(rates({ ...fletchery(), mood: 10 }, 1).bows).toBeCloseTo(0.14, 12);
    const starving = {
      ...fletchery({ grain: 0, flour: 0 }),
      jobs: { ...fletchery().jobs, farmer: 0 },
    };
    expect(rates(starving, 1).bows).toBe(0);
  });

  it('fills the stores over time and never past the caps or below 0', () => {
    let r = { ...armoury({ wood: 150, ore: 90 }), mood: 60 };
    r = run(r, 200);
    for (const k of Object.keys(r.stores) as Resource[]) {
      expect(r.stores[k]).toBeGreaterThanOrEqual(0);
      expect(r.stores[k]).toBeLessThanOrEqual(storeCaps(r)[k] + 1e-9);
    }
    expect(
      r.stores.spears + r.stores.halberds + r.stores.swords + r.stores.shields + r.stores.armour,
    ).toBeGreaterThan(0);
  });
});

describe('training (design §21)', () => {
  it('needs the Barracks, the weapon in store, and says why', () => {
    expect(trainBlock(camp({}, { spears: 5 }), 'spearman')).toBe('Needs a Barracks');
    expect(trainBlock(camp({ barracks: 1 }), 'spearman')).toBe('Needs spears: 0 / 1');
    expect(trainBlock(camp({ barracks: 1 }, { spears: 0.9 }), 'spearman')).toBe(
      'Needs spears: 0 / 1',
    );
    expect(trainBlock(barracks(), 'spearman')).toBeNull();
    // Swordsmen need a sword and a shield.
    expect(trainBlock(camp({ barracks: 1 }, { swords: 3 }), 'swordsman')).toBe(
      'Needs shields: 0 / 1',
    );
    expect(trainBlock(barracks(), 'swordsman')).toBeNull();
  });

  it('can be refused for each type and changes nothing then', () => {
    const r = camp({ barracks: 1 });
    for (const u of UNITS) {
      expect(trainBlock(r, u)).not.toBeNull();
      expect(train(r, u)).toBe(r);
    }
  });

  it('needs a sword and a horse for cavalry (§21)', () => {
    expect(UNIT_INFO.cavalry.needs).toEqual({ swords: 1, horses: 1 });
    const swords = { ...stable(), stores: { ...stable().stores, swords: 5, horses: 0 } };
    expect(trainBlock(swords, 'cavalry')).toBe('Needs horses: 0 / 1');
    expect(train(swords, 'cavalry')).toBe(swords);
    const horses = { ...stable(), stores: { ...stable().stores, swords: 0, horses: 5 } };
    expect(trainBlock(horses, 'cavalry')).toBe('Needs swords: 0 / 1');
    // A horse is a whole good: 0.9 of one is not enough.
    const part = { ...swords, stores: { ...swords.stores, horses: 0.9 } };
    expect(trainBlock(part, 'cavalry')).toBe('Needs horses: 0 / 1');
  });

  it("can't train cavalry without a Stable, even with a sword and a horse in store (§21)", () => {
    const r = { ...barracks(), stores: { ...barracks().stores, swords: 5, horses: 5 } };
    expect(trainBlock(r, 'cavalry')).toBe('Needs a Stable');
    expect(train(r, 'cavalry')).toBe(r);
  });

  it('trains cavalry with a Stable, a Barracks, a sword and a horse, and takes both goods (§21)', () => {
    const ready = { ...stable(), stores: { ...stable().stores, swords: 5, horses: 5 } };
    expect(trainBlock(ready, 'cavalry')).toBeNull();
    const t = train(ready, 'cavalry');
    expect(t.stores.swords).toBe(4);
    expect(t.stores.horses).toBe(4);
    expect(t.idle).toBe(ready.idle - 1);
    expect(t.training).toEqual([{ unit: 'cavalry', left: TRAIN.seconds }]);
    // After 5 s the recruit is a cavalryman.
    expect(run(t, TRAIN.seconds).army.cavalry).toBe(1);
  });

  it('needs the Barracks as well as the Stable: a Barracks that burned stops the training (§21, §22)', () => {
    const r = { ...stable(), stores: { ...stable().stores, swords: 5, horses: 5 } };
    const noBarracks = { ...r, buildings: { ...r.buildings, barracks: 0 } };
    expect(trainBlock(noBarracks, 'cavalry')).toBe('Needs a Barracks');
    expect(train(noBarracks, 'cavalry')).toBe(noBarracks);
  });

  it('names every missing building at once, never cut to one (§14, §21)', () => {
    const none = camp({}, { swords: 5, horses: 5, spears: 5 });
    expect(trainBlock(none, 'cavalry')).toBe('Needs a Barracks, a Stable');
    expect(trainBlock(none, 'spearman')).toBe('Needs a Barracks');
    expect(unitRows(none).map((r) => r.block)).toEqual([
      ...Array(5).fill('Needs a Barracks'),
      'Needs a Barracks, a Stable',
    ]);
  });

  it('keeps the Stable to cavalry: foot soldiers need no Stable, and a Stable alone trains nothing (§21)', () => {
    expect(trainBlock(barracks(), 'spearman')).toBeNull();
    const only = camp({ stable: 1 }, { swords: 5, horses: 5, spears: 5 });
    expect(trainBlock(only, 'cavalry')).toBe('Needs a Barracks');
    expect(trainBlock(only, 'spearman')).toBe('Needs a Barracks');
  });

  it('gives a cancelled cavalry recruit back its horse and sword, up to the caps', () => {
    const r = { ...stable(), stores: { ...stable().stores, swords: 0, horses: 99.5 } };
    const queued = { ...r, idle: 0, training: [{ unit: 'cavalry' as const, left: 3 }] };
    const back = cancelTraining(queued, 0);
    expect(back.stores.swords).toBe(1);
    expect(back.stores.horses).toBe(100);
    expect(back.idle).toBe(1);
  });

  it('takes the weapon and one idle person at once, and the person stays in the population', () => {
    const r = barracks(5);
    const t = train(r, 'spearman');
    expect(t.stores.spears).toBe(19);
    expect(t.idle).toBe(4);
    expect(t.jobs).toEqual(r.jobs);
    expect(t.training).toEqual([{ unit: 'spearman', left: TRAIN.seconds }]);
    expect(population(t)).toBe(population(r));
    expect(recruits(t)).toBe(1);
    expect(soldiers(t)).toBe(0);
    const sword = train(r, 'swordsman');
    expect([sword.stores.swords, sword.stores.shields]).toEqual([19, 19]);
  });

  it('takes the idle first, then the job that leaves first', () => {
    const r = barracks(1);
    const one = train(r, 'spearman');
    expect(one.idle).toBe(0);
    expect(one.jobs).toEqual(r.jobs);
    // Nobody idle: a woodcutter goes before a farmer (§4 Who leaves first).
    const two = train(one, 'spearman');
    expect(two.jobs.woodcutter).toBe(1);
    expect(two.jobs.farmer).toBe(6);
    const three = train(train(two, 'spearman'), 'spearman');
    expect(three.jobs.woodcutter).toBe(0);
    expect(three.jobs.farmer).toBe(5);
  });

  it('never takes the last civilian, so never the last farmer', () => {
    const lone = { ...barracks(0), jobs: { ...createRealm(1).jobs, farmer: 1, woodcutter: 0 } };
    expect(civilians(lone)).toBe(1);
    expect(trainBlock(lone, 'spearman')).toBe('No one to spare');
    expect(train(lone, 'spearman')).toBe(lone);
    const two = { ...lone, jobs: { ...lone.jobs, farmer: 2 } };
    const taken = train(two, 'spearman');
    expect(taken.jobs.farmer).toBe(1);
    expect(train(taken, 'spearman')).toBe(taken);
    // A farmer with only soldiers and recruits beside them is still the last one.
    const guarded = { ...lone, army: army({ spearman: 9 }) };
    expect(trainBlock(guarded, 'spearman')).toBe('No one to spare');
  });

  it('holds at most 10 recruits in one shared queue', () => {
    let r = camp({ barracks: 1 }, { spears: 30, bows: 30 }, { idle: 30 });
    for (let i = 0; i < TRAIN.queueMax; i++) r = train(r, i % 2 ? 'archer' : 'spearman');
    expect(recruits(r)).toBe(10);
    expect(trainBlock(r, 'spearman')).toBe('Training queue full');
    expect(train(r, 'archer')).toBe(r);
  });

  it('trains one recruit at a time in each Barracks, in parallel across Barracks', () => {
    let one = barracks(9, 1);
    for (let i = 0; i < 3; i++) one = train(one, 'spearman');
    one = run(one, 5);
    expect(one.army.spearman).toBe(1);
    expect(recruits(one)).toBe(2);
    expect(trainingView(one).map((v) => v.secondsLeft)).toEqual([5, null]);
    one = run(one, 10);
    expect(one.army.spearman).toBe(3);
    expect(one.training).toEqual([]);

    let two = barracks(9, 2);
    for (let i = 0; i < 3; i++) two = train(two, 'spearman');
    two = run(two, 5);
    expect(two.army.spearman).toBe(2);
    expect(recruits(two)).toBe(1);
    two = run(two, 5);
    expect(two.army.spearman).toBe(3);
  });

  it('counts the training down in whole steps and shows the seconds left', () => {
    const r = train(barracks(), 'archer');
    expect(trainingView(r)).toEqual([{ name: 'Archer', secondsLeft: 5 }]);
    const later = trainingStep(r, 1.5);
    expect(trainingView(later)[0]!.secondsLeft).toBe(4);
    expect(trainingStep(camp(), 3)).toEqual(camp());
    // Nothing trains without a Barracks.
    const stuck = { ...r, buildings: { ...r.buildings, barracks: 0 } };
    expect(trainingStep(stuck, 100)).toBe(stuck);
  });

  it('keeps the people count and writes nothing to the Chronicle', () => {
    let r = barracks(5);
    r = train(train(r, 'spearman'), 'archer');
    const before = population(r);
    r = run(r, 12);
    expect(population(r)).toBeGreaterThanOrEqual(before);
    expect(r.army.spearman + r.army.archer).toBe(2);
    expect(r.chronicle.filter((c) => /train|Spear|Archer/i.test(c.text))).toEqual([]);
  });

  it('cancels a recruit: weapons back up to the cap, the person back to idle', () => {
    const r = train(train(barracks(5), 'spearman'), 'swordsman');
    const c = cancelTraining(r, 1);
    expect(c.training).toEqual([r.training[0]]);
    expect(c.stores.swords).toBe(20);
    expect(c.stores.shields).toBe(20);
    expect(c.idle).toBe(r.idle + 1);
    expect(population(c)).toBe(population(r));
    // The refund is lost past the cap.
    const cap = storeCaps(r).spears;
    const filled = { ...r, stores: { ...r.stores, spears: cap } };
    expect(cancelTraining(filled, 0).stores.spears).toBe(cap);
    const near = { ...r, stores: { ...r.stores, spears: cap - 0.25 } };
    expect(cancelTraining(near, 0).stores.spears).toBe(cap);
  });

  it('ignores a cancel of a recruit that is not there', () => {
    const r = train(barracks(), 'spearman');
    for (const i of [-1, 1, 0.5, NaN]) expect(cancelTraining(r, i)).toBe(r);
  });

  it('is locked once the realm has fallen', () => {
    const fallen = { ...barracks(0), idle: 0, jobs: createRealm(1).jobs };
    expect(
      trainBlock({ ...fallen, jobs: { ...fallen.jobs, farmer: 0, woodcutter: 0 } }, 'spearman'),
    ).toBe('The realm has fallen');
  });

  it('trains also while away', () => {
    const r = train(barracks(), 'spearman');
    const away = tick(r, 5, { since: r.time });
    expect(away.army.spearman).toBe(1);
  });
});

describe('people and soldiers (design §4, §21)', () => {
  const garrison = (): Realm => ({ ...createRealm(1), army: army({ spearman: 4, archer: 2 }) });

  it('counts soldiers and recruits in the population, but not in the jobs', () => {
    const r = train(barracks(5), 'spearman');
    const g = { ...garrison(), training: r.training };
    expect(soldiers(g)).toBe(6);
    expect(recruits(g)).toBe(1);
    expect(population(g)).toBe(10 + 6 + 1);
    expect(civilians(g)).toBe(10);
    expect(isFallen({ ...g, idle: 0, jobs: { ...g.jobs, farmer: 0, woodcutter: 0 } })).toBe(false);
  });

  it('eats for soldiers too, and sorts only the civilians', () => {
    const g = everySecond(garrison());
    const jobs = Object.values(g.jobs).reduce((a, b) => a + b, 0);
    expect(jobs + g.idle).toBe(10);
    expect(foodNeeded(g)).toBe(16 * 0.5);
    // The farmers grow for all 16 mouths: 8 food × 1.1 ÷ 1.5 → 6 farmers, as the farms allow.
    expect(farmersNeeded(g)).toBe(6);
    expect(everySecond(createRealm(1)).jobs.farmer).toBe(6);
  });

  it('keeps soldiers through the sort, second after second', () => {
    const g = run(garrison(), 10);
    expect(soldiers(g)).toBe(6);
    expect(civilians(g) + 6).toBe(population(g));
  });

  it('shows soldiers and recruits as rows of the People tile', () => {
    const r = train(barracks(5), 'spearman');
    expect(jobRowsOf({ ...r, army: army({ archer: 2 }) })).toEqual([2, 1]);
  });

  it('sends people away in order: idle, recruits, jobs, soldiers, farmers', () => {
    let r: Realm = {
      ...barracks(1),
      army: army({ spearman: 2, archer: 3, cavalry: 1 }),
      jobs: { ...createRealm(1).jobs, farmer: 1, woodcutter: 1, fletcher: 1, miller: 1 },
    };
    r = train(train(r, 'spearman'), 'archer');
    // idle 1 left after the first train; the second took a job: put the recruits back for the order test.
    r = {
      ...r,
      idle: 1,
      jobs: { ...createRealm(1).jobs, farmer: 1, woodcutter: 1, fletcher: 1, miller: 1 },
    };
    const gone: string[] = [];
    const seen = (next: Realm) => {
      if (next.idle < r.idle) gone.push('idle');
      else if (next.training.length < r.training.length) gone.push('recruit');
      else if (soldiers(next) < soldiers(r)) gone.push('soldier');
      else
        for (const j of Object.keys(r.jobs) as (keyof Realm['jobs'])[])
          if (next.jobs[j] < r.jobs[j]) gone.push(j);
    };
    while (population(r) > 1) {
      const next = loseOne(r);
      seen(next);
      r = next;
    }
    expect(gone).toEqual([
      'idle',
      'recruit',
      'recruit',
      'fletcher',
      'woodcutter',
      'miller',
      'soldier',
      'soldier',
      'soldier',
      'soldier',
      'soldier',
      'soldier',
    ]);
    expect(r.jobs.farmer).toBe(1);
  });

  it('sends the cavalry first, then the most numerous type, when soldiers leave', () => {
    let r: Realm = {
      ...createRealm(1),
      idle: 0,
      jobs: { ...createRealm(1).jobs, farmer: 1, woodcutter: 0 },
    };
    r = { ...r, army: army({ spearman: 2, archer: 3, cavalry: 1 }) };
    r = loseOne(r);
    expect(r.army).toEqual(army({ spearman: 2, archer: 3 }));
    r = loseOne(r);
    expect(r.army).toEqual(army({ spearman: 2, archer: 2 }));
    r = loseOne(r);
    expect(r.army).toEqual(army({ spearman: 1, archer: 2 }));
  });

  it('gives a recruit who leaves his weapons back', () => {
    const r = { ...train(barracks(1), 'spearman'), idle: 0 };
    expect(r.stores.spears).toBe(19);
    const gone = loseOne(r);
    expect(gone.training).toEqual([]);
    expect(gone.stores.spears).toBe(20);
    expect(population(gone)).toBe(population(r) - 1);
  });
});

describe('upkeep and desertion (design §21)', () => {
  const guards = (
    a: Partial<Record<Unit, number>>,
    gold = 0,
    over: Partial<Realm> = {},
  ): Realm => ({
    ...camp({}, { gold }),
    army: army(a),
    ...over,
  });

  it('draws 0.1 gold a second per soldier and 0.2 per cavalry, none for recruits', () => {
    expect(upkeepOwed(guards({ spearman: 10 }))).toBeCloseTo(1, 12);
    expect(upkeepOwed(guards({ spearman: 5, cavalry: 5 }))).toBeCloseTo(1.5, 12);
    expect(upkeepOwed(guards({}, 0, { training: [{ unit: 'archer', left: 2 }] }))).toBe(0);
  });

  it('pays the upkeep from the gold store and nobody deserts while it is paid', () => {
    let r = guards({ spearman: 10 }, 5);
    r = upkeep(r, 2);
    expect(r.stores.gold).toBeCloseTo(3, 12);
    expect(soldiers(r)).toBe(10);
    expect(r.unpaid).toBe(0);
    // Gold that runs out mid-step is paid as far as it goes.
    const short = upkeep(guards({ spearman: 10 }, 0.5), 1);
    expect(short.stores.gold).toBe(0);
    expect(short.unpaid).toBe(1);
  });

  it('sends one soldier home every 2 s at 0 gold, becoming idle, written to the Chronicle', () => {
    let r = guards({ spearman: 3 });
    r = upkeep(r, 1);
    expect(soldiers(r)).toBe(3);
    expect(r.unpaid).toBe(1);
    r = upkeep(r, 1);
    expect(soldiers(r)).toBe(2);
    expect(r.idle).toBe(createRealm(1).idle + 1);
    expect(population(r)).toBe(population(guards({ spearman: 3 })));
    expect(r.unpaid).toBe(0);
    expect(r.chronicle.at(-1)).toEqual({
      year: 1,
      kind: 'army',
      text: 'A Spearman deserted: no gold for upkeep.',
    });
    r = upkeep(upkeep(r, 1), 1);
    expect(soldiers(r)).toBe(1);
    r = upkeep(upkeep(r, 1), 1);
    expect(soldiers(r)).toBe(0);
    // No soldiers, no upkeep owed, nothing more to desert.
    expect(upkeep(r, 10)).toBe(r);
    expect(r.chronicle).toHaveLength(3);
  });

  it('sends the dearest soldiers first, then the most numerous', () => {
    let r = guards({ spearman: 5, archer: 3, cavalry: 1 });
    r = upkeep(r, 2);
    expect(r.army).toEqual(army({ spearman: 5, archer: 3 }));
    expect(r.chronicle.at(-1)!.text).toBe('A Cavalry deserted: no gold for upkeep.');
    r = upkeep(r, 2);
    expect(r.army).toEqual(army({ spearman: 4, archer: 3 }));
  });

  it('starts the count over once the upkeep is paid again', () => {
    let r = upkeep(guards({ spearman: 3 }), 1.5);
    expect(r.unpaid).toBe(1.5);
    r = upkeep({ ...r, stores: { ...r.stores, gold: 10 } }, 0.25);
    expect(r.unpaid).toBe(0);
    expect(soldiers(r)).toBe(3);
  });

  it('deserts once per 2 s however the time is split, and several at once for a long step', () => {
    let steps = guards({ spearman: 10 });
    for (let i = 0; i < 8; i++) steps = upkeep(steps, 0.25);
    expect(soldiers(steps)).toBe(9);
    expect(upkeep(guards({ spearman: 10 }), 6.5).army.spearman).toBe(7);
    expect(DESERT_EVERY).toBe(2);
  });

  it('works out a huge step at once: everyone leaves, no more, and the count is left clean', () => {
    const r = upkeep(guards({ spearman: 10, archer: 4 }), 1e6);
    expect(soldiers(r)).toBe(0);
    expect(r.idle).toBe(createRealm(1).idle + 14);
    expect(r.unpaid).toBe(0);
    expect(r.chronicle).toHaveLength(14);
    const some = upkeep(guards({ spearman: 10 }), 1e300);
    expect(soldiers(some)).toBe(0);
    // A step that is not enough for everyone keeps its remainder.
    const part = upkeep(guards({ spearman: 10 }), 9);
    expect(soldiers(part)).toBe(6);
    expect(part.unpaid).toBe(1);
  });

  it('waits while away: the gold is paid but no one deserts and the count holds', () => {
    const r = guards({ spearman: 3 }, 0, { unpaid: 1.5 });
    const away = upkeep(r, 100, true);
    expect(soldiers(away)).toBe(3);
    expect(away.unpaid).toBe(1.5);
    expect(away.chronicle).toEqual([]);
    const paying = upkeep(guards({ spearman: 10 }, 5), 2, true);
    expect(paying.stores.gold).toBeCloseTo(3, 12);
  });

  it('is not charged until a Market stands: the Market (#164) brings the gold', () => {
    expect(upkeepCharged(guards({ spearman: 3 }))).toBe(false);
    const r = run(guards({ spearman: 3 }), 30);
    expect(soldiers(r)).toBe(3);
    expect(r.stores.gold).toBe(0);
    expect(r.chronicle.filter((c) => c.text.includes('deserted'))).toEqual([]);
    const away = tick(guards({ spearman: 3 }), 30, { since: 0 });
    expect(soldiers(away)).toBe(3);
  });

  it('is charged once a Market stands, and then the soldiers draw gold and desert without it', () => {
    // Three spearmen draw 0.3 gold/s; a Market brings 1.
    const market = (gold: number) =>
      guards({ spearman: 3 }, gold, { buildings: { ...camp().buildings, market: 1 } });
    expect(upkeepCharged(market(0))).toBe(true);
    const paid = run(market(0), 30);
    expect(soldiers(paid)).toBe(3);
    expect(paid.stores.gold).toBeCloseTo(30 * 0.7, 6);
    // With the gold out and 30 soldiers drawing more than one Market brings, they leave.
    const many = guards({ spearman: 30 }, 0, { buildings: { ...camp().buildings, market: 1 } });
    expect(soldiers(run(many, 30))).toBeLessThan(30);
  });
});

describe('what the Army tile shows (design §14, §21)', () => {
  it('has a row for every unit type, in order, with the goods it uses', () => {
    const r = { ...barracks(), army: army({ spearman: 3, archer: 1 }) };
    const rows = unitRows(r);
    expect(rows.map((u) => u.unit)).toEqual([...UNITS]);
    expect(rows.map((u) => u.name)).toEqual([
      'Spearmen',
      'Archers',
      'Crossbowmen',
      'Halberdiers',
      'Swordsmen',
      'Cavalry',
    ]);
    expect(rows[0]).toMatchObject({ count: 3, stock: 'spears 20', block: null });
    expect(rows[4]).toMatchObject({ stock: 'swords 20, shields 20', block: null });
    expect(rows[2]!.block).toBe('Needs crossbows: 0 / 1');
    expect(rows[5]).toMatchObject({ stock: 'swords 20, horses 0', block: 'Needs a Stable' });
    expect(unitRows(createRealm(1)).every((u) => u.block !== null)).toBe(true);
  });

  it('says "N soldiers · N armed · M armoured"', () => {
    expect(armyLine(createRealm(1))).toBe('0 soldiers · 0 armed · 0 armoured');
    const r = { ...camp({}, { armour: 3.5 }), army: army({ spearman: 1 }) };
    expect(armyLine(r)).toBe('1 soldier · 1 armed · 1 armoured');
    expect(armyLine({ ...r, army: army({ spearman: 4, cavalry: 2 }) })).toBe(
      '6 soldiers · 6 armed · 3 armoured',
    );
  });

  it('shows gold and the weapon goods only once they matter', () => {
    expect(shownArms(createRealm(1))).toEqual([]);
    expect(shownArms(camp({}, { gold: 1 }))).toEqual(['gold']);
    expect(shownArms(camp({ market: 1 }))).toEqual(['gold']);
    expect(shownArms(camp({ fletcher: 1 }))).toEqual(['bows', 'crossbows']);
    expect(shownArms(camp({ armory: 1 }))).toEqual([
      'spears',
      'halberds',
      'swords',
      'shields',
      'armour',
    ]);
    expect(shownArms(camp({ barracks: 1 }, { swords: 0.5 }))).toEqual(['swords']);
    expect(shownArms(camp({ fletcher: 1, armory: 1 }))).toHaveLength(7);
  });

  it('lists the recruits with the seconds left, or that they wait for a Barracks', () => {
    let r = barracks(6, 1);
    r = train(train(r, 'spearman'), 'archer');
    expect(trainingView(r)).toEqual([
      { name: 'Spearman', secondsLeft: 5 },
      { name: 'Archer', secondsLeft: null },
    ]);
  });
});

/** The People tile's soldiers and recruits rows. */
function jobRowsOf(r: Realm): [number, number] {
  return [soldiers(r), recruits(r)];
}
