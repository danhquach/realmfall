import { describe, expect, it } from 'vitest';
import {
  CONSTRUCTION_INFO,
  PETITION_RULES,
  TAVERN,
  YEAR_SECONDS,
  awayFrom,
  canOrder,
  createRealm,
  equip,
  everySecond,
  farmersNeeded,
  decideTaverns,
  grinding,
  loseOne,
  millersNeeded,
  moodLine,
  moodTarget,
  moodTerms,
  order,
  orderCost,
  orderWork,
  peopleLine,
  petitionView,
  petitionsEverySecond,
  places,
  population,
  rates,
  storeCaps,
  tavernShare,
  taverns,
  tick,
  toolsLine,
  type Realm,
} from './realm.ts';
import { askedFor, withoutBasic } from './basicPetitions.testing.ts';
import { advance } from './loop.ts';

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

/**
 * A village of `people` with the given buildings and stores, sorted into places: 8 Wheat farms, a
 * House for each 5 people and nothing for people to build (no wood, no camp), so no one arrives.
 */
function village(
  people: number,
  built: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
): Realm {
  const base = createRealm(1);
  return withoutBasic(
    everySecond({
      ...base,
      idle: people,
      jobs: NOBODY,
      mood: 60,
      stores: {
        grain: 100,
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
        ...stores,
      },
      buildings: {
        house: Math.floor(people / 5),
        wheatFarm: 8,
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
        ...built,
      },
      ...fields,
    }),
  );
}

/** The value of the "Taverns" mood term, or 0 when it is not among the terms. */
const taverned = (r: Realm) => moodTerms(r).find((t) => t.reason === 'Taverns')?.value ?? 0;

describe('the Tavern (§5)', () => {
  it('costs 70 wood and 50 work, has 1 keeper place and needs nothing', () => {
    const r = createRealm(1);
    expect(CONSTRUCTION_INFO.tavern.name).toBe('Tavern');
    expect(orderCost(r, 'tavern')).toEqual({ wood: 70 });
    expect(orderWork(r, 'tavern')).toBe(50);
    expect(canOrder(r, 'tavern')).toBe(true);
    expect(places(r, 'keeper')).toBe(0);
    expect(places({ ...r, buildings: { ...r.buildings, tavern: 3 } }, 'keeper')).toBe(3);
  });

  it('costs the same for every Tavern, however many stand', () => {
    const r = village(20, { tavern: 4 });
    expect(orderCost(r, 'tavern', 2)).toEqual({ wood: 140 });
    expect(orderWork(r, 'tavern')).toBe(50);
  });

  it('is a command, which a petition only suggests, not something people plan for themselves (§6)', () => {
    const r = village(20, {}, { wood: 500 });
    expect(r.queue.map((o) => o.building)).not.toContain('tavern');
    expect(order(r, 'tavern').queue[0]).toMatchObject({ building: 'tavern', by: 'command' });
  });

  it('is built like any building and written to the Chronicle', () => {
    let r = { ...village(10, {}, { wood: 100 }) };
    r = order(r, 'tavern');
    for (let i = 0; i < 200 && r.buildings.tavern === 0; i++) r = tick(r, 1);
    expect(r.buildings.tavern).toBe(1);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Tavern.');
  });
});

describe('keepers in the sort and when people leave (§4 Jobs)', () => {
  it('fills keeper places after the woodcutters and before the smiths and miners', () => {
    // 6 people: 3 farmers feed them, 3 are left for a camp, a Tavern, a Blacksmith and a Mine.
    const r = village(6, { wheatFarm: 2, camp: 1, tavern: 1, blacksmith: 1, mine: 1 });
    expect(r.jobs).toMatchObject({ farmer: 3, woodcutter: 2, keeper: 1, smith: 0, miner: 0 });
    const fewer = village(5, { wheatFarm: 2, camp: 0, tavern: 1, blacksmith: 1, mine: 1 });
    expect(fewer.jobs).toMatchObject({ farmer: 3, keeper: 1, smith: 1, miner: 0 });
    expect(peopleLine(fewer)).toBe('3 farmers, 1 smith, 1 Tavern keeper');
  });

  it('gives each Tavern one keeper, and the rest idle or back to the farms', () => {
    const r = village(20, { tavern: 4, wheatFarm: 3 });
    expect(r.jobs.keeper).toBe(4);
    expect(places(r, 'keeper')).toBe(4);
    expect(peopleLine(r)).toContain('4 Tavern keepers');
  });

  it('makes keepers leave after the smiths, before the woodcutters', () => {
    let r: Realm = {
      ...village(10),
      idle: 0,
      jobs: {
        ...NOBODY,
        miner: 1,
        quarryman: 0,
        hopper: 0,
        brewer: 0,
        orchardist: 0,
        herder: 0,
        smith: 1,
        keeper: 2,
        woodcutter: 1,
        builder: 1,
        miller: 1,
        farmer: 1,
      },
    };
    const left: string[] = [];
    while (population(r) > 0) {
      const next = loseOne(r);
      for (const j of Object.keys(NOBODY) as (keyof typeof NOBODY)[])
        if (next.jobs[j] < r.jobs[j]) left.push(j);
      r = next;
    }
    expect(left).toEqual([
      'miner',
      'smith',
      'keeper',
      'keeper',
      'woodcutter',
      'builder',
      'miller',
      'farmer',
    ]);
  });

  it('does not count keepers among the workers without a tool for the Blacksmith petition (§8)', () => {
    const r: Realm = {
      ...village(20, { mine: 1, blacksmith: 1 }),
      idle: 0,
      jobs: { ...NOBODY, farmer: 5, keeper: 6, smith: 1, miner: 3 },
    };
    // 15 workers, 6 of them keepers: 9 tool users, under the 10 the petition needs.
    expect(PETITION_RULES.blacksmith!.shortage({ ...r, stores: { ...r.stores, tools: 0 } })).toBe(
      false,
    );
    const more = { ...r, jobs: { ...r.jobs, farmer: 6 } };
    expect(
      PETITION_RULES.blacksmith!.shortage({ ...more, stores: { ...more.stores, tools: 0 } }),
    ).toBe(true);
  });

  it('gives keepers no tool: a Tavern works the same with one', () => {
    const jobs = { ...NOBODY, farmer: 2, keeper: 3, smith: 1 };
    expect(equip(100, jobs)).toEqual({ ...NOBODY, farmer: 2, smith: 1 });
    const r = { ...village(10), stores: { ...village(10).stores, tools: 50 } };
    const staffed: Realm = { ...r, idle: 4, jobs: { ...NOBODY, farmer: 3, keeper: 3 } };
    // 6 workers, 3 of them keepers: only the 3 farmers can hold a tool.
    expect(toolsLine(staffed)).toBe('3 of 3 workers have tools');
  });
});

describe('what a Tavern uses (§7)', () => {
  it('takes 0.2 flour a second from the flour left after eating', () => {
    const r = village(10, { tavern: 1 }, { flour: 50 });
    expect(r.jobs.keeper).toBe(1);
    expect(taverns(r)).toEqual({
      flour: TAVERN.flour,
      grain: 0,
      ale: 0,
      supplied: 1,
      alesServed: 0,
    });
    // People eat no flour: the Tavern's is all that leaves the store.
    expect(rates(r).flour).toBeCloseTo(-0.2, 9);
  });

  it('takes 0.6 grain a second when there is no flour', () => {
    const r = village(10, { tavern: 1 }, { flour: 0, grain: 100 });
    expect(taverns(r)).toEqual({
      flour: 0,
      grain: TAVERN.grain,
      ale: 0,
      supplied: 1,
      alesServed: 0,
    });
    // Moving the keeper to idle leaves everything else as it was: the difference is the Tavern's grain.
    expect(
      rates(r).grain - rates({ ...r, jobs: { ...r.jobs, keeper: 0 }, idle: r.idle + 1 }).grain,
    ).toBeCloseTo(-TAVERN.grain, 9);
  });

  it('takes flour first when both exist', () => {
    const r = village(10, { tavern: 1 }, { flour: 50, grain: 100 });
    expect(taverns(r)).toMatchObject({ flour: TAVERN.flour, grain: 0 });
  });

  it('takes only what the bakers leave: flour that baking uses up falls back to grain', () => {
    // A baker bakes the 0.5 flour in store within the second, so none is left for the Tavern.
    const base = village(10, { tavern: 1, bakery: 1 }, { flour: 0.5, grain: 100 });
    const r = decideTaverns({ ...base, jobs: { ...NOBODY, baker: 1, keeper: 1 }, idle: 8 });
    expect(taverns(r)).toEqual({
      flour: 0,
      grain: TAVERN.grain,
      ale: 0,
      supplied: 1,
      alesServed: 0,
    });
  });

  it('serves no one without a keeper or without food', () => {
    const unstaffed = { ...village(10, { tavern: 1 }, { flour: 50 }), jobs: NOBODY, idle: 10 };
    expect(taverns(unstaffed).supplied).toBe(0);
    const dry = village(10, { tavern: 1, wheatFarm: 0 }, { flour: 0, grain: 0 });
    expect(taverns(dry)).toEqual({ flour: 0, grain: 0, ale: 0, supplied: 0, alesServed: 0 });
    expect(rates(dry).grain).toBeLessThanOrEqual(
      rates({ ...dry, buildings: { ...dry.buildings, tavern: 0 } }).grain + 1e-9,
    );
  });

  it('supplies Taverns one whole Tavern at a time, flour first, the rest by grain', () => {
    // Flour for exactly 2 Taverns after eating, grain for the third.
    const r = village(10, { tavern: 3 }, { flour: 0.4, grain: 100 });
    const t = taverns(r);
    expect(t.supplied).toBe(3);
    expect(t.flour).toBeCloseTo(0.4, 9);
    expect(t.grain).toBeCloseTo(0.6, 9);
  });

  it('never takes a store below zero, over a long run with scarce food', () => {
    let r = village(10, { tavern: 2, mill: 1 }, { flour: 2, grain: 6 });
    for (let i = 0; i < 400; i++) {
      r = tick(r, 0.25);
      for (const v of Object.values(r.stores)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it.each([
    ['0.85 flour', { flour: 0.85, grain: 0 }],
    ['1.5 grain', { flour: 0, grain: 1.5 }],
  ])('supplies the same near-empty store whatever the step: %s', (_, stores) => {
    // 2 keepers, 2 Taverns, nothing made: a whole second's food or nothing.
    const r = village(2, { tavern: 2, wheatFarm: 0 }, stores);
    expect(r.jobs.keeper).toBe(2);
    const run = (n: number) => {
      let x = r;
      for (let i = 0; i < n; i++) x = tick(x, 1 / n);
      return x;
    };
    const one = run(1);
    for (const n of [10, 100]) {
      const split = run(n);
      for (const k of Object.keys(r.stores) as (keyof Realm['stores'])[])
        expect(split.stores[k]).toBeCloseTo(one.stores[k], 6);
    }
    expect(tavernShare(r)).toBe(taverned(r) / 20);
    expect(tavernShare(run(10))).toBe(tavernShare(one));
  });

  it('keeps a Tavern fed at the start of a second fed to its end', () => {
    // 2 people, 2 Taverns, 2 keepers, no flour, 2.78 grain, nothing grown: the second's grain
    // (2.78 − 1 eaten) feeds both (1.2), and every split of the second agrees.
    const r = village(2, { tavern: 2, wheatFarm: 0 }, { flour: 0, grain: 2.78 });
    expect(r.tavernSupply).toEqual({ flour: 0, grain: 2, ale: 0 });
    const run = (n: number) => {
      let x = r;
      for (let i = 0; i < n; i++) x = tick(x, 1 / n);
      return x;
    };
    const one = run(1);
    expect(one.stores.grain).toBeCloseTo(0.58, 9);
    for (const n of [4, 100]) expect(run(n).stores.grain).toBeCloseTo(0.58, 9);
    // Mid-second the decision holds: the Taverns serve at every step.
    let x = r;
    for (let i = 0; i < 4; i++) {
      expect(taverns(x).supplied).toBe(2);
      x = tick(x, 0.25);
    }
  });

  it('agrees exactly across 1 × 1 s, 4 × 0.25 s and 100 × 0.01 s on stores and supply', () => {
    // A fixed pseudo-random table of small realms, near-empty stores included.
    let seed = 12345;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const amounts = [0, 0.3, 0.45, 1, 1.5, 2.78, 6, 40];
    for (let i = 0; i < 80; i++) {
      const r = village(
        2 + next(13),
        { tavern: next(4), mill: next(2), wheatFarm: next(3), house: 10 },
        { flour: amounts[next(8)]!, grain: amounts[next(8)]! },
      );
      const run = (n: number) => {
        let x = r;
        for (let j = 0; j < n; j++) x = tick(x, 1 / n);
        return x;
      };
      const one = run(1);
      for (const n of [4, 100]) {
        const split = run(n);
        for (const k of Object.keys(r.stores) as (keyof Realm['stores'])[])
          expect(split.stores[k], `realm ${i}, ${n} steps, ${k}`).toBeCloseTo(one.stores[k], 9);
        expect(split.tavernSupply, `realm ${i}, ${n} steps`).toEqual(one.tavernSupply);
        expect(split.jobs).toEqual(one.jobs);
      }
    }
  });

  it('does not depend on how a step is split', () => {
    const flour = village(10, { tavern: 1, mill: 1 }, { flour: 50, grain: 100 });
    const grain = village(10, { tavern: 2 }, { flour: 0, grain: 100 });
    for (const r of [flour, grain]) {
      const once = tick(r, 0.75);
      let split = r;
      for (let i = 0; i < 3; i++) split = tick(split, 0.25);
      for (const k of Object.keys(r.stores) as (keyof Realm['stores'])[])
        expect(split.stores[k]).toBeCloseTo(once.stores[k], 9);
      // Over whole seconds too, with the sort in between.
      const whole = advance(r, 12).realm;
      let ones = r;
      for (let i = 0; i < 12; i++) ones = tick(ones, 1);
      for (const k of Object.keys(r.stores) as (keyof Realm['stores'])[])
        expect(whole.stores[k]).toBeCloseTo(ones.stores[k], 6);
    }
  });

  it('makes the millers grind the Taverns' + "' flour too, even at the flour cap", () => {
    const cap = storeCaps(createRealm(1)).flour;
    const base = village(10, { mill: 1 }, { flour: cap, grain: 100 });
    const withTavern = village(10, { mill: 1, tavern: 1 }, { flour: cap, grain: 100 });
    expect(grinding(withTavern) - grinding(base)).toBeCloseTo(TAVERN.flour, 9);
    let r = withTavern;
    for (let i = 0; i < 40; i++) r = tick(r, 0.25);
    expect(r.stores.flour).toBeCloseTo(cap, 6);
    expect(taverns(r).supplied).toBe(1);
  });
});

describe('Taverns in the Mill and farm sort (§4 Jobs)', () => {
  it('count their flour among the millers needed: ⌈(bread ÷ 1 + 0.2 × Taverns) ÷ 1.5⌉', () => {
    // 14 people need 1.4 bread a second: 1 miller; the Tavern's 0.2 tips it to 2.
    expect(millersNeeded(village(14, { mill: 1, bakery: 2 }))).toBe(1);
    expect(millersNeeded(village(14, { mill: 1, bakery: 2, tavern: 1 }))).toBe(2);
  });

  it('count the grain they use among the farmers needed', () => {
    // 10 people: 5 food → 5.5 grain → 4 farmers; a Tavern adds 0.6 grain → 6.16 → 5 farmers.
    expect(farmersNeeded(village(10))).toBe(4);
    expect(farmersNeeded(village(10, { tavern: 1 }))).toBe(5);
    expect(farmersNeeded(village(10, { tavern: 2 }))).toBe(5);
  });

  it('count a Tavern whose flour the Mills cover as flour, not grain', () => {
    const r = village(12, { mill: 1, bakery: 2, tavern: 1 });
    // 12 people need 1.2 bread a second and the Tavern 0.2 flour: 1 miller grinds 1.5; their grain is grown too.
    expect(r.jobs.miller).toBe(1);
    expect(r.jobs.baker).toBe(2);
    expect(farmersNeeded(r)).toBe(Math.ceil((1.4 * 1.1) / 1.5));
  });

  it('do not change the sort of a realm with no Tavern', () => {
    const r = village(12, { mill: 1, bakery: 2 });
    expect(r.jobs).toMatchObject({ miller: 1 });
    expect(millersNeeded(r)).toBe(1);
  });
});

describe('the mood term (§7)', () => {
  it('adds +20 × the share of people served by supplied Taverns, up to 30 people each', () => {
    expect(taverned(village(10, { tavern: 1 }, { flour: 50 }))).toBe(20);
    expect(taverned(village(30, { tavern: 1 }, { flour: 50 }))).toBe(20);
    expect(taverned(village(60, { tavern: 1 }, { flour: 500 }))).toBeCloseTo(10, 9);
    expect(taverned(village(60, { tavern: 2 }, { flour: 500 }))).toBe(20);
    expect(taverned(village(60, { tavern: 3 }, { flour: 500 }))).toBe(20);
    expect(tavernShare(village(45, { tavern: 1 }, { flour: 500 }))).toBeCloseTo(30 / 45, 9);
  });

  it('raises the mood target by up to 20, only while supplied', () => {
    const fed = village(10, { tavern: 1 }, { flour: 50, grain: 100 });
    const without = { ...fed, buildings: { ...fed.buildings, tavern: 0 } };
    // Flour is eaten either way, so the food term is the same; the Tavern adds its 20.
    expect(moodTarget(fed) - moodTarget(without)).toBeCloseTo(20, 9);
    const dry = village(10, { tavern: 1, wheatFarm: 0 }, { flour: 0, grain: 0 });
    expect(taverned(dry)).toBe(0);
    const unstaffed = { ...fed, jobs: NOBODY, idle: 10 };
    expect(taverned(unstaffed)).toBe(0);
  });

  it('shows no term with no Taverns, and none for an empty realm', () => {
    expect(taverned(village(10))).toBe(0);
    expect(
      tavernShare({ ...village(10, { tavern: 1 }, { flour: 50 }), jobs: NOBODY, idle: 0 }),
    ).toBe(0);
  });

  it('reads the same however a step is split, so the target is a whole second of supply', () => {
    // 3 people eat 1.5 food, the Tavern wants 0.2 flour: with 0.1 flour in store it is not supplied by flour...
    const r = village(10, { tavern: 1 }, { flour: 0.05, grain: 100 });
    expect(taverned(r)).toBe(20);
  });

  it('shows "Taverns" among the stores bar reasons while it is a big one', () => {
    const r = village(10, { tavern: 1, house: 3 }, { flour: 50 });
    expect(moodLine(r)).toContain('Taverns');
    expect(moodTerms(r).map((t) => t.reason)).toContain('Taverns');
  });

  it('lifts mood toward the target at 0.5 a second', () => {
    const r = village(10, { tavern: 1, house: 3 }, { flour: 500, grain: 100 }, { mood: 50 });
    const at = tick(r, 0.25);
    expect(at.mood).toBeCloseTo(50.125, 9);
    const later = advance(r, 10).realm;
    expect(later.mood).toBeCloseTo(55, 6);
  });
});

describe('the Tavern petition (§8)', () => {
  const low = (r: Realm): Realm => ({ ...r, mood: 40, lowMood: YEAR_SECONDS });
  const opens = (r: Realm) => PETITION_RULES.tavern!.shortage(r);

  it('opens when mood has been under 50 for a whole year and the Taverns serve fewer than everyone', () => {
    expect(opens(low(village(10)))).toBe(true);
    expect(askedFor(petitionsEverySecond(low(village(10))))).toEqual(['tavern']);
  });

  it('needs the whole year: one second short does not open it', () => {
    expect(opens({ ...village(10), lowMood: YEAR_SECONDS - 1 })).toBe(false);
  });

  it('does not open while the Taverns serve everyone', () => {
    const served = village(30, { tavern: 1 }, { flour: 50 });
    expect(tavernShare(served)).toBe(1);
    expect(opens(low(served))).toBe(false);
    // One more person than a Tavern serves, and it does.
    expect(opens(low(village(31, { tavern: 1 }, { flour: 500 })))).toBe(true);
  });

  it('opens when a Tavern stands but is not supplied', () => {
    expect(opens(low(village(10, { tavern: 1, wheatFarm: 0 }, { flour: 0, grain: 0 })))).toBe(true);
  });

  it('waits while a Tavern place is empty: another Tavern would not cure an unkept one (§8)', () => {
    const empty = { ...village(10, { tavern: 1 }, { flour: 50 }), jobs: NOBODY, idle: 10 };
    expect(opens(low(empty))).toBe(false);
    expect(opens(low({ ...empty, jobs: { ...NOBODY, keeper: 1 }, idle: 9 }))).toBe(false);
  });

  it('counts the seconds mood is under 50, up to a year, and starts over at 50', () => {
    let r: Realm = { ...village(10), mood: 49.9 };
    const seen: number[] = [];
    for (let i = 0; i < YEAR_SECONDS + 2; i++) {
      r = petitionsEverySecond({ ...r, time: r.time + 1 });
      seen.push(r.lowMood);
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 8, 8]);
    r = petitionsEverySecond({ ...r, mood: 50 });
    expect(r.lowMood).toBe(0);
  });

  it('opens through tick() once mood has stayed under 50 for a year', () => {
    // Crowded (15 of 15) the target is 40, so mood sinks below 50 and stays there; the realm
    // starts at 49 with the first second already counted.
    let r: Realm = village(15, { house: 3 }, { flour: 0, grain: 500 }, { mood: 49 });
    expect(r.lowMood).toBe(1);
    const tavern = (x: Realm) => x.petitions.some((p) => p.building === 'tavern');
    for (let i = 0; i < 400 && !tavern(r); i++) r = tick(r, 0.25);
    expect(tavern(r)).toBe(true);
    expect(r.time).toBe(YEAR_SECONDS - 1);
  });

  it('says what it gives and asks for a Tavern', () => {
    const r = petitionsEverySecond(low(village(10, {}, { wood: 500 })));
    const view = petitionView(r).find((p) => p.building === 'tavern')!;
    expect(view.label).toBe('Tavern');
    expect(view.cost).toEqual({ wood: 70 });
    expect(view.gives).toBe('Mood for up to 30 people while supplied with food (1 keeper place)');
    expect(view.why).toBe('Mood has sat low for a year and some people have no Tavern.');
    expect(r.chronicle.map((c) => c.text)).toContain(
      'People petition for Tavern: 1 of 10 ask for it.',
    );
  });

  it('waiting lowers the mood target like any petition, with its reason', () => {
    const r = petitionsEverySecond(low(village(10)));
    expect(moodTerms(r).map((t) => t.reason)).toContain('Tavern petition waiting');
  });

  it('is fulfilled by ordering a Tavern, with a Chronicle line', () => {
    const r = petitionsEverySecond(low(village(10, {}, { wood: 500 })));
    const ordered = order(r, 'tavern');
    expect(ordered.queue.map((o) => [o.building, o.by])).toContainEqual(['tavern', 'command']);
    expect(askedFor(ordered)).toEqual([]);
    expect(ordered.chronicle.map((c) => c.text)).toContain(
      'The Tavern petition is fulfilled: it was ordered.',
    );
    // Ordering is not a mood event: only the waiting petition's term goes.
    expect(ordered.mood).toBe(r.mood);
  });

  it('opens no second petition while a Tavern is queued', () => {
    const queued = order(low(village(10, {}, { wood: 500 })), 'tavern');
    expect(askedFor(petitionsEverySecond(queued))).toEqual([]);
  });

  it('is withdrawn once the shortage ends, with no mood change', () => {
    let r = petitionsEverySecond(low(village(10, {}, { wood: 500 })));
    const mood = r.mood;
    r = { ...r, mood: 70, buildings: { ...r.buildings, tavern: 1 } };
    for (let i = 0; i < 8; i++) r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.petitions.map((p) => p.building)).not.toContain('tavern');
    expect(r.lowMood).toBe(0);
    expect(mood).toBe(40);
    expect(r.mood).toBe(70);
  });
});

describe('time away (§11)', () => {
  it('does not count mood under 50 while away: mood is held, the count waits', () => {
    const r: Realm = { ...village(10), mood: 40, lowMood: 3 };
    let away = r;
    for (let i = 0; i < 20; i++)
      away = petitionsEverySecond({ ...away, time: away.time + 1 }, true);
    expect(away.lowMood).toBe(3);
    expect(askedFor(away)).toEqual([]);
  });

  it('opens no Tavern petition while away, even with the count full', () => {
    const r: Realm = { ...village(10), mood: 40, lowMood: YEAR_SECONDS };
    expect(askedFor(tick(r, 5, awayFrom(r)))).toEqual([]);
    expect(askedFor(advance(r, 120, awayFrom(r)).realm)).toEqual([]);
    // Back in play the count is as it was and the petition opens at the next check.
    expect(askedFor(petitionsEverySecond(advance(r, 120, awayFrom(r)).realm))).toEqual(['tavern']);
  });

  it('holds mood while away, so a Tavern changes nothing then', () => {
    const r = village(10, { tavern: 1, house: 3 }, { flour: 500, grain: 100 }, { mood: 50 });
    expect(advance(r, 60, awayFrom(r)).realm.mood).toBe(50);
  });

  it('still runs the Tavern supply while away: the economy is replayed in full', () => {
    const r = village(10, { tavern: 1 }, { flour: 50, grain: 100 });
    const away = advance(r, 20, awayFrom(r)).realm;
    expect(away.stores.flour).toBeCloseTo(50 - 20 * TAVERN.flour, 6);
  });
});
