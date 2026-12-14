import { describe, expect, it } from 'vitest';
import { AWAY_SUMMARY_MIN, MAX_CATCHUP, STEP, advance, catchUp, play } from './loop.ts';
import {
  CHRONICLE_MAX,
  QUEUE_MAX,
  RESOURCES,
  awayFrom,
  awaySummary,
  createRealm,
  housingCap,
  order,
  population,
  shortfall,
  storeCaps,
  tick,
  type ChronicleEntry,
  type Realm,
} from './realm.ts';
import { SAVE_LIMITS, parse, serialize } from './save.ts';
import { SPEEDS } from './speed.ts';

describe('advance', () => {
  it('runs whole steps and carries the remainder', () => {
    const { realm, pending } = advance(createRealm(1), 1.1);
    expect(realm.time).toBeCloseTo(1);
    expect(pending).toBeCloseTo(0.1);
  });

  it('does not depend on how real time is sliced', () => {
    let a = { realm: createRealm(9), pending: 0 };
    // 1/64 and STEP are exact in binary, so the sums below compare exactly.
    for (let i = 0; i < 640; i++) a = advance(a.realm, a.pending + 1 / 64);
    const b = advance(createRealm(9), 10);
    expect(a.realm.time).toBe(b.realm.time);
    expect(a.realm).toEqual(b.realm);
  });

  it('matches ticking by hand', () => {
    let manual = createRealm(4);
    for (let i = 0; i < 40; i++) manual = tick(manual, STEP);
    expect(advance(createRealm(4), 40 * STEP).realm).toEqual(manual);
  });

  it('caps a single catch-up and drops the surplus', () => {
    // Replayed as time away, so no petition opens and no one leaves: the realm lasts all day (§11).
    const first = createRealm(1);
    const { realm, pending } = advance(first, MAX_CATCHUP * 3, awayFrom(first));
    expect(realm.time).toBe(MAX_CATCHUP);
    expect(pending).toBe(0);
  });

  it.each([-5, NaN, -Infinity, 0])('treats %s pending as nothing to do', (value) => {
    const start = createRealm(1);
    const { realm, pending } = advance(start, value);
    expect(realm).toBe(start);
    expect(pending).toBe(0);
  });
});

/** A queued House whose cost (more tools than any store holds) never comes in. */
const neverStarts = {
  building: 'house' as const,
  count: 1,
  cost: { tools: 1e9 },
  work: 20,
  done: 0,
  started: false,
  waiting: false,
  by: 'command' as const,
};

/**
 * A run with one Wheat farm and many mouths: wood hits its cap and grain runs out.
 * The 3 farmers are too few to feed all 10 but outlast the rest, so the realm
 * never falls (§4) and keeps running. A full queue of sites that never start
 * keeps people from building their own way out (§6).
 */
function busy(seed: number): Realm {
  const realm = createRealm(seed);
  const jobs = {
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
  const stores = {
    grain: 50,
    flour: 0,
    bread: 0,
    wood: 190,
    ore: 20,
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
  const buildings = {
    house: 3,
    wheatFarm: 1,
    camp: 4,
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
  };
  const queue = Array(QUEUE_MAX).fill(neverStarts);
  return { ...realm, jobs, idle: 10, stores, buildings, queue };
}

/** `n` ticks of live play. */
function live(realm: Realm, seconds: number): Realm {
  for (let i = 0; i < seconds / STEP; i++) realm = tick(realm, STEP);
  return realm;
}

describe('catchUp', () => {
  it('replays an absence under a minute exactly as live play, events included', () => {
    // From year 11 (80 s), 59.75 s crosses the events at 100 s and 125 s.
    const start = { ...busy(77), time: 80, year: 11 };
    const live60 = live(start, AWAY_SUMMARY_MIN - STEP);
    expect(live60.chronicle.filter((c) => c.kind === 'events')).toHaveLength(2);
    expect(catchUp(start, AWAY_SUMMARY_MIN - STEP)).toEqual(live60);
  });

  it('keeps store caps while away, and a shortfall without hunger (§11)', () => {
    const start = busy(77);
    const since = { since: start.time };
    let away = start;
    let atWoodCap = 0;
    let starving = 0;
    for (let i = 0; i < 3600 / STEP; i++) {
      away = tick(away, STEP, since);
      const caps = storeCaps(away);
      for (const k of RESOURCES) expect(away.stores[k]).toBeLessThanOrEqual(caps[k]);
      if (away.stores.wood === caps.wood) atWoodCap++;
      if (shortfall(away) > 0) starving++;
      // Hunger is held while away: no backlog of departures builds up.
      expect(away.hunger).toBe(0);
    }
    // The run really pressed on the cap and on a shortfall.
    expect(atWoodCap).toBeGreaterThan(0);
    expect(starving).toBeGreaterThan(0);
    expect(population(away)).toBeGreaterThanOrEqual(population(start));
    expect(catchUp(start, 3600)).toEqual(awaySummary(away, start, 3600));
  });

  it('keeps working the queue while away, and starts nothing of its own (§6, §11)', () => {
    // Offline skips bad events, so an hour away plays out its own way rather than matching live play.
    const realm = createRealm(77);
    const stores = { ...realm.stores, wood: 150 };
    const start = order(order({ ...realm, stores }, 'house'), 'storehouse');
    const offline = catchUp(start, 3600);
    expect(offline.storehouse).toBe(1);
    expect(offline.buildings.house).toBe(start.buildings.house + 1);
    expect(offline.buildings.wheatFarm).toBe(start.buildings.wheatFarm);
    expect(offline.buildings.camp).toBe(start.buildings.camp);
    expect(offline.queue).toEqual([]);
    expect(
      offline.petitions.filter((p) => ['house', 'wheatFarm', 'camp'].includes(p.building)),
    ).toEqual([]);
    expect(offline.chronicle.some((c) => c.kind === 'away')).toBe(true);
    expect(parse(serialize(offline))).toEqual(offline);
  });

  it('waits with no Houses, Wheat farms or camps of its own when housing fills while away (§8, §11)', () => {
    const start = createRealm(77);
    const away = catchUp({ ...start, stores: { ...start.stores, wood: 150 } }, 8 * 3600);
    expect(away.buildings.house).toBe(start.buildings.house);
    expect(away.queue).toEqual([]);
    // No suggestion opens while away; the first check after return can, and it still builds nothing.
    expect(away.petitions).toEqual([]);
    expect(population(away)).toBeGreaterThanOrEqual(housingCap(away) - 2);
    const back = tick(away, 1);
    expect(back.petitions.map((p) => p.building)).toContain('house');
    expect(back.queue).toEqual([]);
  });

  it('builds while away exactly as play under the offline rules would', () => {
    // The same queue and builder timing as live steps with
    // bad events skipped, the one way time away differs from live play (§11).
    const realm = createRealm(77);
    const start = order(
      order({ ...realm, stores: { ...realm.stores, wood: 150 } }, 'house'),
      'storehouse',
    );
    let stepped = start;
    for (let i = 0; i < 3600 / STEP; i++) stepped = tick(stepped, STEP, { since: start.time });
    // Goal lines are written after the "Away" line when away (§11), so compare without them.
    const bare = (r: Realm): Realm => ({
      ...r,
      chronicle: r.chronicle.filter((c) => !c.text.startsWith('Goal reached')),
    });
    expect(bare(catchUp(start, 3600))).toEqual(bare(awaySummary(stepped, start, 3600)));
    expect(stepped.storehouse).toBe(1);
  });

  it('replays at most MAX_CATCHUP (8 h)', () => {
    const start = createRealm(3);
    expect(MAX_CATCHUP).toBe(8 * 60 * 60);
    const away = catchUp(start, 30 * 24 * 3600);
    expect(away.time).toBe(MAX_CATCHUP);
    expect(away.chronicle.at(-1)!.text).toMatch(/^Away 8h 0m: /);
  });

  it('replays a short absence without a Chronicle line', () => {
    const start = createRealm(3);
    const away = catchUp(start, AWAY_SUMMARY_MIN - 1);
    expect(away.time).toBe(AWAY_SUMMARY_MIN - 1);
    expect(away.chronicle.filter((c) => c.kind === 'away')).toEqual([]);
    // Only goal lines may follow the "Away" line (§11).
    const lines = catchUp(start, AWAY_SUMMARY_MIN).chronicle;
    const at = lines.findIndex((c) => c.kind === 'away');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(lines.slice(at + 1).every((c) => /^Goal reached: /.test(c.text))).toBe(true);
  });

  it.each([-3600, NaN, Infinity, -Infinity, 0])('replays nothing for %s seconds away', (value) => {
    const start = createRealm(3);
    expect(catchUp(start, value)).toBe(start);
  });

  it('reports whole hours from a clock with float drift', () => {
    // 1/3 + 14,400 steps of 0.25 comes out at 3599.9999999999995 s.
    const start = { ...createRealm(3), time: 1 / 3 };
    expect(catchUp(start, 3600).chronicle.at(-1)!.text).toMatch(/^Away 1h 0m: /);
  });

  it('carries the construction queue through time away, as live play would', () => {
    // 3 builders from the first second: House (20 work) then Storehouse level 1 (30).
    const realm = createRealm(4);
    const start = order(
      order({ ...realm, stores: { ...realm.stores, wood: 150 } }, 'house'),
      'storehouse',
    );
    expect(start.queue).toHaveLength(2);
    const seconds = AWAY_SUMMARY_MIN - STEP;
    const online = live(start, seconds);
    const away = catchUp(start, seconds);
    expect(away).toEqual(online);
    expect(away.buildings.house).toBeGreaterThanOrEqual(4);
    expect(away.storehouse).toBe(1);
    // 4 s of 3 builders: 12 of the House's 20 work; the Storehouse level waits its turn.
    const partway = catchUp(start, 5);
    expect(partway.queue[0]).toEqual({ ...start.queue[0]!, started: true, done: 12 });
    expect(partway.queue[1]).toEqual(start.queue[1]);
  });

  it('keeps the Chronicle at its cap', () => {
    const full = Array.from({ length: CHRONICLE_MAX }, (_, i) => line(i));
    // An hour and a bit adds an event and the "Away" line, past the cap (the full cap is slow on CI, #199).
    const away = catchUp({ ...busy(9), chronicle: full }, 3600 + 100);
    expect(away.chronicle).toHaveLength(CHRONICLE_MAX);
    // The oldest lines made room; the "Away" line is in (a late army report may follow it).
    expect(away.chronicle[0]).not.toBe(full[0]);
    expect(away.chronicle.some((c) => c.kind === 'away')).toBe(true);
  });
});

/** An old Chronicle line. */
function line(i: number): ChronicleEntry {
  return { year: 1, kind: 'events', text: `Old line ${i}.` };
}

/** The Chronicle lines `after` added to `before`. */
function added(before: Realm, after: Realm): ChronicleEntry[] {
  const old = new Set(before.chronicle);
  return after.chronicle.filter((c) => !old.has(c));
}

describe('time away (§11)', () => {
  it('8 h away: no event card opens but the disasters; at most 8 events', () => {
    const start = busy(5);
    const card =
      /^(Plague|Festival|Travellers at the gate|Merchant|Drought|Fire|Flood|Mine collapse)/;
    const choice = /^(Festival|Travellers at the gate|Merchant)/;
    // Live play over the same hour would roll the cards too.
    const hour = added(start, live(start, 3600));
    expect(hour.some((c) => card.test(c.text))).toBe(true);

    const away = catchUp(start, MAX_CATCHUP);
    const lines = added(start, away);
    expect(lines.filter((c) => choice.test(c.text))).toEqual([]);
    expect(away.cards).toEqual(start.cards);
    // A disaster's effect ending is its own line (§12); the 8 slots are the other lines.
    const events = lines.filter((c) => c.kind === 'events' && !/^The \w+ ends/.test(c.text));
    expect(events).toHaveLength(8);
    for (const e of events)
      expect(e.text).toMatch(
        /^(Bountiful harvest|Rich vein): |so the default stands|puts it out|hold the roof/,
      );
    expect(away.chronicle.at(-1)!.text).toMatch(/; 8 events\.$/);
  });

  it('has no event in under an hour away, then one per hour', () => {
    const start = busy(6);
    const events = (seconds: number) =>
      added(start, catchUp(start, seconds)).filter(
        (c) => c.kind === 'events' && !/^The \w+ ends/.test(c.text),
      ).length;
    expect(events(3599)).toBe(0);
    expect(events(3600)).toBe(1);
    expect(events(2 * 3600 - 1)).toBe(1);
    expect(events(2 * 3600)).toBe(2);
  });

  it('keeps the history from before the absence', () => {
    const history = Array.from({ length: 150 }, (_, i) => line(i));
    const start = { ...busy(11), chronicle: history };
    // Two hours (two events and the "Away" line) is enough: the full cap is slow on CI (#199).
    const away = catchUp(start, 2 * 3600);
    expect(away.chronicle.slice(0, history.length)).toEqual(history);
    expect(added(start, away).filter((c) => c.kind === 'events').length).toBeGreaterThanOrEqual(2);
  });

  it('still reaches goals while away', () => {
    const start = { ...busy(16), storehouse: 1 };
    const away = catchUp(start, 3600);
    expect(away.goals).toContain('storehouse1');
    // Written after the "Away" line (§11), so the summary reads first.
    const texts = away.chronicle.map((c) => c.text);
    expect(texts.indexOf('Goal reached: Storehouse level 1.')).toBe(texts.length - 1);
    expect(texts.at(-2)).toMatch(/^Away /);
    expect(away.chronicle.filter((c) => c.text === 'Goal reached: Storehouse level 1.')).toEqual([
      { year: 1, kind: 'realm', text: 'Goal reached: Storehouse level 1.' },
    ]);
  });

  it('gives the same result for the same seed', () => {
    // Three hours replayed once, its three event rolls checked against the ones this seed gives.
    // A roll that stopped coming from the seed would match all three about 1 time in 64. Not the
    // full cap twice: that is ~230,000 steps and timed out on CI (#199). Re-record the titles if
    // the event table or its use of the RNG changes.
    const away = catchUp(busy(12), 3 * 3600 + 100);
    const titles = added(busy(12), away)
      .filter((c) => c.kind === 'events' && !/^The \w+ ends/.test(c.text))
      .map((c) => c.text.split(':')[0]);
    expect(titles).toEqual(['Drought', 'Drought', 'Plague']);
  });
});

describe('play', () => {
  it('runs a short frame gap as live play, carrying the remainder', () => {
    const start = busy(13);
    expect(play(start, 0.1, 30)).toEqual(advance(start, 30.1));
    expect(play(start, 0, AWAY_SUMMARY_MIN - STEP)).toEqual(
      advance(start, AWAY_SUMMARY_MIN - STEP),
    );
  });

  it('scales live time by the speed, a short stall included', () => {
    // 5 real seconds at 4× is 20 game seconds; the stall is under a minute, so it is live play.
    const start = busy(13);
    expect(play(start, 0, 5, 4)).toEqual(advance(start, 20));
    expect(play(start, 0, 5, 0.5)).toEqual(advance(start, 2.5));
    const stall = AWAY_SUMMARY_MIN - STEP;
    expect(play(start, 0, stall, 4)).toEqual(advance(start, stall * 4));
  });

  it('stops the clock on Pause but keeps the remainder', () => {
    const start = busy(13);
    expect(play(start, 0.1, 30, 0)).toEqual({ realm: start, pending: 0.1 });
  });

  it.each(SPEEDS)('runs every step exactly once at %s×, whatever the frame rate', (speed) => {
    // Frames of 1/8 s are exact in binary, so the sums have no float drift: 8 real seconds.
    const start = busy(13);
    let realm = start;
    let pending = 0;
    for (let i = 0; i < 64; i++) ({ realm, pending } = play(realm, pending, 0.125, speed));
    const whole = advance(start, 8 * speed);
    expect(realm).toEqual(whole.realm);
    expect(pending).toBe(whole.pending);
    expect(realm.time).toBe(start.time + 8 * speed);
  });

  it('carries the remainder across a change of speed, with no step lost or doubled', () => {
    const start = busy(13);
    let realm = start;
    let pending = 0;
    let game = 0;
    for (let i = 0; i < 64; i++) {
      const speed = SPEEDS[i % SPEEDS.length]!;
      ({ realm, pending } = play(realm, pending, 0.125, speed));
      game += 0.125 * speed;
    }
    expect(realm).toEqual(advance(start, game).realm);
    expect(realm.time + pending).toBe(start.time + game);
  });

  it('replays a background tab coming back as time away, like offline catch-up', () => {
    const start = busy(14);
    const { realm, pending } = play(start, 0.1, 3600);
    expect(pending).toBeCloseTo(0.1);
    expect(realm).toEqual(catchUp(start, 3600));
    expect(
      added(start, realm).filter((c) => /^(Festival|Travellers|Merchant)/.test(c.text)),
    ).toEqual([]);
    expect(realm.chronicle.at(-1)!.kind).toBe('away');
  });

  it.each(SPEEDS)('replays time away from the wall clock, never scaled by %s×', (speed) => {
    // A minute is the shortest absence; Pause and 4× replay it alike.
    const start = busy(14);
    expect(play(start, 0, AWAY_SUMMARY_MIN, speed).realm).toEqual(catchUp(start, AWAY_SUMMARY_MIN));
    expect(play(start, 0, 3600, speed)).toEqual(play(start, 0, 3600, 1));
  });

  it.each([NaN, -60, Infinity, -Infinity])('replays nothing for a %s second gap', (real) => {
    const start = busy(15);
    expect(play(start, 0, real)).toEqual({ realm: start, pending: 0 });
    expect(play(start, NaN, real)).toEqual({ realm: start, pending: 0 });
  });

  it('caps a huge gap at MAX_CATCHUP', () => {
    const start = createRealm(15);
    const { realm, pending } = play(start, 0, Number.MAX_VALUE);
    expect(realm.time).toBe(MAX_CATCHUP);
    expect(Number.isFinite(pending) && pending >= 0).toBe(true);
    expect(play(start, NaN, 100).pending).toBe(0);
  });
});

describe('awaySummary', () => {
  it('sums up time, stores and people', () => {
    const before = busy(1);
    const after = {
      ...before,
      stores: {
        grain: 0,
        flour: 0,
        bread: 0,
        wood: 250.6,
        ore: 25.4,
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
      idle: before.idle + 2,
    };
    expect(awaySummary(after, before, 2 * 3600 + 5 * 60 + 59).chronicle.at(-1)!.text).toBe(
      'Away 2h 5m: grain -50, flour +0, bread +0, wood +61, ore +5, stone +0, tools +0; people 10 to 12; 0 events.',
    );
  });

  it('stays short, ASCII and loadable however big the numbers', () => {
    const before = createRealm(1);
    const huge = SAVE_LIMITS.amount;
    const after = {
      ...before,
      stores: { ...before.stores, grain: huge, wood: huge, ore: huge },
      idle: SAVE_LIMITS.count,
    };
    const realm = awaySummary(after, before, MAX_CATCHUP);
    const { text } = realm.chronicle.at(-1)!;
    expect(text.length).toBeLessThanOrEqual(SAVE_LIMITS.textChars);
    expect(text).toMatch(/^[\x20-\x7e]+$/);
    expect(text).toContain('grain +1.00e+300');
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('says the soldiers trained while away, and stays short in the worst case', () => {
    const before = createRealm(1);
    const some = awaySummary({ ...before, army: { ...before.army, spearman: 3 } }, before, 3600);
    expect(some.chronicle.at(-1)!.text).toContain('(+3 soldiers)');
    const one = awaySummary({ ...before, army: { ...before.army, archer: 1 } }, before, 3600);
    expect(one.chronicle.at(-1)!.text).toContain('(+1 soldier)');
    expect(awaySummary(before, before, 3600).chronicle.at(-1)!.text).not.toContain('soldier');
    // Everything at its largest: huge stores lost, a huge army gained, a full Chronicle of events.
    const huge = SAVE_LIMITS.amount;
    const lost = {
      ...before,
      stores: { ...before.stores, grain: huge, flour: huge, wood: huge, ore: huge, tools: huge },
    };
    const zero = { ...before.stores, grain: 0, flour: 0, bread: 0, wood: 0, ore: 0, tools: 0 };
    const events = Array.from({ length: CHRONICLE_MAX - 1 }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `Rich vein: +${i} ore.`,
    }));
    const after = {
      ...before,
      idle: 0,
      chronicle: events,
      stores: zero,
      army: { ...before.army, spearman: SAVE_LIMITS.count },
    };
    const realm = awaySummary(after, lost, MAX_CATCHUP);
    const { text } = realm.chronicle.at(-1)!;
    expect(text).toContain('soldiers)');
    expect(text.length).toBeLessThanOrEqual(SAVE_LIMITS.textChars);
    expect(text).toMatch(/^[\x20-\x7e]+$/);
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('stays short with every store lost and a full Chronicle of events', () => {
    const huge = SAVE_LIMITS.amount;
    const before = {
      ...createRealm(1),
      stores: { ...createRealm(1).stores, grain: huge, wood: huge, ore: huge },
      idle: SAVE_LIMITS.count,
    };
    const events = Array.from({ length: CHRONICLE_MAX - 1 }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `Rich vein: +${i} ore.`,
    }));
    const after = {
      ...createRealm(1),
      idle: 0,
      chronicle: events,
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
    const realm = awaySummary(after, before, MAX_CATCHUP);
    const { text } = realm.chronicle.at(-1)!;
    expect(text).toContain(`${CHRONICLE_MAX - 1} events.`);
    expect(text.length).toBeLessThanOrEqual(SAVE_LIMITS.textChars);
    expect(text).toMatch(/^[\x20-\x7e]+$/);
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('round-trips through the save after a real catch-up', () => {
    // Two hours: events and the "Away" line all in the save (the full cap is slow on CI, #199).
    const realm = catchUp(busy(2), 2 * 3600);
    expect(realm.chronicle.some((c) => c.kind === 'away')).toBe(true);
    expect(parse(serialize(realm, 0))).toEqual(realm);
  });
});
