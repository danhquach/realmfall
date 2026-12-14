import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  CONSTRUCTIONS,
  PETITION_RULES,
  PETITIONABLE,
  QUEUE_MAX,
  STOREHOUSE,
  YEAR_SECONDS,
  awayFrom,
  cancelOrder,
  chronicleView,
  createRealm,
  moodLine,
  moodTarget,
  moodTerms,
  order,
  petitionsEverySecond,
  petitionView,
  population,
  tick,
  type Petition,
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
const WOOD_CAP = STOREHOUSE[0]!.caps.wood;
const storeCapsOf = (r: Realm) => STOREHOUSE[r.storehouse]!.caps;

/** A full queue of sites no store can pay for, so no wood is spent. */
const stuck = (r: Realm): Realm['queue'] =>
  Array.from({ length: QUEUE_MAX }, () => ({
    ...order(r, 'house').queue[0]!,
    cost: { ore: 1e6 },
  }));

/**
 * 24 people, so ⌈10%⌉ is 3 backers; mood 50 leaves room to move either way. Six Houses
 * hold them all, with a crowd left over. A Mill stands, so the 6 people it leaves uncovered (24 − 18) don't open a Mill petition.
 */
const town = (fields: Partial<Realm> = {}): Realm => ({
  ...createRealm(1),
  // Room for everyone, so the House petition stays shut (§8).
  buildings: { ...createRealm(1).buildings, mill: 1, house: 6 },
  // Ore in store, so a full wood store opens no Mine petition (§8).
  stores: { ...createRealm(1).stores, ore: 50 },
  idle: 24,
  jobs: NOBODY,
  mood: 50,
  ...fields,
});

/** `town()` with wood at its cap for a whole year: the Storehouse shortage (§8). */
const capped = (fields: Partial<Realm> = {}): Realm => {
  const t = town(fields);
  return {
    ...t,
    stores: { ...t.stores, wood: WOOD_CAP },
    atCap: { ...t.atCap, wood: YEAR_SECONDS },
  };
};

const asked = (backers: number, timer = 0): Petition => ({
  building: 'storehouse',
  backers,
  timer,
  waited: 0,
});

/** The Chronicle's lines of one kind, oldest first. */
const lines = (r: Realm, kind: 'petitions' | 'commands' | 'buildings' | 'realm' = 'petitions') =>
  r.chronicle.filter((c) => c.kind === kind).map((c) => c.text);

/** `seconds` once-a-second petition checks, with the clock moved on a second each. */
const seconds = (realm: Realm, n: number, away = false): Realm => {
  for (let i = 0; i < n; i++)
    realm = petitionsEverySecond({ ...realm, time: realm.time + 1 }, away);
  return realm;
};

describe('when a petition opens (§8)', () => {
  it('opens for the Storehouse while wood has sat at its cap for a whole year', () => {
    const next = petitionsEverySecond(capped());
    expect(next.petitions).toEqual([asked(3)]);
    expect(lines(next)).toEqual(['People petition for Storehouse level 1: 3 of 24 ask for it.']);
  });

  it('opens for ore at its cap too, with at least 1 backer', () => {
    const t = town({ idle: 4 });
    const ore = storeCapsOf(t).ore;
    const next = petitionsEverySecond({
      ...t,
      stores: { ...t.stores, ore },
      atCap: { ...t.atCap, ore: YEAR_SECONDS },
    });
    expect(next.petitions).toEqual([asked(1)]);
  });

  it('opens with ⌈10%⌉ of the people', () => {
    const open = (idle: number) => petitionsEverySecond(capped({ idle })).petitions[0]!.backers;
    expect([open(1), open(10), open(11), open(30), open(31)]).toEqual([1, 1, 2, 3, 4]);
  });

  it('does not open while no store has sat at its cap for a year', () => {
    expect(petitionsEverySecond(town()).petitions).toEqual([]);
    const short = town({
      atCap: { ...town().atCap, wood: YEAR_SECONDS - 1, ore: YEAR_SECONDS - 1 },
    });
    expect(petitionsEverySecond(short).petitions).toEqual([]);
  });

  it('does not count grain, flour or tools at their cap (spare farmers fill them anyway)', () => {
    const t = town();
    const full = { ...t.atCap, grain: YEAR_SECONDS, flour: YEAR_SECONDS, tools: YEAR_SECONDS };
    expect(petitionsEverySecond({ ...t, atCap: full }).petitions).toEqual([]);
  });

  it('counts the seconds a store sits at its cap, up to a year, and starts over below it', () => {
    let r = town({ stores: { ...town().stores, wood: WOOD_CAP } });
    const count = () => r.atCap.wood;
    const seen: number[] = [];
    for (let i = 0; i < YEAR_SECONDS + 3; i++) {
      r = petitionsEverySecond(r);
      seen.push(count());
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 8]);
    expect(r.petitions).toHaveLength(1);
    r = petitionsEverySecond({ ...r, stores: { ...r.stores, wood: WOOD_CAP - 1 } });
    expect(count()).toBe(0);
  });

  it('opens through tick() once wood has sat at its cap for a year', () => {
    // A full queue of unaffordable sites keeps wood from being spent. Other suggestions may open meanwhile: only the Storehouse's is checked.
    const steady = town({
      buildings: {
        house: 10,
        wheatFarm: 2,
        camp: 1,
        mill: 1,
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
    let r = { ...steady, stores: { ...steady.stores, wood: WOOD_CAP }, queue: stuck(steady) };
    r = { ...r, time: 100, year: 13 };
    const storehouse = (x: Realm) => x.petitions.filter((p) => p.building === 'storehouse');
    r = tick(r, YEAR_SECONDS - 1);
    expect(storehouse(r)).toEqual([]);
    r = tick(r, 2);
    expect(storehouse(r)).toHaveLength(1);
  });

  it('has a rule for every building that can be petitioned for: the House, Wheat farm, camp, Mill, Bakery, Mine, Blacksmith, Brewery, Tavern, Chapel and Storehouse today', () => {
    expect(PETITIONABLE).toEqual([
      'house',
      'wheatFarm',
      'camp',
      'mill',
      'bakery',
      'mine',
      'blacksmith',
      'brewery',
      'tavern',
      'chapel',
      'storehouse',
    ]);
    expect(Object.keys(PETITION_RULES)).toEqual([
      'house',
      'wheatFarm',
      'camp',
      'mill',
      'bakery',
      'mine',
      'blacksmith',
      'brewery',
      'tavern',
      'chapel',
      'storehouse',
    ]);
    expect(CONSTRUCTIONS).toContain('storehouse');
  });
});

describe('backers (§8)', () => {
  it('grows by 1 every 4 s while the shortage lasts, up to the population', () => {
    let r = { ...capped(), idle: 6, petitions: [asked(4)] };
    r = seconds(r, 3);
    expect(r.petitions).toEqual([{ ...asked(4, 3), waited: 3 }]);
    r = seconds(r, 1);
    expect(r.petitions).toEqual([{ ...asked(5, 0), waited: 4 }]);
    r = seconds(r, 4);
    expect(r.petitions[0]!.backers).toBe(6);
    r = seconds(r, 40);
    expect(r.petitions[0]!.backers).toBe(6);
  });

  it('falls away by 1 every 4 s once the shortage has ended', () => {
    let r = town({ petitions: [asked(3)] });
    r = seconds(r, 4);
    expect(r.petitions).toEqual([{ ...asked(2), waited: 4 }]);
    r = seconds(r, 4);
    expect(r.petitions).toEqual([{ ...asked(1), waited: 8 }]);
  });

  it('is withdrawn at 0 backers, with no mood change, and written to the Chronicle', () => {
    const before = town({ petitions: [asked(1)], mood: 41.5 });
    const next = seconds(before, 4);
    expect(next.petitions).toEqual([]);
    expect(next.mood).toBe(41.5);
    expect(lines(next)).toEqual(['The Storehouse petition is withdrawn: no one backs it now.']);
    expect(lines(next, 'realm')).toEqual([]);
  });

  it('never holds more backers than there are people', () => {
    const r = seconds(capped({ idle: 3, petitions: [asked(9)] }), 1);
    expect(r.petitions[0]!.backers).toBe(3);
  });

  it('can come back when the shortage returns', () => {
    let r = seconds(town({ petitions: [asked(1)] }), 4);
    expect(r.petitions).toEqual([]);
    r = petitionsEverySecond({
      ...r,
      stores: { ...r.stores, wood: WOOD_CAP },
      atCap: { ...r.atCap, wood: YEAR_SECONDS - 1 },
    });
    expect(r.petitions).toHaveLength(1);
  });
});

describe('no duplicates (§8)', () => {
  it('keeps one open petition per building', () => {
    let r = petitionsEverySecond(capped());
    r = seconds(r, 10);
    expect(r.petitions).toHaveLength(1);
    expect(lines(r).filter((l) => l.startsWith('People petition'))).toHaveLength(1);
  });

  it('does not open while the building is queued or being built', () => {
    const queued = order(
      { ...capped(), stores: { ...capped().stores, wood: WOOD_CAP } },
      'storehouse',
    );
    expect(petitionsEverySecond(queued).petitions).toEqual([]);
    const started = { ...queued, queue: queued.queue.map((o) => ({ ...o, started: true })) };
    expect(petitionsEverySecond(started).petitions).toEqual([]);
  });

  it('opens again at once when the order is cancelled and the shortage still holds: no cool-off', () => {
    const base = { ...capped(), petitions: [asked(3)] };
    const ordered = order(base, 'storehouse');
    expect(ordered.petitions).toEqual([]);
    const cancelled = cancelOrder(ordered, 0);
    expect(petitionsEverySecond(cancelled).petitions).toHaveLength(1);
  });

  it('gives the wait back when the order is cancelled, so ordering and cancelling does not dodge a strike', () => {
    const base = { ...capped(), petitions: [{ ...asked(3), waited: 100 }] };
    const ordered = order(base, 'storehouse');
    expect(ordered.petitions).toEqual([]);
    expect(ordered.queue[0]!.waited).toBe(100);
    const cancelled = cancelOrder(ordered, 0);
    expect(cancelled.petitions).toMatchObject([{ building: 'storehouse', waited: 100 }]);
    expect(cancelled.chronicle.at(-1)!.text).toContain('open again');
    // An order that was not waited on carries no wait, and cancelling it opens nothing.
    const fresh = cancelOrder(order({ ...capped(), petitions: [asked(3)] }, 'storehouse'), 0);
    expect(fresh.petitions).toEqual([]);
  });

  it('does not open once the Storehouse is at its top level', () => {
    expect(petitionsEverySecond({ ...capped(), storehouse: 500 }).petitions).toEqual([]);
  });
});

describe('the petition as shown (§8)', () => {
  it('says how many of the people ask, what it costs and what it gives', () => {
    const [v] = petitionView(capped({ petitions: [asked(3)] }));
    expect(v).toMatchObject({
      building: 'storehouse',
      name: 'Storehouse',
      label: 'Storehouse level 1',
      backers: 3,
      people: 24,
      asks: '3 of 24 back it',
      share: 3 / 24,
      cost: { wood: 120 },
    });
    expect(v!.gives).toContain('wood to 500');
  });

  it('gives the urgency as the backer share, 0 to 1, trimmed to the people', () => {
    const share = (backers: number, more: Partial<Realm> = {}) =>
      petitionView(capped({ petitions: [asked(backers)], ...more }))[0]!.share;
    expect(share(24)).toBe(1);
    expect(share(12)).toBe(0.5);
    // Backers left between two checks: never more than everyone.
    expect(share(50)).toBe(1);
    // No people left: no share, never NaN.
    const empty = {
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
    expect(share(3, empty)).toBe(0);
  });

  it('lists the highest backers first, the earlier opened first on a tie', () => {
    // Only the Storehouse can be petitioned for yet: give the House a rule for this test.
    PETITION_RULES.house = { why: 'No room.', shortage: () => false, gives: () => 'housing' };
    try {
      const house = { building: 'house' as const, backers: 5, timer: 0, waited: 0 };
      const names = (petitions: Petition[]) =>
        petitionView(town({ petitions })).map((v) => v.building);
      expect(names([asked(3), house])).toEqual(['house', 'storehouse']);
      expect(names([asked(7), house])).toEqual(['storehouse', 'house']);
      expect(names([asked(5), house])).toEqual(['storehouse', 'house']);
    } finally {
      delete PETITION_RULES.house;
    }
  });

  it('says why the people ask, and nothing about answering', () => {
    const [v] = petitionView(capped({ petitions: [asked(3)] }));
    expect(v!.why).toBe(PETITION_RULES.storehouse!.why);
    expect(v!.faction).toBe('Craftsmen');
    expect(v).not.toHaveProperty('blocked');
    expect(v).not.toHaveProperty('blocks');
  });
});

describe('the lord answers by ordering the building, or leaves it (§8, §9)', () => {
  it('ordering it fulfils the petition: it closes, the order is a command, mood does not move', () => {
    const before = capped({ petitions: [asked(6)] });
    const next = order(before, 'storehouse');
    expect(next.petitions).toEqual([]);
    expect(next.queue).toHaveLength(1);
    expect(next.queue[0]).toMatchObject({ building: 'storehouse', by: 'command', started: false });
    expect(next.mood).toBe(before.mood);
    expect(lines(next)).toEqual(['The Storehouse petition is fulfilled: it was ordered.']);
    expect(lines(next, 'commands')).toEqual(['Ordered Storehouse level 1.']);
  });

  it('leaving it open changes nothing: it waits, and nothing is queued or refused', () => {
    const before = capped({ petitions: [asked(6)] });
    const next = seconds(before, 3);
    expect(next.petitions).toHaveLength(1);
    expect(next.queue).toEqual([]);
    expect(lines(next)).toEqual([]);
  });

  it('ordering another building leaves the petition open', () => {
    const before = capped({ petitions: [asked(6)] });
    const next = order(before, 'house');
    expect(next.petitions).toEqual(before.petitions);
    expect(lines(next)).toEqual([]);
  });

  it('does not close it while the order is blocked: queue full or the realm fallen', () => {
    const base = capped({ petitions: [asked(3)] });
    const sites = Array.from({ length: QUEUE_MAX }, () => order(base, 'house').queue[0]!);
    const full = { ...base, queue: sites };
    expect(order(full, 'storehouse')).toBe(full);
    const fallen = { ...base, idle: 0 };
    expect(order(fallen, 'storehouse')).toBe(fallen);
  });

  it('keeps mood within 0 to 100: ordering moves nothing', () => {
    expect(order(capped({ petitions: [asked(24)], mood: 95 }), 'storehouse').mood).toBe(95);
    expect(order(capped({ petitions: [asked(24)], mood: 5 }), 'storehouse').mood).toBe(5);
  });

  it('leaves the realm it was given untouched', () => {
    const before = capped({ petitions: [asked(3)] });
    const copy = structuredClone(before);
    order(before, 'storehouse');
    expect(before).toEqual(copy);
  });

  it('has no Grant or Refuse in the core any more', async () => {
    const core = (await import('./realm.ts')) as Record<string, unknown>;
    for (const gone of ['grant', 'refuse', 'conflictsWith', 'moveDemand', 'demandTerms'])
      expect(core[gone], gone).toBeUndefined();
  });
});

describe('where an order for a petitioned building goes in the queue (§6)', () => {
  const rich = (): Realm => ({
    ...capped({ petitions: [asked(3)] }),
    stores: { ...createRealm(1).stores, grain: 100, wood: WOOD_CAP },
  });
  const site = (r: Realm, building: 'house' | 'wheatFarm' | 'camp') =>
    order(r, building).queue.at(-1)!;
  const byOf = (r: Realm) => r.queue.map((o) => `${o.building}:${o.by}`);

  it('goes at the front like any command, ahead of the sites already queued', () => {
    const r = rich();
    const queue = [site(r, 'house'), site(r, 'camp')];
    expect(byOf(order({ ...r, queue }, 'storehouse'))).toEqual([
      'storehouse:command',
      'house:command',
      'camp:command',
    ]);
  });

  it('never goes in front of a site already started', () => {
    const r = rich();
    const queue = [{ ...site(r, 'house'), started: true }, site(r, 'camp')];
    expect(byOf(order({ ...r, queue }, 'storehouse'))).toEqual([
      'house:command',
      'storehouse:command',
      'camp:command',
    ]);
  });

  it("counts the build buttons' orders as commands, and nothing else joins the queue", () => {
    const r = order(rich(), 'house');
    expect(r.queue[0]!.by).toBe('command');
    const idle = tick(
      { ...createRealm(1), idle: 20, jobs: NOBODY, stores: { ...createRealm(1).stores, wood: 10 } },
      1,
    );
    expect(idle.queue).toEqual([]);
  });
});

describe('cancelling an order that fulfilled a petition (§6)', () => {
  const ordered = () => order(capped({ petitions: [asked(6)], mood: 50 }), 'storehouse');

  it('costs nothing: no mood change, and the petition is not refused or held off', () => {
    const next = cancelOrder(ordered(), 0);
    expect(next.queue).toEqual([]);
    expect(next.mood).toBe(50);
    expect(lines(next)).toEqual(['The Storehouse petition is fulfilled: it was ordered.']);
    expect(lines(next, 'commands')).toContain('Cancelled Storehouse level 1.');
  });

  it('gives a started site its goods back', () => {
    const g = ordered();
    const started = {
      ...g,
      stores: { ...g.stores, wood: WOOD_CAP - 120 },
      queue: g.queue.map((o) => ({ ...o, started: true, done: 5 })),
    };
    expect(cancelOrder(started, 0).stores.wood).toBe(WOOD_CAP);
  });

  it('finishing the site instead builds the Storehouse', () => {
    const g = ordered();
    const done = tick(
      {
        ...g,
        jobs: { ...g.jobs, builder: 20 },
        idle: 4,
        stores: { ...g.stores, wood: WOOD_CAP, grain: 300 },
      },
      12,
    );
    expect(done.storehouse).toBe(1);
  });
});

describe('waiting petitions weigh on mood (§7)', () => {
  it('lowers the target by 20 × backer share, with its reason', () => {
    const none = town();
    const waiting = town({ petitions: [asked(6)] });
    expect(moodTarget(waiting)).toBeCloseTo(moodTarget(none) - 5);
    expect(
      moodTerms(waiting).find((t) => t.reason === 'Storehouse petition waiting')!.value,
    ).toBeCloseTo(-5);
  });

  it('shows among the two biggest reasons in the stores bar', () => {
    // Four Houses hold 20 of the 24 people: crowded, and no check has run to open a House petition.
    const crowded = town().buildings;
    const line = moodLine(
      town({ buildings: { ...crowded, house: 4 }, petitions: [asked(24)], mood: 46 }),
    );
    expect(line).toContain('Storehouse petition waiting');
    expect(line).toBe('Mood 46, Unhappy: Storehouse petition waiting, crowded');
  });

  it('pulls mood down over time while it waits, and stops once ordered', () => {
    const open = capped({ petitions: [asked(24)], mood: 50 });
    const drifting = advance(open, 8).realm;
    expect(drifting.mood).toBeLessThan(50);
    expect(moodTarget({ ...open, petitions: [] })).toBeGreaterThan(moodTarget(open));
  });
});

describe('while away (§11)', () => {
  it('opens no petition, though wood has sat at its cap', () => {
    const r = petitionsEverySecond(capped(), true);
    expect(r.petitions).toEqual([]);
    const away = advance(capped(), 600, awayFrom(capped())).realm;
    expect(away.petitions).toEqual([]);
  });

  it('keeps the at-cap count going, so the shortage holds on return', () => {
    const t = town({ stores: { ...town().stores, wood: WOOD_CAP } });
    const away = seconds(t, YEAR_SECONDS, true);
    expect(away.atCap.wood).toBe(YEAR_SECONDS);
    expect(away.petitions).toEqual([]);
    expect(petitionsEverySecond(away).petitions).toHaveLength(1);
  });

  it("keeps an open petition's backers whether or not its shortage holds", () => {
    const r = seconds(town({ petitions: [asked(3, 2)] }), 60, true);
    expect(r.petitions).toEqual([asked(3, 2)]);
    const g = seconds(capped({ petitions: [asked(3, 2)] }), 60, true);
    expect(g.petitions).toEqual([asked(3, 2)]);
  });

  it('adds no waiting penalty: mood is held', () => {
    const open = capped({ petitions: [asked(24)], mood: 50 });
    const away = advance(open, 120, awayFrom(open)).realm;
    expect(away.mood).toBe(50);
    expect(away.petitions).toHaveLength(1);
  });

  it('does not let an away tick open a petition through tick()', () => {
    const r = tick(capped(), 5, awayFrom(capped()));
    expect(r.petitions).toEqual([]);
  });
});

describe('a fallen realm (§4)', () => {
  it('opens no petition and takes no answer', () => {
    const fallen = capped({ idle: 0, petitions: [asked(1)] });
    expect(tick(fallen, 10)).toEqual(tick(fallen, 0.25));
    expect(tick(fallen, 10).petitions).toEqual(fallen.petitions);
    expect(order(fallen, 'storehouse')).toBe(fallen);
  });
});

describe('the Chronicle (§13)', () => {
  it('writes opened, fulfilled and withdrawn under Petitions', () => {
    let r = petitionsEverySecond(capped());
    r = order(r, 'storehouse');
    r = {
      ...r,
      queue: [],
      petitions: [asked(1)],
      time: r.time + 100,
      stores: { ...r.stores, wood: 0 },
      atCap: { ...r.atCap, wood: 0 },
    };
    r = seconds(r, 4);
    expect(lines(r)).toEqual([
      'People petition for Storehouse level 1: 3 of 24 ask for it.',
      'The Storehouse petition is fulfilled: it was ordered.',
      'The Storehouse petition is withdrawn: no one backs it now.',
    ]);
  });

  it('filters by the Petitions kind and keeps hidden lines', () => {
    const r = petitionsEverySecond(capped());
    const only = chronicleView(r.chronicle, new Set(['petitions']));
    expect(only).toHaveLength(1);
    expect(chronicleView(r.chronicle, new Set(['events']))).toEqual([]);
    expect(r.chronicle.length).toBeGreaterThan(0);
  });

  it('keeps every line plain printable ASCII under the save limit', () => {
    const r = cancelOrder(order(petitionsEverySecond(capped()), 'storehouse'), 0);
    for (const c of r.chronicle) expect(c.text).toMatch(/^[\x20-\x7e]{1,200}$/);
  });
});

describe('a realm in play', () => {
  it('answers to the same seed the same way', () => {
    const a = advance(capped(), 100).realm;
    const b = advance(capped(), 100).realm;
    expect(a).toEqual(b);
    expect(population(a)).toBeGreaterThan(0);
  });
});
