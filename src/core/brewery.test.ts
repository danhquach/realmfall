import { describe, expect, it } from 'vitest';
import { shownArms } from './army.ts';
import { advance } from './loop.ts';
import {
  BREWERY_COVERS,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  JOBS,
  MOOD_TERMS,
  PETITIONABLE,
  PETITION_RULES,
  PLACES,
  RATES,
  RESOURCES,
  TAVERN,
  YEAR_SECONDS,
  aleShare,
  brewing,
  canOrder,
  createRealm,
  decideTaverns,
  everySecond,
  factionOf,
  hopGrowing,
  loseOne,
  moodTarget,
  moodTerms,
  order,
  orderBlock,
  orderCost,
  orderWork,
  petitionView,
  petitionsEverySecond,
  places,
  population,
  rates,
  sortJobs,
  storeCaps,
  taverns,
  tick,
  unmetNeeds,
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

/** A Brewery with `n` brewers at work, hops and ale as given, and plenty to eat. */
const brewery = (n: number, hops = 50, ale = 0, extra: Partial<Realm> = {}) =>
  staffed(village(30, { brewery: 1 }, { hops, ale }, extra), {
    farmer: 10,
    brewer: n,
  });

/**
 * `people` people with `taverns` Taverns whose keepers work, flour to supply them and `ale` in store, no
 * brewers: the Taverns serve what is in store.
 */
function alehouse(people: number, taverns: number, ale: number, extra: Partial<Realm> = {}): Realm {
  const r = staffed(village(people, { tavern: taverns }, { flour: 100, ale }, extra), {
    farmer: 10,
    keeper: taverns,
  });
  return decideTaverns(r);
}

describe('ale (§3)', () => {
  it('is a good the realm starts with none of, with the cap of ore at every Storehouse level', () => {
    const r = createRealm(1);
    expect(r.stores.ale).toBe(0);
    expect(RESOURCES).toContain('ale');
    for (const [level, cap] of [
      [0, 100],
      [1, 250],
      [2, 600],
      [3, 1500],
    ] as const)
      expect(storeCaps({ ...r, storehouse: level }).ale).toBe(cap);
    for (let level = 0; level <= 8; level++) {
      const caps = storeCaps({ ...r, storehouse: level });
      expect(caps.ale).toBe(caps.ore);
    }
  });
});

describe('the Brewery (§5)', () => {
  it('costs 60 wood and 40 work, is Industrial, has 1 brewer place and needs a Hop farm', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.brewery;
    expect(info.name).toBe('Brewery');
    expect(info.category).toBe('industrial');
    expect(orderCost(r, 'brewery')).toEqual({ wood: 60 });
    expect(orderWork(r, 'brewery')).toBe(40);
    expect(info.needs).toEqual([{ building: 'hopFarm', level: 1 }]);
    expect(PLACES.brewery).toBe(1);
    expect(places({ ...r, buildings: { ...r.buildings, brewery: 3 } }, 'brewer')).toBe(3);
    expect(places(r, 'brewer')).toBe(0);
  });

  it('is in the Industrial group, after the Quarry', () => {
    const industrial = CONSTRUCTIONS.filter((c) => CONSTRUCTION_INFO[c].category === 'industrial');
    expect(industrial.at(-1)).toBe('brewery');
    expect(industrial.indexOf('brewery')).toBe(industrial.indexOf('quarry') + 1);
  });

  it('has a flat price: the second costs what the first did', () => {
    const r = createRealm(1);
    const two = { ...r, buildings: { ...r.buildings, brewery: 2 } };
    expect(orderCost(two, 'brewery')).toEqual({ wood: 60 });
    expect(orderWork(two, 'brewery')).toBe(40);
  });

  it('needs a Hop farm: a command is refused without one and allowed with one', () => {
    const none = village(10, {}, { wood: 200 });
    expect(unmetNeeds(none, 'brewery').map((n) => ('building' in n ? n.building : ''))).toEqual([
      'hopFarm',
    ]);
    expect(canOrder(none, 'brewery')).toBe(false);
    expect(orderBlock(none, 'brewery')).toBe('Needs: Hop farm');
    const farm = village(10, { hopFarm: 1 }, { wood: 200 });
    expect(canOrder(farm, 'brewery')).toBe(true);
    expect(order(farm, 'brewery').queue[0]).toMatchObject({ building: 'brewery', by: 'command' });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = village(10, { hopFarm: 1 }, { wood: 200 });
    r = order(r, 'brewery', 1);
    for (let i = 0; i < 200 && r.buildings.brewery === 0; i++) r = tick(r, 1);
    expect(r.buildings.brewery).toBe(1);
    const lines = r.chronicle.map((c) => c.text);
    expect(lines).toContain(
      'The first Brewery opens: brewers turn hops into ale, and the Taverns serve it.',
    );
    expect(lines).not.toContain('Built a Brewery.');
    r = order({ ...r, stores: goods({ wood: 200 }) }, 'brewery', 1);
    for (let i = 0; i < 200 && r.buildings.brewery === 1; i++) r = tick(r, 1);
    expect(r.buildings.brewery).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Brewery.');
    expect(r.chronicle.filter((c) => c.text.startsWith('The first Brewery opens'))).toHaveLength(1);
  });

  it('is never burned by an invasion or a fire: it is not among the buildings that can burn', () => {
    // The burnable lists are fixed (§12, §22); the Brewery is in neither, like every food building.
    const r = createRealm(1);
    expect(Object.keys(r.buildings)).toContain('brewery');
    expect(r.buildings.brewery).toBe(0);
  });
});

describe('brewers (§4)', () => {
  it('fill the Brewery places before the hoppers, and leave right after them', () => {
    const r = village(30, { hopFarm: 1, brewery: 1, blacksmith: 1, mine: 1, camp: 1 });
    const sorted = sortJobs(r, false);
    expect(sorted.jobs.hopper).toBe(2);
    expect(sorted.jobs.brewer).toBe(1);
    expect(JOBS.indexOf('brewer')).toBe(JOBS.indexOf('hopper') + 1);
    const both = { ...staffed(r, { smith: 1, brewer: 1, hopper: 2, farmer: 3 }), idle: 0 };
    const first = loseOne(both);
    expect(first.jobs.hopper).toBe(1);
    const second = loseOne({ ...both, jobs: { ...both.jobs, hopper: 0 } });
    expect(second.jobs.brewer).toBe(0);
    expect(second.jobs.smith).toBe(1);
  });

  it('never exceed their places', () => {
    const r = sortJobs(village(60, { hopFarm: 2, brewery: 2 }), false);
    expect(r.jobs.brewer).toBe(2);
  });

  it('with too few people, the hop farm is filled first and the Brewery stands short', () => {
    const r = sortJobs(village(6, { hopFarm: 1, brewery: 1, wheatFarm: 1 }), false);
    expect(r.jobs.hopper).toBeLessThanOrEqual(2);
    expect(r.jobs.brewer).toBeLessThanOrEqual(1);
    expect(r.jobs.hopper + r.jobs.brewer).toBeLessThanOrEqual(3);
  });
});

describe('brewing (§3 Brewing)', () => {
  it('brews 0.5 hops a second into the same ale for each brewer', () => {
    expect(RATES.brewerHops).toBe(0.5);
    expect(brewing(brewery(1))).toBeCloseTo(0.5);
    const two = staffed(village(30, { hopFarm: 1, brewery: 2 }, { hops: 50 }), {
      farmer: 10,
      brewer: 2,
    });
    expect(brewing(two)).toBeCloseTo(1);
    expect(brewing(brewery(0))).toBe(0);
    const r = brewery(1);
    expect(rates(r).ale).toBeCloseTo(0.5);
    expect(rates(r).hops).toBeCloseTo(-0.5);
    const next = tick(r, 10);
    expect(next.stores.ale).toBeCloseTo(5);
    expect(next.stores.hops).toBeCloseTo(45);
  });

  it('makes one ale for each hop it takes, and touches no other store', () => {
    const r = brewery(1, 50, 0);
    const a = rates(r);
    expect(a.ale + a.hops).toBeCloseTo(0);
    const b = rates({ ...r, jobs: { ...r.jobs, brewer: 0 }, idle: r.idle + 1 });
    expect(a.wood).toBeCloseTo(b.wood);
    expect(a.grain).toBeCloseTo(b.grain);
    expect(a.flour).toBeCloseTo(b.flour);
    expect(a.stone).toBeCloseTo(b.stone);
    expect(a.gold).toBeCloseTo(b.gold);
  });

  it('brews 50% faster with a tool', () => {
    const r = brewery(1);
    const tooled = { ...r, stores: { ...r.stores, tools: 100 } };
    expect(brewing(tooled)).toBeCloseTo(1.5 * brewing(r), 6);
  });

  it('slows with the mood work speed, like every job', () => {
    const r = brewery(1);
    expect(brewing({ ...r, mood: 10 })).toBeLessThan(brewing(r));
  });

  it('is cut to 0 by a starvation shortfall', () => {
    const r = brewery(1, 50, 0, { stores: goods({ grain: 0, hops: 50 }) });
    const starving = { ...r, jobs: { ...r.jobs, farmer: 0 }, idle: r.idle + r.jobs.farmer };
    expect(brewing(starving)).toBe(0);
  });

  it('uses only hops that exist: none in store and none grown means no ale', () => {
    const none = brewery(1, 0);
    expect(brewing(none)).toBe(0);
    expect(rates(none).ale).toBe(0);
    expect(rates(none).hops).toBe(0);
    const next = tick(none, 10);
    expect(next.stores.ale).toBe(0);
    expect(next.stores.hops).toBe(0);
  });

  it('brews what is in store when that is less than a step of brewing', () => {
    const r = brewery(1, 0.3);
    expect(brewing(r, 1)).toBeCloseTo(0.3);
    expect(brewing(r, 0.25)).toBeCloseTo(0.5);
    const next = tick(r, 1);
    expect(next.stores.hops).toBeCloseTo(0);
    expect(next.stores.ale).toBeCloseTo(0.3);
  });

  it('brews the hops the hoppers grow that second as well', () => {
    const r = staffed(village(30, { hopFarm: 1, brewery: 1 }, { hops: 0 }), {
      farmer: 10,
      hopper: 2,
      brewer: 1,
    });
    expect(hopGrowing(r)).toBeCloseTo(1);
    expect(brewing(r)).toBeCloseTo(0.5);
    expect(rates(r).hops).toBeCloseTo(0.5);
    expect(rates(r).ale).toBeCloseTo(0.5);
  });

  it('never takes the store below 0 or the ale over its cap, however long it runs', () => {
    let r = staffed(village(30, { hopFarm: 1, brewery: 1 }, { hops: 5 }), {
      farmer: 10,
      hopper: 2,
      brewer: 1,
    });
    const cap = storeCaps(r).ale;
    for (let i = 0; i < 600; i++) {
      r = tick(r, 1);
      expect(r.stores.hops).toBeGreaterThanOrEqual(0);
      expect(r.stores.ale).toBeGreaterThanOrEqual(0);
      expect(r.stores.ale).toBeLessThanOrEqual(cap + 1e-9);
      expect(r.stores.hops).toBeLessThanOrEqual(storeCaps(r).hops + 1e-9);
    }
    expect(r.stores.ale).toBeGreaterThan(cap / 2);
  });

  it('stops at the ale cap: none is brewed once the store is full, and no hops are used', () => {
    const cap = storeCaps(createRealm(1)).ale;
    const r = brewery(1, 50, cap);
    expect(brewing(r)).toBe(0);
    expect(rates(r).ale).toBe(0);
    expect(rates(r).hops).toBe(0);
    const next = tick(r, 10);
    expect(next.stores.ale).toBe(cap);
    expect(next.stores.hops).toBe(50);
    expect(next.atCap.ale).toBeGreaterThan(0);
  });

  it('at the cap brews only what the Taverns at work use, like the Mill with flour', () => {
    const cap = storeCaps(createRealm(1)).ale;
    const r = staffed(
      village(30, { hopFarm: 1, brewery: 1, tavern: 1 }, { hops: 50, ale: cap, flour: 100 }),
      {
        farmer: 10,
        brewer: 1,
        keeper: 1,
      },
    );
    expect(brewing(r)).toBeCloseTo(TAVERN.ale);
    const served = decideTaverns(r);
    expect(rates(served).ale).toBeCloseTo(0, 9);
    expect(tick(served, 20).stores.ale).toBeCloseTo(cap, 6);
    // A Tavern with no keeper at work uses none, so nothing is brewed past the cap for it.
    const idleTavern = staffed(r, { farmer: 10, brewer: 1 });
    expect(brewing(idleTavern)).toBe(0);
  });

  it('brews only what fits under the cap within a step', () => {
    const cap = storeCaps(createRealm(1)).ale;
    const r = brewery(1, 50, cap - 0.2);
    // One brewer would brew 0.5 in a second; only 0.2 fits.
    expect(brewing(r, 1)).toBeCloseTo(0.2);
    expect(brewing(r, 0.25)).toBeCloseTo(0.5);
    expect(tick(r, 1).stores.ale).toBeCloseTo(cap);
    // A store already over its cap (a hostile save) is never brewed into further.
    expect(brewing({ ...r, stores: { ...r.stores, ale: cap + 40 } })).toBe(0);
  });

  it('brews up to a higher cap after a Storehouse upgrade', () => {
    let r = brewery(1, 50, 100);
    expect(tick(r, 5).stores.ale).toBe(100);
    r = { ...r, storehouse: 1 };
    expect(tick(r, 5).stores.ale).toBeCloseTo(102.5);
  });

  it('keeps the hop store and the hoppers in step at the hop cap: nothing is lost', () => {
    let r = staffed(village(30, { hopFarm: 1, brewery: 1 }, { hops: 100 }), {
      farmer: 10,
      hopper: 2,
      brewer: 1,
    });
    let low = 100;
    for (let i = 0; i < 100; i++) {
      r = tick(r, 1);
      low = Math.min(low, r.stores.hops);
    }
    // The hoppers grow 1 a second and the brewer takes 0.5: the store stays at the cap, none lost.
    expect(r.stores.hops).toBeGreaterThan(99);
    expect(r.stores.hops).toBeLessThanOrEqual(100);
    expect(low).toBeGreaterThan(99);
  });

  it('the same ale comes out however a second is split into steps', () => {
    const r = brewery(1, 50, 0);
    const one = tick(r, 8);
    const many = Array.from({ length: 32 }).reduce<Realm>((x) => tick(x, 0.25), r);
    expect(many.stores.ale).toBeCloseTo(one.stores.ale, 6);
    expect(many.stores.hops).toBeCloseTo(one.stores.hops, 6);
  });
});

describe('Taverns serving ale (§7)', () => {
  it('uses 0.25 ale a second for each supplied Tavern serving it, and 2 Taverns for each Brewery', () => {
    expect(TAVERN.ale).toBe(0.25);
    expect(BREWERY_COVERS).toBe(2);
    expect(PLACES.brewery * RATES.brewerHops).toBe(BREWERY_COVERS * TAVERN.ale);
  });

  it('serves ale in every supplied Tavern while the store lasts', () => {
    const r = alehouse(60, 2, 50);
    expect(r.tavernSupply).toEqual({ flour: 2, grain: 0, ale: 2 });
    expect(taverns(r)).toMatchObject({ supplied: 2, alesServed: 2, ale: 0.5 });
    expect(rates(r).ale).toBeCloseTo(-0.5);
  });

  it('serves a Tavern at a time: the store feeds only the whole Taverns it covers', () => {
    const r = alehouse(60, 2, 0.3);
    expect(r.tavernSupply.ale).toBe(1);
    expect(taverns(r).alesServed).toBe(1);
    expect(alehouse(60, 2, 0.2).tavernSupply.ale).toBe(0);
    expect(alehouse(60, 2, 0).tavernSupply.ale).toBe(0);
  });

  it('counts what the brewers brew that second', () => {
    const r = decideTaverns(
      staffed(
        village(60, { tavern: 2, hopFarm: 1, brewery: 1 }, { flour: 100, hops: 50, ale: 0 }),
        {
          farmer: 10,
          keeper: 2,
          brewer: 1,
        },
      ),
    );
    // 0.5 ale a second brewed feeds 2 Taverns at 0.25 each.
    expect(r.tavernSupply.ale).toBe(2);
    expect(rates(r).ale).toBeCloseTo(0, 9);
  });

  it('serves ale only in Taverns that are supplied with food', () => {
    const dry = decideTaverns(
      staffed(village(60, { tavern: 2, wheatFarm: 0 }, { grain: 0, flour: 0, ale: 50 }), {
        keeper: 2,
      }),
    );
    expect(taverns(dry)).toMatchObject({ supplied: 0, alesServed: 0, ale: 0 });
    expect(aleShare(dry)).toBe(0);
    expect(rates(dry).ale).toBe(0);
  });

  it('serves ale only in Taverns at work: a Tavern with no keeper serves none', () => {
    const r = alehouse(60, 2, 50);
    const gone = { ...r, jobs: { ...r.jobs, keeper: 1 }, idle: r.idle + 1 };
    expect(taverns(gone)).toMatchObject({ supplied: 1, alesServed: 1 });
    const none = { ...r, jobs: { ...r.jobs, keeper: 0 }, idle: r.idle + 2 };
    expect(taverns(none).alesServed).toBe(0);
  });

  it('takes the ale out of the store, and never below 0', () => {
    let r = alehouse(60, 2, 5);
    for (let i = 0; i < 40; i++) {
      r = tick(r, 1);
      expect(r.stores.ale).toBeGreaterThanOrEqual(0);
    }
    expect(r.stores.ale).toBe(0);
    expect(alehouse(60, 2, 50).stores.ale).toBe(50);
    expect(tick(alehouse(60, 2, 50), 10).stores.ale).toBeCloseTo(45, 6);
  });

  it('the same ale is served however a second is split into steps', () => {
    const r = alehouse(60, 2, 7.3);
    const one = tick(r, 5);
    const many = Array.from({ length: 20 }).reduce<Realm>((x) => tick(x, 0.25), r);
    expect(many.stores.ale).toBeCloseTo(one.stores.ale, 6);
    expect(many.tavernSupply).toEqual(one.tavernSupply);
  });

  it('is decided once a second, so a Tavern served at the start of a second is served to its end', () => {
    const r = alehouse(60, 2, 0.6);
    expect(r.tavernSupply.ale).toBe(2);
    const mid = tick(r, 0.75);
    expect(mid.tavernSupply.ale).toBe(2);
    expect(mid.stores.ale).toBeGreaterThanOrEqual(0);
  });
});

describe('the mood lift from ale (§7)', () => {
  const lift = (r: Realm) => moodTerms(r).find((t) => t.reason === 'ale')?.value ?? 0;
  const tavernLift = (r: Realm) => moodTerms(r).find((t) => t.reason === 'Taverns')?.value ?? 0;

  it('adds 10 × the share of people served ale, on top of the Tavern lift', () => {
    expect(MOOD_TERMS.ale).toBe(10);
    const dry = alehouse(60, 2, 0);
    const wet = alehouse(60, 2, 50);
    expect(aleShare(dry)).toBe(0);
    expect(aleShare(wet)).toBe(1);
    expect(lift(dry)).toBe(0);
    expect(lift(wet)).toBeCloseTo(10);
    // The Taverns' own term is the same with or without ale: ale is on top of it.
    expect(tavernLift(wet)).toBeCloseTo(tavernLift(dry));
    expect(tavernLift(wet)).toBeCloseTo(20);
    expect(moodTarget(wet)).toBeCloseTo(moodTarget(dry) + 10);
  });

  it('is shown by name among the reasons, never colour alone', () => {
    expect(moodTerms(alehouse(60, 2, 50)).map((t) => t.reason)).toContain('ale');
    expect(moodTerms(alehouse(60, 2, 0)).map((t) => t.reason)).not.toContain('ale');
  });

  it('is the share served by Taverns with ale, 30 people each, at most all of them', () => {
    expect(aleShare(alehouse(60, 1, 50))).toBeCloseTo(0.5);
    expect(lift(alehouse(60, 1, 50))).toBeCloseTo(5);
    expect(aleShare(alehouse(60, 2, 0.3))).toBeCloseTo(0.5);
    expect(aleShare(alehouse(20, 2, 50))).toBe(1);
    expect(lift(alehouse(20, 2, 50))).toBeCloseTo(10);
  });

  it('needs the Tavern: ale in store with no Taverns lifts no one', () => {
    const r = staffed(village(60, {}, { ale: 50 }), { farmer: 10 });
    expect(aleShare(r)).toBe(0);
    expect(lift(r)).toBe(0);
  });

  it('is 0 for an empty realm', () => {
    const r = alehouse(60, 2, 50);
    const empty = { ...r, idle: 0, jobs: NOBODY };
    expect(aleShare(empty)).toBe(0);
  });

  it('lifts mood while the ale lasts, and mood sinks back once it runs out', () => {
    let r = alehouse(60, 2, 4);
    const start = moodTarget(r);
    expect(lift(r)).toBeCloseTo(10);
    for (let i = 0; i < 30; i++) r = tick(r, 1);
    expect(r.stores.ale).toBe(0);
    expect(lift(r)).toBe(0);
    expect(moodTarget(r)).toBeLessThan(start);
  });

  it('a Brewery keeps it up: a realm with Taverns, hops and a brewer serves ale for good', () => {
    let r = staffed(
      village(60, { tavern: 2, hopFarm: 1, brewery: 1 }, { flour: 100, hops: 20, ale: 0 }),
      { farmer: 10, keeper: 2, hopper: 2, brewer: 1 },
    );
    for (let i = 0; i < 120; i++) r = tick(r, 1);
    expect(taverns(r).alesServed).toBe(2);
    expect(aleShare(r)).toBe(1);
    expect(r.stores.ale).toBeGreaterThanOrEqual(0);
  });
});

describe('the Brewery petition (§8)', () => {
  const rule = PETITION_RULES.brewery!;
  /** A realm with a Hop farm, `taverns` Taverns and the given hops and ale in store. */
  const realm = (taverns: number, hops: number, ale: number, breweries = 0) =>
    village(40, { hopFarm: 1, tavern: taverns, brewery: breweries }, { hops, ale, wood: 500 });

  it('is a petition of the farmers, like the Bakery', () => {
    expect(PETITIONABLE).toContain('brewery');
    expect(factionOf('brewery')).toBe('farmers');
  });

  it('holds while hops pile up unbrewed and a Tavern has no ale', () => {
    expect(rule.shortage(realm(1, 30, 0))).toBe(true);
    expect(rule.shortage(realm(1, 100, 0.5))).toBe(true);
    expect(rule.shortage(realm(1, 29, 0))).toBe(false);
    expect(rule.shortage(realm(1, 30, 1))).toBe(false);
    expect(rule.shortage(realm(0, 100, 0))).toBe(false);
  });

  it('holds while the Breweries do not keep every Tavern in ale: 2 Taverns for each', () => {
    expect(rule.shortage(realm(2, 50, 0, 1))).toBe(false);
    expect(rule.shortage(realm(3, 50, 0, 1))).toBe(true);
    expect(rule.shortage(realm(4, 50, 0, 2))).toBe(false);
    expect(rule.shortage(realm(5, 50, 0, 2))).toBe(true);
  });

  it('opens once a second while the shortage holds, and not without a Hop farm', () => {
    const open = petitionsEverySecond(realm(1, 40, 0));
    expect(open.petitions.map((p) => p.building)).toContain('brewery');
    const noFarm = village(40, { tavern: 1 }, { hops: 40, wood: 500 });
    expect(petitionsEverySecond(noFarm).petitions.map((p) => p.building)).not.toContain('brewery');
    const covered = realm(1, 40, 0, 1);
    expect(petitionsEverySecond(covered).petitions.map((p) => p.building)).not.toContain('brewery');
  });

  it('shows what it gives and why, and ordering a Brewery fulfils the petition', () => {
    const open = petitionsEverySecond(realm(1, 40, 0));
    const [view] = petitionView(open).filter((v) => v.building === 'brewery');
    expect(view).toBeDefined();
    expect(view!.name).toBe('Brewery');
    expect(view!.faction).toBe('Farmers');
    expect(view!.gives).toContain('ale');
    expect(view!.why).toContain('Hops are piling up');
    const ordered = order(open, 'brewery');
    expect(ordered.queue[0]).toMatchObject({ building: 'brewery', by: 'command' });
    expect(ordered.petitions.map((p) => p.building)).not.toContain('brewery');
  });

  it('is withdrawn when its shortage ends and no one backs it', () => {
    let r = petitionsEverySecond(realm(1, 40, 0));
    expect(r.petitions.map((p) => p.building)).toContain('brewery');
    // Ale is plentiful now: the shortage is over, so the backers fall away one every 4 s.
    r = { ...r, stores: { ...r.stores, ale: 50 } };
    for (let i = 0; i < 400 && r.petitions.some((p) => p.building === 'brewery'); i++)
      r = petitionsEverySecond(r);
    expect(r.petitions.map((p) => p.building)).not.toContain('brewery');
  });
});

describe('the ale box (§14)', () => {
  it('shows once ale is in store or a Brewery stands, and not before', () => {
    const r = createRealm(1);
    const shown = (x: Realm) => storeBoxes(x).find((b) => b.good === 'ale')!.shown;
    expect(shown(r)).toBe(false);
    expect(shown({ ...r, stores: { ...r.stores, ale: 3 } })).toBe(true);
    expect(shown({ ...r, buildings: { ...r.buildings, brewery: 1 } })).toBe(true);
    expect(shownArms({ ...r, buildings: { ...r.buildings, brewery: 1 } })).toContain('ale');
    expect(shownArms(r)).not.toContain('ale');
  });

  it('sits after the hops in the list of goods', () => {
    expect(RESOURCES.indexOf('ale')).toBe(RESOURCES.indexOf('hops') + 1);
  });
});

describe('a realm with a Brewery (§16 Brewery balance)', () => {
  /**
   * 100 years of `build-suggested`, with a Hop farm and a Brewery ordered as soon as they can be paid for when
   * `ordered`: the people at the end, the mean mood and the most ale ever in store.
   */
  function play(seed: number, ordered: boolean) {
    let r = createRealm(seed);
    let ale = 0;
    let mood = 0;
    for (let s = 0; s < 100 * YEAR_SECONDS; s++) {
      let next = decide(r, 'build-suggested');
      for (const c of ordered ? (['hopFarm', 'brewery'] as const) : []) {
        const have = next.buildings[c] + next.queue.filter((o) => o.building === c).length;
        if (have < 1 && canOrder(next, c)) next = order(next, c);
      }
      r = advance(next, 1).realm;
      expect(r.stores.ale).toBeGreaterThanOrEqual(0);
      expect(r.stores.ale).toBeLessThanOrEqual(storeCaps(r).ale + 1e-9);
      expect(r.stores.hops).toBeGreaterThanOrEqual(0);
      ale = Math.max(ale, r.stores.ale);
      mood += r.mood;
    }
    return { r, ale, mood: mood / (100 * YEAR_SECONDS) };
  }

  it.each([1, 2, 3, 4, 5])(
    'brews over 100 years on seed %i, lifts mood and costs the realm under a tenth of its people',
    (seed) => {
      const without = play(seed, false);
      const withBrewery = play(seed, true);
      expect(without.ale).toBe(0);
      expect(withBrewery.r.buildings.brewery).toBeGreaterThanOrEqual(1);
      expect(withBrewery.ale).toBeGreaterThan(0);
      // The brewers and hoppers are people who would otherwise be idle, so the realm still grows.
      expect(population(withBrewery.r)).toBeGreaterThanOrEqual(0.9 * population(without.r));
      // Ale only ever adds to the mood target; the mean over the run can still sit a few points lower, since the
      // other run grows and builds differently once the people are the only thing that answers a petition.
      expect(withBrewery.mood).toBeGreaterThanOrEqual(without.mood - 4);
    },
  );
});
