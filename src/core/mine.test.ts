import { describe, expect, it } from 'vitest';
import {
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  PETITION,
  PETITION_RULES,
  QUEUE_MAX,
  STOREHOUSE,
  TOOLS,
  YEAR_SECONDS,
  awayFrom,
  buildRate,
  canOrder,
  construct,
  createRealm,
  equip,
  everySecond,
  farmersNeeded,
  grant,
  grinding,
  loseOne,
  millerOutput,
  farmerOutput,
  millersNeeded,
  needText,
  order,
  orderBlock,
  orderCost,
  orderWork,
  peopleLine,
  petitionView,
  petitionsEverySecond,
  places,
  population,
  possibleEvents,
  rates,
  refuse,
  smithing,
  sortJobs,
  tick,
  toolsHeld,
  toolsInUse,
  toolsLine,
  unmetNeeds,
  workers,
  crewFor,
  type Realm,
} from './realm.ts';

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
const ALL_REFUSED = Object.fromEntries(
  CONSTRUCTIONS.map((c) => [c, Infinity]),
) as Realm['refusedUntil'];

/** A full queue of sites no store can pay for, so people plan nothing and nothing is spent. */
const stuck = (r: Realm): Realm['queue'] =>
  Array.from({ length: QUEUE_MAX }, () => ({
    ...order({ ...r, stores: { ...r.stores, wood: 100 } }, 'house').queue[0]!,
    cost: { ore: 1e6 },
  }));

/**
 * `people` idle people with the `built` buildings (8 Wheat farms, no House, otherwise nothing), the
 * given stores (300 grain unless set), sorted into places. Nothing is built, no one arrives and no
 * petition opens, so only the jobs, stores and tools move.
 */
function works(
  people: number,
  built: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  fields: Partial<Realm> = {},
): Realm {
  const base = createRealm(1);
  const realm: Realm = {
    ...base,
    idle: people,
    jobs: NOBODY,
    mood: 60,
    stores: {
      grain: 300,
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
      house: 0,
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
    refusedUntil: ALL_REFUSED,
    chronicle: [],
    ...fields,
  };
  return everySecond({ ...realm, queue: stuck(realm) });
}

/** `realm` with its jobs set by hand, the rest idle. */
function staffed(realm: Realm, jobs: Partial<Realm['jobs']>): Realm {
  const all = { ...NOBODY, ...jobs };
  return {
    ...realm,
    idle: population(realm) - Object.values(all).reduce((a, b) => a + b, 0),
    jobs: all,
  };
}

/** `seconds` of play in the loop's 0.25 s steps. */
function run(realm: Realm, seconds: number): Realm {
  for (let t = 0; t < seconds; t += 0.25) realm = tick(realm, 0.25);
  return realm;
}

describe('the Mine and the Blacksmith (§5)', () => {
  it('the Mine costs 80 wood and 60 work, needs nothing and has 3 miner places', () => {
    const r = createRealm(1);
    expect(CONSTRUCTION_INFO.mine.name).toBe('Mine');
    expect(orderCost(r, 'mine')).toEqual({ wood: 80 });
    expect(orderWork(r, 'mine')).toBe(60);
    expect(unmetNeeds(r, 'mine')).toEqual([]);
    expect(places({ ...r, buildings: { ...r.buildings, mine: 2 } }, 'miner')).toBe(6);
    expect(places(r, 'miner')).toBe(0);
  });

  it('the Blacksmith costs 60 wood and 20 ore, 60 work, needs a Mine and has 1 smith place', () => {
    const r = createRealm(1);
    expect(CONSTRUCTION_INFO.blacksmith.name).toBe('Blacksmith');
    expect(orderCost(r, 'blacksmith')).toEqual({ wood: 60, ore: 20 });
    expect(orderWork(r, 'blacksmith')).toBe(60);
    expect(unmetNeeds(r, 'blacksmith').map(needText)).toEqual(['Mine']);
    expect(places({ ...r, buildings: { ...r.buildings, blacksmith: 3 } }, 'smith')).toBe(3);
    expect(places(r, 'smith')).toBe(0);
  });

  it('cannot order the Blacksmith until a Mine stands, not even a queued one', () => {
    const rich = {
      ...createRealm(1),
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
    expect(orderBlock(rich, 'blacksmith')).toBe('Needs: Mine');
    expect(order(rich, 'blacksmith')).toBe(rich);
    const mining = order(rich, 'mine');
    expect(orderBlock(mining, 'blacksmith')).toBe('Needs: Mine');
    const mined = { ...rich, buildings: { ...rich.buildings, mine: 1 } };
    expect(canOrder(mined, 'blacksmith')).toBe(true);
    expect(order(mined, 'blacksmith').queue.map((o) => o.building)).toEqual(['blacksmith']);
  });

  it('a Mine, once built, stays useful and the Blacksmith keeps its places without one (§5)', () => {
    const r = { ...createRealm(1), buildings: { ...createRealm(1).buildings, blacksmith: 1 } };
    expect(places(r, 'smith')).toBe(1);
  });

  it('Storehouse level 1 needs nothing; level 2 and up need a Mine', () => {
    const rich = {
      ...createRealm(1),
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 500,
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
      },
    };
    expect(unmetNeeds(rich, 'storehouse')).toEqual([]);
    const one = order(rich, 'storehouse');
    expect(one.queue).toHaveLength(1);
    // Level 2 counts the level 1 queued ahead of it, and a queued Mine is no Mine.
    expect(orderBlock(one, 'storehouse')).toBe('Needs: Mine');
    expect(orderBlock(order(one, 'mine'), 'storehouse')).toBe('Needs: Mine');
    for (const level of [1, 2, 3]) {
      const stood = { ...rich, storehouse: level, buildings: { ...rich.buildings, mine: 0 } };
      expect(unmetNeeds(stood, 'storehouse').map(needText)).toEqual(['Mine']);
    }
    const mined = { ...rich, storehouse: 1, buildings: { ...rich.buildings, mine: 1 } };
    expect(unmetNeeds(mined, 'storehouse')).toEqual([]);
    expect(canOrder(mined, 'storehouse')).toBe(true);
  });

  it('a Storehouse petition for level 2 does not open without a Mine, and a granted one needs it too', () => {
    const base = createRealm(1);
    const capped: Realm = {
      ...base,
      storehouse: 1,
      stores: { ...base.stores, wood: STOREHOUSE[1]!.caps.wood, ore: 50 },
      atCap: { ...base.atCap, wood: YEAR_SECONDS },
      refusedUntil: { ...ALL_REFUSED, storehouse: 0 },
    };
    expect(petitionsEverySecond(capped).petitions).toEqual([]);
    const mined = { ...capped, buildings: { ...capped.buildings, mine: 1 } };
    expect(petitionsEverySecond(mined).petitions.map((p) => p.building)).toEqual(['storehouse']);
  });
});

describe('the Mine petition (§8)', () => {
  /** `people` idle people, a Mine only if asked, 0 ore and wood well below its cap. */
  const hamlet = (people: number, fields: Partial<Realm> = {}): Realm => ({
    ...works(people),
    refusedUntil: { ...ALL_REFUSED, mine: 0 },
    ...fields,
  });
  const opened = (r: Realm) => petitionsEverySecond(r).petitions.map((p) => p.building);

  it('opens at 30 people, with ore under 20 and no Mine', () => {
    expect(opened(hamlet(29))).toEqual([]);
    expect(opened(hamlet(30))).toEqual(['mine']);
    expect(opened(hamlet(80))).toEqual(['mine']);
  });

  it('opens when wood has sat at its cap for a whole year, at any population', () => {
    const wood = STOREHOUSE[0]!.caps.wood;
    const base = hamlet(10);
    const at = (seconds: number) => ({
      ...base,
      stores: { ...base.stores, wood },
      atCap: { ...base.atCap, wood: seconds },
    });
    // The check counts this second too: 6 s at the cap becomes 7, 7 becomes the whole year.
    expect(opened(at(YEAR_SECONDS - 2))).toEqual([]);
    expect(opened(at(YEAR_SECONDS - 1))).toEqual(['mine']);
  });

  it('opens with ⌈10%⌉ of the people as backers and says what it gives', () => {
    const r = petitionsEverySecond(hamlet(31));
    expect(r.petitions[0]).toMatchObject({ building: 'mine', backers: 4 });
    expect(petitionView(r)[0]).toMatchObject({
      name: 'Mine',
      cost: { wood: 80 },
      gives: 'Miners dig ore (3 miner places)',
    });
    expect(r.chronicle.at(-1)!.text).toBe('People petition for Mine: 4 of 31 ask for it.');
  });

  it('does not open while ore is 20 or more, and opens just below', () => {
    const base = hamlet(30);
    const withOre = (ore: number) => ({ ...base, stores: { ...base.stores, ore } });
    expect(opened(withOre(20))).toEqual([]);
    expect(opened(withOre(19.9))).toEqual(['mine']);
  });

  it('asks for another Mine as the people outgrow the Mines, with ore in store: population − 60 × Mines ≥ 10', () => {
    // One Mine's three miners dig for 60 people (§8); ore is plentiful, so only the growth asks.
    const grown = (people: number, mines: number) => {
      const h = hamlet(people);
      const r = {
        ...h,
        stores: { ...h.stores, ore: 500 },
        buildings: { ...h.buildings, mine: mines },
      };
      return staffed(r, { miner: 3 * mines });
    };
    expect(opened(grown(69, 1))).toEqual([]);
    expect(opened(grown(70, 1))).toEqual(['mine']);
    expect(opened(grown(129, 2))).toEqual([]);
    expect(opened(grown(130, 2))).toEqual(['mine']);
    // Without a Mine standing the growth rule is closed: the first Mine waits for the ore shortage.
    expect(opened(grown(200, 0))).toEqual([]);
    // Each place of the Mines must be filled, as for the ore shortage.
    expect(opened(staffed(grown(130, 2), { miner: 5 }))).toEqual([]);
  });

  it('asks sooner the more the Craftsmen have been granted: 10 fewer people per Mine for each level of demand', () => {
    const grownAt = (people: number, demand: number) => {
      const h = hamlet(people);
      const r = {
        ...h,
        stores: { ...h.stores, ore: 500 },
        buildings: { ...h.buildings, mine: 1 },
        factions: { ...h.factions, craftsmen: { demand, calm: 0, strike: 0 } },
      };
      return staffed(r, { miner: 3 });
    };
    expect(opened(grownAt(69, 0))).toEqual([]);
    expect(opened(grownAt(59, 1))).toEqual([]);
    expect(opened(grownAt(60, 1))).toEqual(['mine']);
    expect(opened(grownAt(40, 3))).toEqual(['mine']);
    expect(opened(grownAt(39, 3))).toEqual([]);
  });

  it('needs every mine place filled: a Mine with an empty place asks for no second one', () => {
    const mined = { ...hamlet(40), buildings: { ...hamlet(40).buildings, mine: 1 } };
    expect(opened(staffed(mined, { miner: 2 }))).toEqual([]);
    expect(opened(staffed(mined, { miner: 3 }))).toEqual(['mine']);
    // No Mine at all: every place (none) is filled.
    expect(opened(staffed(hamlet(40), { farmer: 3 }))).toEqual(['mine']);
  });

  it('does not open during the 5-year cool-off after a refusal, then may open again', () => {
    const r = petitionsEverySecond(hamlet(30));
    const refused = refuse(r, 'mine');
    expect(refused.refusedUntil.mine).toBe(refused.time + PETITION.coolOff);
    expect(opened({ ...refused, time: refused.time + PETITION.coolOff - 1 })).toEqual([]);
    expect(opened({ ...refused, time: refused.time + PETITION.coolOff })).toEqual(['mine']);
  });

  it('does not open while a Mine is queued, and grants into a Mine site', () => {
    const r = petitionsEverySecond({ ...hamlet(30), stores: { ...hamlet(30).stores, wood: 100 } });
    const granted = grant({ ...r, queue: [] }, 'mine');
    expect(granted.queue.map((o) => [o.building, o.by])).toEqual([['mine', 'petition']]);
    expect(granted.petitions).toEqual([]);
    expect(opened(granted)).toEqual([]);
  });

  it('withdraws once the shortage ends (ore reaches 20)', () => {
    let r = petitionsEverySecond(hamlet(30));
    expect(r.petitions).toHaveLength(1);
    r = { ...r, stores: { ...r.stores, ore: 25 } };
    for (let i = 0; i < PETITION.backerEvery * 4; i++)
      r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.petitions).toEqual([]);
    expect(r.chronicle.at(-1)!.text).toBe('The Mine petition is withdrawn: no one backs it now.');
  });
});

describe('the Blacksmith petition (§8)', () => {
  /** 12 workers, none with a tool, a Mine and 3 miners on it, no Blacksmith: the shortage holds. */
  const lacking = (fields: Partial<Realm> = {}, built: Partial<Realm['buildings']> = {}): Realm =>
    staffed(
      {
        ...works(14, { mine: 1, ...built }, { ore: 30 }),
        refusedUntil: { ...ALL_REFUSED, blacksmith: 0 },
        ...fields,
      },
      { farmer: 4, woodcutter: 2, miner: 3, builder: 3 },
    );
  const opened = (r: Realm) => petitionsEverySecond(r).petitions.map((p) => p.building);

  it('opens once a Mine stands, 10 workers have no tool, tools are under 5 and every smith place is filled', () => {
    expect(workers(lacking())).toBe(12);
    expect(opened(lacking())).toEqual(['blacksmith']);
  });

  it('never opens without a Mine, however bad the shortage', () => {
    const none = lacking({}, { mine: 0 });
    expect(unmetNeeds(none, 'blacksmith').map(needText)).toEqual(['Mine']);
    expect(opened(none)).toEqual([]);
    // A queued Mine is no Mine.
    expect(
      opened({
        ...none,
        queue: [order({ ...none, stores: { ...none.stores, wood: 100 } }, 'mine').queue[0]!],
      }),
    ).toEqual([]);
  });

  it('needs at least 10 workers without a tool', () => {
    const base = lacking();
    expect(opened(staffed(base, { farmer: 4, woodcutter: 2, miner: 3, builder: 0 }))).toEqual([]);
    // 12 workers, 3 tools: 9 have none.
    expect(opened({ ...base, stores: { ...base.stores, tools: 3 } })).toEqual([]);
    // 12 workers, 2 tools: 10 have none.
    expect(opened({ ...base, stores: { ...base.stores, tools: 2 } })).toEqual(['blacksmith']);
    // Idle people are no workers.
    expect(opened(staffed(base, { farmer: 4, woodcutter: 2, miner: 3 }))).toEqual([]);
  });

  it('needs the tools store under 5', () => {
    // 16 workers: 4.9 tools equip 4, so 12 have none; 5 tools are not under 5.
    const base = staffed(lacking(), { farmer: 6, woodcutter: 2, miner: 3, builder: 5 });
    expect(opened({ ...base, stores: { ...base.stores, tools: 4.9 } })).toEqual(['blacksmith']);
    expect(opened({ ...base, stores: { ...base.stores, tools: 5 } })).toEqual([]);
  });

  it('needs every smith place filled', () => {
    const base = lacking({}, { blacksmith: 1 });
    // One Blacksmith with no smith in it: its place is empty, so no second one is asked for.
    expect(opened(base)).toEqual([]);
    expect(opened(staffed(base, { ...base.jobs, smith: 1 }))).toEqual(['blacksmith']);
  });

  it('is granted into a Blacksmith site that costs 60 wood and 20 ore', () => {
    const r = {
      ...petitionsEverySecond(lacking({ stores: { ...works(1).stores, ore: 30, wood: 100 } })),
      queue: [],
    };
    const view = petitionView(r)[0]!;
    expect(view).toMatchObject({
      name: 'Blacksmith',
      cost: { wood: 60, ore: 20 },
      gives: 'Smiths make tools from ore and wood (1 smith place)',
      blocked: null,
    });
    const granted = grant(r, 'blacksmith');
    expect(granted.queue.map((o) => o.building)).toEqual(['blacksmith']);
    expect(PETITION_RULES.blacksmith).toBeDefined();
  });
});

describe('smiths (§3, §4, §5)', () => {
  it('are sorted before miners, after woodcutters and builders', () => {
    const r = works(4, { mine: 1, blacksmith: 1, wheatFarm: 2 });
    expect(r.jobs).toMatchObject({ farmer: 2, smith: 1, miner: 1 });
    const crowd = works(30, { mine: 2, blacksmith: 1, camp: 1, wheatFarm: 2 });
    expect(crowd.jobs).toMatchObject({ woodcutter: 2, smith: 1, miner: 6 });
    expect(places(crowd, 'smith')).toBe(1);
  });

  it('make one tool every 5 s from 1 ore and 1 wood', () => {
    const r = staffed(works(5, { blacksmith: 1 }, { ore: 10, wood: 10 }), { smith: 1 });
    const per = rates(r);
    expect(per.tools).toBeCloseTo(1 / TOOLS.smithSeconds, 12);
    expect(per.ore).toBeCloseTo(-0.2, 12);
    expect(per.wood).toBeCloseTo(-0.2, 12);
    const after = run(r, 10);
    // 2 tools in 10 s; the smith holds the first from 5 s on: it works faster and it wears.
    expect(after.stores.tools).toBeGreaterThan(1.9);
    expect(after.stores.ore).toBeCloseTo(10 - 2.2, 0);
  });

  it('stop when the ore runs out, with no store below 0 at any step', () => {
    let r = staffed(works(5, { blacksmith: 1 }, { ore: 0.5, wood: 40 }), { smith: 1 });
    for (let i = 0; i < 80; i++) {
      r = tick(r, 0.25);
      expect(r.stores.ore).toBeGreaterThanOrEqual(0);
      expect(r.stores.wood).toBeGreaterThanOrEqual(0);
    }
    // 0.5 ore made 0.5 tool (less a little wear once a whole one stood) and 0.5 wood was used.
    expect(r.stores.ore).toBe(0);
    expect(r.stores.wood).toBeCloseTo(39.5, 6);
    expect(r.stores.tools).toBeCloseTo(0.5, 6);
    expect(smithing(r, 1)).toBe(0);
  });

  it('stop when the wood runs out', () => {
    let r = staffed(works(5, { blacksmith: 1 }, { ore: 40, wood: 0.75 }), { smith: 1 });
    r = { ...r, buildings: { ...r.buildings, camp: 0 } };
    for (let i = 0; i < 80; i++) {
      r = tick(r, 0.25);
      expect(r.stores.wood).toBeGreaterThanOrEqual(0);
    }
    expect(r.stores.wood).toBe(0);
    expect(r.stores.ore).toBeCloseTo(40 - 0.75, 6);
    expect(r.stores.tools).toBeCloseTo(0.75, 6);
  });

  it('keep going at the pace of the miners and woodcutters while the stores are empty', () => {
    const r = staffed(works(8, { blacksmith: 1, mine: 1, camp: 1 }), {
      smith: 1,
      miner: 3,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      woodcutter: 2,
    });
    expect(r.stores.ore).toBe(0);
    expect(smithing(r, 0.25)).toBeCloseTo(0.2, 12);
    expect(rates(r, 0.25).ore).toBeCloseTo(3 * 0.4 - 0.2, 12);
  });

  it('make only what wears out once the tools store is full', () => {
    const cap = STOREHOUSE[0]!.caps.tools;
    // Sorted into places: 7 farmers and the smith, all with a tool.
    const r = works(8, { blacksmith: 1 }, { ore: 50, wood: 50, tools: cap });
    expect(r.jobs).toMatchObject({ farmer: 7, smith: 1 });
    const wear = toolsInUse(r) / TOOLS.wearSeconds;
    expect(toolsInUse(r)).toBe(8);
    expect(smithing(r, 1)).toBeCloseTo(wear, 12);
    expect(rates(r).tools).toBeCloseTo(0, 12);
    const later = run(r, 20);
    expect(later.stores.tools).toBeLessThanOrEqual(cap);
    expect(later.stores.tools).toBeGreaterThan(cap - 0.5);
    // The ore and wood it used are the wear, not a tool a second (that would be 6 of each).
    expect(50 - later.stores.ore).toBeGreaterThan(20 * wear * 0.9);
    expect(50 - later.stores.ore).toBeLessThan(20 * wear * 1.1);
    expect(50 - later.stores.wood).toBeCloseTo(50 - later.stores.ore, 6);
  });

  it('only fill the room left under the cap in one step', () => {
    const cap = STOREHOUSE[0]!.caps.tools;
    const r = staffed(works(8, { blacksmith: 1 }, { ore: 50, wood: 50, tools: cap - 0.05 }), {
      smith: 1,
    });
    const made = smithing(r, 1) * 1;
    expect(made).toBeLessThan(0.2);
    expect(run(r, 1).stores.tools).toBeLessThanOrEqual(cap);
  });

  it('use the same ore and wood however the time is split', () => {
    const start = staffed(works(8, { blacksmith: 1, mine: 1 }, { ore: 1.5, wood: 40 }), {
      smith: 1,
      miner: 1,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
    });
    // Drain the ore: 1.5 stored, +0.4/s dug, 0.2/s used; the smith is never ore-limited.
    const a = tick(start, 10);
    let b = start;
    for (let i = 0; i < 40; i++) b = tick(b, 0.25);
    expect(a.stores.tools).toBeCloseTo(b.stores.tools, 1);
    expect(a.stores.ore).toBeCloseTo(b.stores.ore, 1);
    expect(a.stores.wood).toBeCloseTo(b.stores.wood, 1);
    // An ore-starved smith with no miners: the same total ore is used, at any step size.
    const dry = staffed(works(8, { blacksmith: 1 }, { ore: 1.5, wood: 40 }), { smith: 1 });
    const whole = tick(dry, 30);
    let pieces = dry;
    for (let i = 0; i < 120; i++) pieces = tick(pieces, 0.25);
    expect(whole.stores.ore).toBe(0);
    expect(pieces.stores.ore).toBe(0);
    expect(whole.stores.wood).toBeCloseTo(pieces.stores.wood, 6);
  });

  it('work slower while starving or in a bad mood', () => {
    const r = staffed(works(8, { blacksmith: 1 }, { ore: 50, wood: 50 }), { smith: 1 });
    expect(smithing({ ...r, mood: 40 }, 1)).toBeCloseTo(0.2 * 0.85, 12);
    expect(smithing({ ...r, mood: 85 }, 1)).toBeCloseTo(0.2 * 1.1, 12);
  });

  it('count in the People line, and leave before woodcutters but after miners', () => {
    const r = staffed(works(9, { blacksmith: 1, mine: 1, camp: 1 }), {
      smith: 1,
      miner: 1,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      woodcutter: 2,
      farmer: 2,
    });
    expect(peopleLine(r)).toBe('2 farmers, 2 woodcutters, 1 miner, 1 smith, 3 idle');
    let left = { ...r, idle: 0 };
    const out: string[] = [];
    while (population(left) > 0) {
      const before = left;
      left = loseOne(left);
      for (const j of ['miner', 'smith', 'woodcutter', 'farmer'] as const)
        if (left.jobs[j] < before.jobs[j]) out.push(j);
    }
    expect(out).toEqual(['miner', 'smith', 'woodcutter', 'woodcutter', 'farmer', 'farmer']);
  });
});

describe('tools (§5)', () => {
  it('equip one worker per whole tool, millers and farmers first, builders, woodcutters, smiths, then miners', () => {
    const jobs = {
      farmer: 4,
      miller: 2,
      baker: 0,
      woodcutter: 2,
      miner: 3,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      smith: 1,
      keeper: 0,
      builder: 3,
      fletcher: 0,
      armourer: 0,
    };
    const at = (tools: number) => equip(tools, jobs);
    expect(at(0)).toEqual(NOBODY);
    expect(at(1)).toEqual({ ...NOBODY, miller: 1 });
    expect(at(2)).toEqual({ ...NOBODY, miller: 2 });
    expect(at(5)).toEqual({ ...NOBODY, miller: 2, farmer: 3 });
    expect(at(6)).toEqual({ ...NOBODY, miller: 2, farmer: 4 });
    expect(at(9)).toEqual({ ...NOBODY, miller: 2, farmer: 4, builder: 3 });
    expect(at(11)).toEqual({ ...NOBODY, miller: 2, farmer: 4, builder: 3, woodcutter: 2 });
    expect(at(12)).toEqual({
      ...NOBODY,
      miller: 2,
      farmer: 4,
      builder: 3,
      woodcutter: 2,
      smith: 1,
    });
    expect(at(100)).toEqual(jobs);
  });

  it('count only whole tools, and idle people get none', () => {
    const r = staffed(works(10, {}, { tools: 7.9 }), { farmer: 3 });
    expect(toolsHeld(r).farmer).toBe(3);
    expect(toolsInUse(r)).toBe(3);
    expect(toolsInUse(staffed(works(10, {}, { tools: 0.99 }), { farmer: 3 }))).toBe(0);
    expect(toolsInUse(staffed(works(10, {}, { tools: 50 }), {}))).toBe(0);
  });

  it('shows how many workers have tools', () => {
    const r = staffed(works(40, { mine: 2 }, { tools: 12.4 }), {
      farmer: 10,
      woodcutter: 5,
      miner: 6,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      builder: 9,
      fletcher: 0,
      armourer: 0,
    });
    expect(workers(r)).toBe(30);
    expect(toolsLine(r)).toBe('12 of 30 workers have tools');
    expect(toolsLine(staffed(works(5), {}))).toBe('0 of 0 workers have tools');
    expect(toolsLine(staffed(works(3, {}, { tools: 9 }), { farmer: 2 }))).toBe(
      '2 of 2 workers have tools',
    );
  });

  it('make a farmer grow 50% more grain', () => {
    const none = staffed(works(10, {}, { tools: 0 }), { farmer: 4 });
    const some = { ...none, stores: { ...none.stores, tools: 4 } };
    expect(rates(some).grain - rates(none).grain).toBeCloseTo(4 * 1.5 * 0.5, 12);
    const half = { ...none, stores: { ...none.stores, tools: 2 } };
    expect(rates(half).grain - rates(none).grain).toBeCloseTo(2 * 1.5 * 0.5, 12);
  });

  it('make woodcutters and miners work 50% faster', () => {
    const base = staffed(works(10, { camp: 2, mine: 1 }), { woodcutter: 4, miner: 3 });
    // Tools go to woodcutters first, then miners (smiths between them).
    expect(rates(base).wood).toBeCloseTo(4 * 0.8, 12);
    expect(rates(base).ore).toBeCloseTo(3 * 0.4, 12);
    const four = { ...base, stores: { ...base.stores, tools: 4 } };
    expect(rates(four).wood).toBeCloseTo(4 * 0.8 * 1.5, 12);
    expect(rates(four).ore).toBeCloseTo(3 * 0.4, 12);
    const seven = { ...base, stores: { ...base.stores, tools: 7 } };
    expect(rates(seven).ore).toBeCloseTo(3 * 0.4 * 1.5, 12);
    const one = { ...base, stores: { ...base.stores, tools: 1 } };
    expect(rates(one).wood).toBeCloseTo(0.8 * 4.5, 12);
  });

  it('make builders work 50% faster', () => {
    const none = staffed(works(10), { builder: 2 });
    expect(buildRate(none)).toBe(2);
    expect(buildRate({ ...none, stores: { ...none.stores, tools: 1 } })).toBe(2.5);
    expect(buildRate({ ...none, stores: { ...none.stores, tools: 2 } })).toBe(3);
    // Mood still multiplies the lot.
    expect(buildRate({ ...none, mood: 40, stores: { ...none.stores, tools: 2 } })).toBeCloseTo(
      3 * 0.85,
      12,
    );
  });

  it('make a miller grind 50% more grain', () => {
    const none = staffed(works(10, { mill: 1, bakery: 1 }, { grain: 100 }), { miller: 2 });
    expect(grinding(none)).toBeCloseTo(3, 12);
    expect(grinding({ ...none, stores: { ...none.stores, tools: 2 } })).toBeCloseTo(4.5, 12);
    expect(grinding({ ...none, stores: { ...none.stores, tools: 1 } })).toBeCloseTo(3.75, 12);
  });

  it('make a smith work 50% faster', () => {
    const r = staffed(works(5, { blacksmith: 1 }, { ore: 10, wood: 10 }), { smith: 1 });
    expect(smithing(r, 1)).toBeCloseTo(0.2, 12);
    expect(smithing({ ...r, stores: { ...r.stores, tools: 1 } }, 1)).toBeCloseTo(0.3, 12);
  });

  it('multiply with the mood work speed', () => {
    const r = staffed(works(10, { camp: 1 }, { tools: 2 }), { woodcutter: 2 });
    expect(rates({ ...r, mood: 40 }).wood).toBeCloseTo(2 * 0.8 * 1.5 * 0.85, 12);
    expect(rates({ ...r, mood: 90 }).wood).toBeCloseTo(2 * 0.8 * 1.5 * 1.1, 12);
  });

  it('wear: the store loses tools in use ÷ 80 per second, workers only', () => {
    expect(TOOLS.wearSeconds).toBe(80);
    const r = staffed(works(10, {}, { tools: 20 }), { farmer: 8 });
    expect(rates(r).tools).toBeCloseTo(-8 / 80, 12);
    // 12 idle tools wear nothing: only the 8 in use.
    const fewer = staffed(works(10, {}, { tools: 20 }), { farmer: 3 });
    expect(rates(fewer).tools).toBeCloseTo(-3 / 80, 12);
    // Half a second, inside one second so no re-sort moves anyone.
    expect(tick(r, 0.5).stores.tools).toBeCloseTo(20 - 0.5 * (8 / 80), 12);
  });

  it('wear down to the whole tools left: a tool below 1 equips no one and stops wearing', () => {
    let r = staffed(works(10, {}, { tools: 1.5 }), { farmer: 4 });
    r = run(r, 200);
    expect(r.stores.tools).toBeGreaterThan(0.9);
    expect(r.stores.tools).toBeLessThan(1);
    expect(toolsInUse(r)).toBe(0);
  });

  it('never wear the store below 0', () => {
    let r = staffed(works(10, {}, { tools: 1 }), { farmer: 4 });
    for (let i = 0; i < 400; i++) {
      r = tick(r, 0.25);
      expect(r.stores.tools).toBeGreaterThanOrEqual(0);
    }
  });

  it('lose no more than the cap holds', () => {
    const cap = STOREHOUSE[0]!.caps.tools;
    const r = staffed(works(10, { blacksmith: 1 }, { tools: cap, ore: 100, wood: 100 }), {
      smith: 1,
    });
    expect(run(r, 40).stores.tools).toBeLessThanOrEqual(cap);
  });
});

describe('the job sort with tools (§4, §5)', () => {
  const town = (tools: number, fields: Partial<Realm> = {}): Realm =>
    works(36, { mill: 2, bakery: 4, wheatFarm: 8 }, { grain: 100, tools }, fields);

  it('needs fewer millers and farmers when tools make them faster', () => {
    const bare = staffed(town(0), { miller: 2, baker: 4 });
    // 36 people need 3.6 bread a second, so 3.6 flour: 3 millers.
    expect(millersNeeded(bare)).toBe(3);
    // 2 millers grind 3 flour: 3 bread (15 food), the other 3 food is grain; (3 + 3) × 1.1 ÷ 1.5.
    expect(farmersNeeded(bare)).toBe(5);
    // 2 tools go to the millers: 4.5 flour ground, all the 3.6 bread baked.
    expect(farmersNeeded({ ...bare, stores: { ...bare.stores, tools: 2 } })).toBe(3);
    expect(farmersNeeded({ ...bare, stores: { ...bare.stores, tools: 100 } })).toBe(2);
    expect(millersNeeded({ ...bare, stores: { ...bare.stores, tools: 100 } })).toBe(2);
  });

  it('crewFor: the fewest workers when the first ones hold tools', () => {
    expect(crewFor(0, 1.5, 3)).toBe(0);
    expect(crewFor(4.5, 1.5, 2)).toBe(2);
    expect(crewFor(4.5, 1.5, 0)).toBe(3);
    // 2 tooled workers do 4.5; 3 do 5.5 when the third has none.
    expect(crewFor(4.6, 1.5, 2)).toBe(3);
    expect(crewFor(6, 1.5, 100)).toBe(3);
    // Float noise doesn't ask for one more.
    expect(crewFor(0.1 * 3 * 1.5, 0.1 * 1.5, 0)).toBe(3);
  });

  it('keeps what millers grind within what the farmers grow, tools on both sides', () => {
    for (const people of [10, 18, 30, 36, 60, 100]) {
      for (const tools of [0, 1, 3, 8, 20, 50, 200]) {
        const r = sortJobs(works(people, { mill: 3, wheatFarm: 12 }, { grain: 100, tools }), false);
        const held = toolsHeld(r);
        const grind = millerOutput(r) * (r.jobs.miller + 0.5 * held.miller);
        const grow = farmerOutput(r) * (r.jobs.farmer + 0.5 * held.farmer);
        expect(grind, `${people} people, ${tools} tools`).toBeLessThanOrEqual(grow + 1e-9);
        expect(population(r)).toBe(people);
      }
    }
  });

  it('sorts the same realm the same way, and reads no food store', () => {
    const r = town(10);
    expect(sortJobs(r, false)).toEqual(sortJobs(r, false));
    const rich = { ...r, stores: { ...r.stores, grain: 5, flour: 0 } };
    expect(sortJobs(rich, false).jobs).toEqual(sortJobs(r, false).jobs);
  });

  it('starts with no tools and the same jobs as before', () => {
    expect(createRealm(1).stores.tools).toBe(0);
    expect(createRealm(1).jobs).toEqual({ ...NOBODY, farmer: 6, woodcutter: 2 });
  });
});

describe('Rich vein needs a Mine (§12)', () => {
  it('cannot happen without a Mine', () => {
    const r = createRealm(1);
    expect(possibleEvents(r)).not.toContain('vein');
    const mined = { ...r, buildings: { ...r.buildings, mine: 1 } };
    expect(possibleEvents(mined)).toContain('vein');
  });

  it('is not one of the good events of time away without a Mine', () => {
    // One event lands in the first hour away. Find the first seed whose roll is a vein when a Mine
    // stands; without one the same roll must pick another event, never a vein. (One seed, not a
    // sweep of both: each run replays an hour, and CI runners are slow, #199.)
    const events = (seed: number, mine: number) => {
      const r: Realm = { ...createRealm(seed), refusedUntil: ALL_REFUSED };
      const next = tick({ ...r, buildings: { ...r.buildings, mine } }, 3700, awayFrom(r));
      return next.chronicle.filter((c) => c.kind === 'events').map((c) => c.text);
    };
    const vein = (texts: string[]) => texts.some((t) => t.startsWith('Rich vein'));
    let seed = 1;
    while (seed <= 48 && !vein(events(seed, 1))) seed++;
    expect(seed).toBeLessThanOrEqual(48);
    const without = events(seed, 0);
    expect(without).not.toHaveLength(0);
    expect(vein(without)).toBe(false);
  });
});

describe('construct with a tool', () => {
  it('finishes a House 50% faster when its builder holds a tool', () => {
    const base = staffed(works(4, { house: 0 }, { wood: 100 }), { builder: 1 });
    const house = order({ ...base, queue: [] }, 'house');
    const tooled = { ...house, stores: { ...house.stores, tools: 1 } };
    // A House is 20 work: 14 s with one builder falls short, with a tool it is done.
    const slow = construct(house, buildRate(house) * 14);
    const fast = construct(tooled, buildRate(tooled) * 14);
    expect(buildRate(tooled)).toBe(1.5);
    expect(slow.buildings.house).toBe(0);
    expect(fast.buildings.house).toBe(1);
  });
});
