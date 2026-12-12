import { describe, expect, it } from 'vitest';
import { AWAY_SUMMARY_MIN, MAX_CATCHUP, STEP, advance, catchUp, play } from './loop.ts';
import {
  CHRONICLE_MAX,
  JOBS,
  createRealm,
  fallenText,
  isFallen,
  markFallen,
  population,
  tick,
  type Realm,
} from './realm.ts';
import { parse, serialize } from './save.ts';

const NO_JOBS = {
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

/** No one left, and no workplace, so anyone added stays idle through the re-sort (§4). */
function empty(seed = 1): Realm {
  const buildings = {
    house: 3,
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
  };
  return { ...createRealm(seed), idle: 0, jobs: { ...NO_JOBS }, buildings };
}

const fallenLines = (r: Realm) => r.chronicle.filter((c) => c.kind === 'realm');

describe('isFallen (design §4)', () => {
  it('is fallen with no peasants or workers', () => {
    expect(isFallen(empty())).toBe(true);
  });

  it('is standing at the start', () => {
    expect(isFallen(createRealm(1))).toBe(false);
  });

  it('is standing while one idle peasant is left', () => {
    expect(isFallen({ ...empty(), idle: 1 })).toBe(false);
  });

  it.each(JOBS)('is standing while one %s is left', (job) => {
    expect(isFallen({ ...empty(), jobs: { ...NO_JOBS, [job]: 1 } })).toBe(false);
  });

  it('ignores stores, buildings and the queue: only people count', () => {
    const rich = {
      ...empty(),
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
    expect(isFallen({ ...rich, buildings: { ...rich.buildings, wheatFarm: 3 } })).toBe(true);
  });

  it('matches population() being 0', () => {
    for (const r of [empty(), { ...empty(), idle: 2 }, createRealm(3)])
      expect(isFallen(r)).toBe(population(r) === 0);
  });
});

describe('markFallen', () => {
  it('writes one "has fallen" line, dated to the year, of the realm kind', () => {
    const r = { ...empty(), time: 80, year: 11 };
    const next = markFallen(r);
    expect(next.chronicle).toEqual([{ year: 11, kind: 'realm', text: fallenText(r) }]);
    expect(fallenText(r)).toBe('Hearthmoor has fallen: everyone has left.');
  });

  it('writes it once: a second call returns the same realm', () => {
    const once = markFallen(empty());
    expect(markFallen(once)).toBe(once);
  });

  it('leaves a standing realm untouched', () => {
    const r = { ...empty(), idle: 1 };
    expect(markFallen(r)).toBe(r);
  });

  it('keeps the line through a save and load without writing another', () => {
    const once = markFallen(empty());
    const loaded = parse(serialize(once))!;
    expect(loaded).toEqual(once);
    expect(fallenLines(markFallen(loaded))).toHaveLength(1);
  });

  it('ignores a fallen line from an earlier year (a hand-edited save)', () => {
    const r = { ...empty(), time: 80, year: 11 };
    const planted = { ...r, chronicle: [{ year: 2, kind: 'realm' as const, text: fallenText(r) }] };
    expect(fallenLines(markFallen(planted))).toHaveLength(2);
    expect(markFallen(planted).chronicle.at(-1)!.year).toBe(11);
  });

  it.each([
    ['a bidi override', '\u202eHearthmoor has fallen: everyone has left.'],
    ['a zero-width space', 'Hearthmoor\u200b has fallen: everyone has left.'],
    ['a look-alike letter', 'Неarthmoor has fallen: everyone has left.'],
    ['an oversized line', 'x'.repeat(201)],
    ['a control character', 'Hearthmoor has fallen.\n'],
  ])('rejects a save whose realm line holds %s', (_, text) => {
    const save = JSON.parse(serialize(markFallen(empty())));
    save.realm.chronicle[0].text = text;
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it.each(['Realm', 'fallen', '__proto__', 'constructor'])(
    'rejects a save with Chronicle kind %j',
    (kind) => {
      const save = JSON.parse(serialize(markFallen(empty())));
      save.realm.chronicle[0].kind = kind;
      expect(parse(JSON.stringify(save))).toBeNull();
    },
  );

  it('renders markup in a realm line only as text: it loads as the same plain string', () => {
    const save = JSON.parse(serialize(markFallen(empty())));
    save.realm.chronicle[0].text = '<img src=x onerror=alert(1)>';
    expect(parse(JSON.stringify(save))!.chronicle[0]!.text).toBe('<img src=x onerror=alert(1)>');
  });

  it('writes the line into a full Chronicle, dropping the oldest', () => {
    const full = Array.from({ length: CHRONICLE_MAX }, (_, i) => ({
      year: 1,
      kind: 'events' as const,
      text: `Old line ${i}.`,
    }));
    const next = markFallen({ ...empty(), chronicle: full });
    expect(next.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(next.chronicle.at(-1)!.kind).toBe('realm');
  });
});

describe('tick on a fallen realm', () => {
  it('stands still: no clock, growth or events, only the one line', () => {
    const start = {
      ...empty(),
      stores: {
        grain: 200,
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
    let r = start;
    for (let i = 0; i < 1000; i++) r = tick(r, STEP);
    expect(r.time).toBe(0);
    expect(r.idle).toBe(0);
    expect(r.stores).toEqual(start.stores);
    expect(r.chronicle).toEqual([{ year: 1, kind: 'realm', text: fallenText(start) }]);
    // Once written, the same realm comes back each tick.
    expect(tick(r, STEP)).toBe(r);
    expect(tick(r, 3600)).toBe(r);
    expect(tick(r, NaN)).toBe(r);
  });

  it('writes the line in the step the last person leaves, and drops the rest of it', () => {
    // One idle peasant, no grain: hunger 4 after 4 s, and they leave.
    const last = { ...empty(), idle: 1, stores: { ...empty().stores, grain: 0 } };
    const r = tick(last, 100);
    expect(population(r)).toBe(0);
    expect(fallenLines(r)).toHaveLength(1);
    // The big step was split every second; the realm stops at the second it fell.
    expect(r.time).toBe(4);
    let stepped: Realm = last;
    for (let i = 0; i < 100 / STEP; i++) stepped = tick(stepped, STEP);
    expect(fallenLines(stepped)).toHaveLength(1);
    expect(stepped.time).toBe(4);
  });
});

describe('the loop on a fallen realm', () => {
  it('advance drops the time left once the realm falls', () => {
    const last = { ...empty(), idle: 1, stores: { ...empty().stores, grain: 0 } };
    const { realm, pending } = advance(last, 600);
    expect(isFallen(realm)).toBe(true);
    expect(realm.time).toBe(4);
    expect(pending).toBe(0);
  });

  it('catchUp of a fallen realm replays nothing and writes no "Away" line', () => {
    const once = markFallen(empty());
    expect(catchUp(once, MAX_CATCHUP)).toBe(once);
    expect(catchUp(once, AWAY_SUMMARY_MIN - 1)).toBe(once);
  });

  it('catchUp writes the fallen line even with no time to replay', () => {
    expect(fallenLines(catchUp(empty(), 0))).toHaveLength(1);
    expect(fallenLines(catchUp(empty(), NaN))).toHaveLength(1);
  });

  it('play stands still on a fallen realm, also for a background tab coming back', () => {
    const once = markFallen(empty());
    expect(play(once, 0.2, 1 / 60)).toEqual({ realm: once, pending: 0 });
    expect(play(once, 0, 3600, 5)).toEqual({ realm: once, pending: 0 });
    expect(fallenLines(play(empty(), 0, 0).realm)).toHaveLength(1);
  });
});

describe('hunger while away (design §4, §11)', () => {
  /** No food, no Wheat farms or camps: nothing can feed anyone or be built. */
  const hungry = (): Realm => {
    const r = createRealm(1);
    const buildings = { ...r.buildings, wheatFarm: 0, camp: 0 };
    const stores = { ...r.stores, grain: 0, flour: 0, bread: 0, wood: 0 };
    return { ...r, buildings, stores, idle: 10, jobs: { ...NO_JOBS } };
  };

  it('offline: no one leaves, the realm stands and the "Away" line keeps everyone', () => {
    const start = hungry();
    const away = catchUp(start, 3600);
    expect(isFallen(away)).toBe(false);
    expect(population(away)).toBe(10);
    expect(away.time).toBe(3600);
    expect(away.hunger).toBe(0);
    expect(fallenLines(away)).toHaveLength(0);
    expect(away.chronicle.at(-1)!.text).toMatch(/^Away 1h 0m: .*people 10 to 10;/);
  });

  it('a background tab coming back: no one leaves', () => {
    const { realm } = play(hungry(), 0, 3600);
    expect(population(realm)).toBe(10);
    expect(isFallen(realm)).toBe(false);
  });

  it('the full 8 hours away: still standing, no one lost to hunger', () => {
    // The hourly events (§11) feed some growth, and a disaster can take a person (§12), but never the
    // last. One replay of the whole cap, step by step, noting any step that ends the realm.
    // catchUp() of a hungry realm is covered by the "offline" test above, and catchUp() reaching the cap
    // in loop.test.ts.
    const start = hungry();
    const since = { since: start.time };
    let r = start;
    // The first step that left no one, if any, so a failure says where.
    let firstFall = -1;
    for (let i = 0; i < MAX_CATCHUP / STEP; i++) {
      r = tick(r, STEP, since);
      if (isFallen(r) && firstFall < 0) firstFall = i;
    }
    expect(firstFall).toBe(-1);
    expect(isFallen(r)).toBe(false);
    expect(r.time).toBe(start.time + MAX_CATCHUP);
    expect(r.hunger).toBe(start.hunger);
  });

  it.each([1, 2, 3, 4, 5])(
    'balance run: 8 hours away on seed %i never ends fallen, disasters included (§12)',
    (seed) => {
      const start = { ...hungry(), seed };
      const away = catchUp(start, MAX_CATCHUP);
      expect(isFallen(away)).toBe(false);
      expect(population(away)).toBeGreaterThanOrEqual(1);
      // Disasters did happen: the run is not an empty one.
      expect(away.chronicle.some((c) => /so the default stands/.test(c.text))).toBe(true);
    },
  );

  it('holds hunger where it was: no backlog lands on return', () => {
    // Under an hour, so no Bountiful harvest feeds them (§11).
    const start = { ...hungry(), hunger: 3 };
    const away = catchUp(start, 3000);
    expect(away.hunger).toBe(3);
    expect(population(away)).toBe(10);
    // Back in live play hunger builds again from where it was held.
    let back = away;
    for (let i = 0; i < 4; i++) back = tick(back, STEP);
    expect(population(back)).toBe(9);
  });

  it('even a save with a hunger backlog loses no one while away', () => {
    const away = catchUp({ ...hungry(), hunger: 40 }, 3000);
    expect(population(away)).toBe(10);
    expect(away.hunger).toBe(40);
  });

  it('food that comes back while away still resets hunger', () => {
    const r = { ...hungry(), hunger: 3 };
    const fed = { ...r, stores: { ...r.stores, bread: 10 } };
    expect(tick(fed, STEP, { since: fed.time }).hunger).toBe(0);
  });

  it('a shortfall while away still slows work and stops growth', () => {
    const r = hungry();
    const awayStep = tick(r, STEP, { since: r.time });
    const liveStep = tick(r, STEP);
    // The same work and growth as live play; only hunger differs.
    expect(awayStep.stores).toEqual(liveStep.stores);
    expect(awayStep.growth).toBe(0);
    expect(awayStep.hunger).toBe(0);
    expect(liveStep.hunger).toBeGreaterThan(0);
  });

  it('an absence under a minute plays out as live play, hunger departures included', () => {
    const start = hungry();
    const back = catchUp(start, AWAY_SUMMARY_MIN - STEP);
    expect(population(back)).toBeLessThan(10);
    let live = start;
    for (let i = 0; i < (AWAY_SUMMARY_MIN - STEP) / STEP; i++) live = tick(live, STEP);
    expect(back).toEqual(live);
  });
});
