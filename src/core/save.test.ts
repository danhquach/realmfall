import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  CHRONICLE_MAX,
  RESOURCES,
  cancelOrder,
  conquerRival,
  createRealm,
  everySecond,
  grant,
  isFallen,
  moodTarget,
  order,
  petitionView,
  population,
  plunderRival,
  QUEUE_MAX,
  queueView,
  scoutRival,
  scoutReport,
  storeCaps,
  tick,
  train,
  type Realm,
} from './realm.ts';
import { CARD, DEMAND, PETITION, YEAR_SECONDS, openCard } from './realm.ts';
import { SAVE_LIMITS, SAVE_VERSION, parse, parseSave, serialize } from './save.ts';

/**
 * A realm some way into a run: jobs, buildings, a Chronicle with a goal
 * line, and a construction queue part-way through its first order.
 */
function played(): Realm {
  let realm = createRealm(12345);
  realm = {
    ...realm,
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
  realm = order(order(realm, 'house'), 'storehouse');
  // Builders take their places at the next second: the House (20 work) and the
  // Storehouse (30) are done well within a minute.
  realm = advance(realm, 60).realm;
  // Storehouse 3 reaches the Storehouse goals.
  realm = { ...realm, storehouse: 3 };
  realm = advance(realm, 600).realm;
  // People have built their own Houses, Wheat farms and camps by now (§6); pin a
  // smaller village so places stay known: 2 Wheat farms hold 6 farmers, 1 camp 2.
  realm = {
    ...realm,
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
    idle: 20,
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
    stores: { ...realm.stores, grain: 3000, wood: 2000, ore: 200 },
  };
  // Fed, so the first order is part-way done at save time. Each command goes to the front (§9),
  // so the House is ordered last to head the queue.
  realm = order(order(order(realm, 'camp'), 'wheatFarm'), 'house', 3);
  return advance(realm, 5).realm;
}

/** The save of `realm` as a plain object to corrupt. */
function saved(realm = played()): { version: unknown; realm: Record<string, unknown> } {
  return JSON.parse(serialize(realm));
}

/** Sets `value` at `path` in a fresh save of played() and returns the string. */
function corrupt(path: (string | number)[], value: unknown): string {
  const save = saved();
  let at: Record<string | number, unknown> = save.realm;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
  at[path.at(-1)!] = value;
  return JSON.stringify(save);
}

/** Removes the key at `path` from a fresh save of played(). */
function without(path: (string | number)[]): string {
  const save = saved();
  let at: Record<string | number, unknown> = save.realm;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
  delete at[path.at(-1)!];
  return JSON.stringify(save);
}

describe('save round trip', () => {
  it('restores a played realm exactly', () => {
    const realm = played();
    expect(realm.chronicle.length).toBeGreaterThan(3);
    // The lord's orders are Commands lines (§13) and come back as such.
    expect(realm.chronicle.some((c) => c.kind === 'commands')).toBe(true);
    expect(realm.goals).toContain('storehouse2');
    expect(realm.buildings).toMatchObject({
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
    });
    expect(realm.queue.map((o) => o.building)).toEqual(['house', 'wheatFarm', 'camp']);
    expect(realm.queue[0]).toMatchObject({
      started: true,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    });
    expect(realm.queue[0]!.done).toBeGreaterThan(0);
    expect(realm.queue[1]).toMatchObject({ started: false, done: 0 });
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('keeps the queue and its progress through a load and offline time', () => {
    const realm = played();
    const loaded = parse(serialize(realm))!;
    // The builders carry on from where they were, as if the game never closed.
    expect(advance(loaded, 60)).toEqual(advance(realm, 60));
    const away = advance(loaded, 60).realm;
    expect(away.buildings.house).toBe(realm.buildings.house + 3);
    expect(away.queue.map((o) => o.building)).not.toContain('house');
  });

  it('starts a new game from an older save without a queue', () => {
    const old = saved();
    delete old.realm.queue;
    expect(parse(JSON.stringify({ ...old, version: 2 }))).toBeNull();
  });

  it('starts a new game from a version 4 save, with its soldiers and gold', () => {
    const old = saved();
    const parked = {
      soldiers: 3,
      desertion: 0,
      annexedHousing: 0,
      traits: {},
      slots: [null, null, null],
      slotReadyYear: [1, 1, 1],
      battlesWon: 0,
      raidsRepelled: 0,
      offers: [],
      challenge: null,
      challengeYear: 16,
      trader: [],
      traderYear: 0,
    };
    const stores = { ...(old.realm.stores as object), gold: 40, weapons: 0 };
    const v4 = { ...old, version: 4, realm: { ...old.realm, ...parked, stores } };
    expect(SAVE_VERSION).toBe(31);
    expect(parse(JSON.stringify(v4))).toBeNull();
  });

  it('starts a new game from a version 8 save, which has no mood', () => {
    const old = saved();
    const realm = { ...old.realm };
    delete realm.mood;
    delete realm.unrest;
    expect(parse(JSON.stringify({ ...old, version: 8, realm }))).toBeNull();
    expect(parse(JSON.stringify({ ...old, version: 8 }))).toBeNull();
  });

  it('starts a new game from a version 7 save, whose sites were paid when queued', () => {
    const old = saved();
    const queue = (old.realm.queue as Record<string, unknown>[]).map((o) => {
      const v7 = { ...o };
      delete v7.started;
      delete v7.waiting;
      return v7;
    });
    const realm = { ...old.realm };
    delete realm.foodBefore;
    expect(parse(JSON.stringify({ ...old, version: 7, realm: { ...realm, queue } }))).toBeNull();
    expect(parse(JSON.stringify({ ...old, version: 7 }))).toBeNull();
  });

  it('starts a new game from a version 6 save with Huts and a Huts level', () => {
    const old = saved();
    const buildings = { hut: 2, hutLevel: 1 };
    const v6 = { ...old, version: 6, realm: { ...old.realm, buildings } };
    expect(parse(JSON.stringify(v6))).toBeNull();
    expect(parse(JSON.stringify({ ...old, version: 6 }))).toBeNull();
  });

  it('starts a new game from a version 5 save with food, wood and iron stores', () => {
    const old = saved();
    const v5 = {
      ...old,
      version: 5,
      realm: { ...old.realm, stores: { food: 80, wood: 40, iron: 10 } },
    };
    expect(parse(JSON.stringify(v5))).toBeNull();
  });

  it('ignores unknown realm fields, and never loads them', () => {
    const realm = played();
    const save = saved(realm);
    Object.assign(save.realm, { soldiers: 3, traits: {}, gold: 5 });
    const loaded = parse(JSON.stringify(save))!;
    expect(loaded).toEqual(realm);
    for (const key of ['soldiers', 'traits', 'gold'])
      expect(Object.keys(loaded)).not.toContain(key);
    expect(Object.keys(loaded.stores)).toEqual([...RESOURCES]);
  });

  it.each([{ iron: 40 }, { food: 10 }, { weapons: 2 }])(
    'rejects a save with an extra store %j (§3)',
    (extra) => {
      const save = saved(played());
      Object.assign(save.realm.stores as object, extra);
      expect(parse(JSON.stringify(save))).toBeNull();
    },
  );

  it('restores a new realm exactly', () => {
    const realm = createRealm(0xffffffff);
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('plays on from a load exactly as without one', () => {
    const realm = played();
    const loaded = parse(serialize(realm))!;
    expect(advance(loaded, 3600).realm).toEqual(advance(realm, 3600).realm);
  });

  it('restores a realm with a full Chronicle', () => {
    const realm = advance(played(), 8 * 60 * 60).realm;
    expect(realm.chronicle).toHaveLength(CHRONICLE_MAX);
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('writes the version', () => {
    expect(saved().version).toBe(SAVE_VERSION);
  });

  it('writes no parked keys', () => {
    const { realm } = saved(createRealm(1));
    for (const key of ['soldiers', 'traits', 'slots', 'offers', 'trader'])
      expect(Object.keys(realm)).not.toContain(key);
    expect(Object.keys(realm.stores as object)).toEqual([...RESOURCES]);
    expect(Object.keys(realm.buildings as object).sort()).toEqual([
      'armory',
      'bakery',
      'barracks',
      'blacksmith',
      'brewery',
      'camp',
      'chapel',
      'fletcher',
      'hopFarm',
      'horsePasture',
      'house',
      'market',
      'mill',
      'mine',
      'orchard',
      'quarry',
      'stable',
      'tavern',
      'well',
      'wheatFarm',
    ]);
  });
});

describe('parse rejects bad saves', () => {
  it.each([
    ['no save', null],
    ['empty', ''],
    ['not JSON', '{realm:'],
    ['JSON null', 'null'],
    ['a number', '42'],
    ['an array', '[]'],
    ['a string', '"save"'],
    ['no realm', JSON.stringify({ version: SAVE_VERSION })],
    ['null realm', JSON.stringify({ version: SAVE_VERSION, realm: null })],
    ['array realm', JSON.stringify({ version: SAVE_VERSION, realm: [] })],
    ['no version', JSON.stringify({ realm: saved().realm })],
    ['a newer version', JSON.stringify({ version: SAVE_VERSION + 1, realm: saved().realm })],
    ['a string version', JSON.stringify({ version: String(SAVE_VERSION), realm: saved().realm })],
    ['deep nesting', '['.repeat(100_000) + ']'.repeat(100_000)],
  ])('%s', (_, save) => {
    expect(parse(save)).toBeNull();
  });

  it('rejects a store that JSON reads as Infinity', () => {
    const save = corrupt(['stores', 'grain'], 12345.5).replace('12345.5', '1e999');
    expect(JSON.parse(save).realm.stores.grain).toBe(Infinity);
    expect(parse(save)).toBeNull();
  });

  it('rejects an oversized save before parsing it', () => {
    const save = serialize(played());
    const padded = save.slice(0, -1) + ',"pad":"' + 'x'.repeat(SAVE_LIMITS.chars) + '"}';
    expect(JSON.parse(padded).pad).toBeDefined();
    expect(parse(padded)).toBeNull();
    expect(parse('9'.repeat(10_000_000))).toBeNull();
  });

  it.each([
    'seed',
    'name',
    'time',
    'year',
    'stores',
    'idle',
    'jobs',
    'growth',
    'hunger',
    'mood',
    'unrest',
    'sortBand',
    'buildings',
    'storehouse',
    'queue',
    'goals',
    'chronicle',
  ])('a missing %s', (key) => {
    expect(parse(without([key]))).toBeNull();
  });

  it.each([
    ['stores', 'grain'],
    ['stores', 'flour'],
    ['stores', 'wood'],
    ['stores', 'ore'],
    ['stores', 'tools'],
    ['jobs', 'builder'],
    ['jobs', 'miller'],
    ['jobs', 'miner'],
    ['jobs', 'smith'],
    ['buildings', 'mill'],
    ['buildings', 'mine'],
    ['buildings', 'blacksmith'],
    ['buildings', 'house'],
    ['buildings', 'wheatFarm'],
    ['buildings', 'camp'],
  ])('a missing %s %s', (...path) => {
    expect(parse(without(path))).toBeNull();
  });

  it.each([
    ['seed', -1],
    ['seed', 2 ** 32],
    ['seed', 1.5],
    ['seed', '1'],
    ['name', ''],
    ['name', 'hearthmoor'],
    ['name', 'Hearth‮moor'], // bidi override
    ['name', 'Hearth​moor'], // zero-width space
    ['name', 'Неarthmoor'], // Cyrillic look-alike
    ['name', '<img src=x onerror=alert(1)>'],
    ['name', 'A' + 'a'.repeat(SAVE_LIMITS.nameChars)],
    ['name', 42],
    ['time', -1],
    ['time', null],
    ['time', SAVE_LIMITS.time + 1],
    ['time', '600'],
    ['year', 1e9], // doesn't match the clock: would loop catching up years
    ['year', 0],
    ['stores', null],
    ['stores', [1, 2, 3, 4]],
    [['stores', 'grain'], -1],
    [['stores', 'ore'], true],
    [['stores', 'flour'], -1],
    [['stores', 'flour'], null],
    [['stores', 'flour'], '5'],
    [['stores', 'tools'], SAVE_LIMITS.amount * 10],
    [['stores', 'tools'], NaN], // reads back as null
    ['idle', -1],
    ['idle', 0.5],
    ['idle', SAVE_LIMITS.count * 10],
    // A site's state (§6): flags are booleans, a site not started has no work
    // done, and only one site is worked at a time.
    [['queue', 0, 'started'], 'yes'],
    [['queue', 0, 'started'], 1],
    [['queue', 0, 'waiting'], null],
    [['queue', 1, 'done'], 1],
    [['queue', 1, 'started'], true],
    [['queue', 0, 'waiting'], true], // a started site no longer waits
    ['foodBefore', -1],
    ['foodBefore', '100'],
    ['foodBefore', null],
    ['foodBefore', SAVE_LIMITS.amount * 4],
    [['jobs', 'farmer'], -2],
    [['jobs', 'miner'], null],
    ['growth', -0.1],
    ['hunger', 'lots'],
    // Mood is 0 to 100 (§7); the Angry departure bank is a bounded backlog.
    ['mood', -1],
    ['mood', 100.5],
    ['mood', '50'],
    ['mood', null],
    ['mood', true],
    ['mood', 1e308 * 10], // reads back as null
    ['unrest', -1],
    ['unrest', 9], // more than one departure banked
    ['unrest', '8'],
    ['unrest', null],
    // The band the job sort holds (§4) is one of the four, nothing else.
    ['sortBand', 'radiant'],
    ['sortBand', '__proto__'],
    ['sortBand', 'constructor'],
    ['sortBand', 'toString'],
    ['sortBand', 'Joyful'],
    ['sortBand', 'content\u{202e}'],
    ['sortBand', 'con\u{200b}tent'],
    ['sortBand', 'x'.repeat(100_000)],
    ['sortBand', 1],
    ['sortBand', null],
    ['sortBand', ['content']],
    ['sortBand', { content: true }],
    [['jobs', 'builder'], -1],
    [['jobs', 'builder'], '1'],
    [['buildings', 'house'], 2.5],
    ['buildings', { house: 3 }], // no Wheat farm or camp
    ['buildings', { house: 3, wheatFarm: 2, mill: 0 }], // no camp
    [
      'buildings',
      {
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
    ], // no House
    ['buildings', { house: 3, wheatFarm: 2, camp: 1, mill: 0, hut: 0 }], // a removed building
    // More workers than a workplace has places (§4): 2 Wheat farms hold 6, 1 camp 2, no Mine.
    [['jobs', 'farmer'], 7], // 6 is the most that loads
    [['jobs', 'woodcutter'], 3],
    [['jobs', 'miner'], 1], // no Mine stands
    [['jobs', 'smith'], 1], // no Blacksmith stands
    [['jobs', 'smith'], -1],
    [['jobs', 'smith'], 1.5],
    [['jobs', 'smith'], '1'],
    [['jobs', 'smith'], null],
    [['jobs', 'smith'], SAVE_LIMITS.count * 10], // reads back as null
    [['jobs', 'miller'], 1], // no Mill stands
    [['jobs', 'miller'], -1],
    [['jobs', 'miller'], 1.5],
    [['jobs', 'miller'], '1'],
    [['jobs', 'miller'], null],
    [['jobs', 'miller'], SAVE_LIMITS.count * 10], // reads back as null
    [['buildings', 'mill'], -1],
    [['buildings', 'mill'], 2.5],
    [['buildings', 'mill'], '1'],
    [['buildings', 'mill'], null],
    [['buildings', 'mill'], true],
    [['buildings', 'mill'], SAVE_LIMITS.count * 10], // reads back as null
    ['buildings', null],
    ['queue', {}],
    ['queue', null],
    [
      'queue',
      Array(QUEUE_MAX + 1).fill({
        building: 'house',
        count: 1,
        cost: { wood: 25 },
        work: 20,
        done: 0,
      }),
    ],
    ['queue', [null]],
    ['queue', [{ building: 'castle', count: 1, cost: {}, work: 20, done: 0 }]],
    ['queue', [{ building: '__proto__', count: 1, cost: {}, work: 20, done: 0 }]],
    ['queue', [{ building: 'toString', count: 1, cost: {}, work: 20, done: 0 }]],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: null,
          work: 20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: [25],
          work: 20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: { wood: -1 },
          work: 20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: { wood: '25' },
          work: 20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: { wood: SAVE_LIMITS.amount * 10 },
          work: 20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: 0,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: -20,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: null,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ], // Infinity reads back as null
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: SAVE_LIMITS.amount * 10,
          done: 0,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: 20,
          done: -1,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ],
    [
      'queue',
      [
        {
          building: 'house',
          count: 1,
          cost: {},
          work: 20,
          done: 21,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    ], // more done than needed
    ['queue', [{ building: 'house', count: 1, cost: {}, work: 20 }]],
    ['queue', [{ building: 'market', count: 1, cost: {}, work: 40, done: 0 }]], // a parked building
    ['queue', [{ building: 'barracks', count: 1, cost: {}, work: 40, done: 0 }]],
    ['storehouse', SAVE_LIMITS.storehouse + 1],
    ['storehouse', -1],
    ['goals', {}],
    ['goals', 'mill'],
    ['goals', ['sites']],
    ['goals', ['mill', 'mill']],
    ['goals', ['__proto__']],
    ['goals', ['constructor']],
    ['goals', ['people']], // an old milestone
    ['goals', ['storehouse']],
    ['goals', ['battles']],
    ['goals', [1]],
    ['goals', [null]],
    ['goals', ['Mill']],
    ['goals', ['mill\u200b']], // a zero-width character
    ['goals', ['mill', 'mine', 'mill']],
    ['goals', Array(11).fill('mill')], // longer than the goal list
    ['chronicle', {}],
    ['chronicle', Array(CHRONICLE_MAX + 1).fill({ year: 1, kind: 'events', text: 'x' })],
    [['chronicle', 0, 'year'], 1e6], // after the current year
    [['chronicle', 0, 'kind'], 'secrets'],
    [['chronicle', 0, 'text'], ''],
    [['chronicle', 0, 'text'], 'x'.repeat(SAVE_LIMITS.textChars + 1)],
    [['chronicle', 0, 'text'], 'Raided‮ by Fenmere.'],
    [['chronicle', 0, 'text'], 'line\nbreak'],
    [['chronicle', 0, 'text'], '<script>alert(1)</script>\u0000'],
    [['chronicle', 0, 'kind'], 'raids'], // removed kinds
    [['chronicle', 0, 'kind'], 'battles'],
    [['chronicle', 0, 'kind'], 'Commands'], // kinds are exact, lower case
    [['chronicle', 0, 'kind'], 'rivals'],
    [['chronicle', 0, 'kind'], 'traits'],
  ])('%j set to %j', (path, value) => {
    expect(parse(corrupt(Array.isArray(path) ? path : [path], value))).toBeNull();
  });
});

describe('building sites in a save (§6)', () => {
  it.each([[['queue', 0, 'started']], [['queue', 0, 'waiting']], [['foodBefore']]])(
    'rejects a save without %j',
    (path) => {
      expect(parse(without(path))).toBeNull();
    },
  );

  it('saves again after a second with every food store at the limit', () => {
    const save = saved();
    Object.assign(save.realm.stores as object, {
      grain: SAVE_LIMITS.amount,
      bread: SAVE_LIMITS.amount,
      apples: SAVE_LIMITS.amount,
      horses: 0,
    });
    const later = advance(parse(JSON.stringify(save))!, 1).realm;
    expect(parse(serialize(later))).toEqual(later);
    // Grain plus bread plus apples noted at the limit of all three stores still loads.
    save.realm.foodBefore = 3 * SAVE_LIMITS.amount;
    expect(parse(JSON.stringify(save))!.foodBefore).toBe(3 * SAVE_LIMITS.amount);
  });

  it('rejects a started level with a lower level of it queued ahead', () => {
    const level = {
      building: 'storehouse',
      count: 1,
      cost: {},
      work: 30,
      done: 0,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    const save = saved();
    save.realm.queue = [
      { ...level, started: false },
      { ...level, started: true },
    ];
    expect(parse(JSON.stringify(save))).toBeNull();
    save.realm.queue = [
      { ...level, started: true },
      { ...level, started: false },
    ];
    expect(parse(JSON.stringify(save))).not.toBeNull();
  });

  it('keeps a waiting site waiting, so its line is not written twice', () => {
    const save = saved();
    const queue = save.realm.queue as Record<string, unknown>[];
    queue[1] = { ...queue[1], waiting: true, by: 'command', share: 0, lift: 0 };
    expect(parse(JSON.stringify(save))!.queue[1]).toMatchObject({
      started: false,
      waiting: true,
      by: 'command',
      share: 0,
      lift: 0,
    });
  });
});

describe('workers in a save', () => {
  it('loads every workplace filled to its places (§4)', () => {
    const save = saved();
    Object.assign(save.realm.jobs as object, { farmer: 6, woodcutter: 2, miner: 0 });
    expect(parse(JSON.stringify(save))!.jobs).toMatchObject({ farmer: 6, woodcutter: 2 });
  });
});

describe('miners, smiths, the Mine and the Blacksmith in a save (§4, §5, §8)', () => {
  /** The played save with `mines` Mines and `miners` miners, `smithies` Blacksmiths and `smiths` smiths. */
  const withWorks = (mines: number, miners: number, smithies: number, smiths: number) => {
    const save = saved();
    Object.assign(save.realm.buildings as object, { mine: mines, blacksmith: smithies });
    Object.assign(save.realm.jobs as object, { miner: miners, smith: smiths });
    return JSON.stringify(save);
  };

  it('loads miners up to 3 per Mine and smiths up to 1 per Blacksmith', () => {
    const loaded = parse(withWorks(2, 6, 3, 3))!;
    expect(loaded.buildings).toMatchObject({
      mine: 2,
      blacksmith: 3,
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
    expect(loaded.jobs).toMatchObject({ miner: 6, smith: 3 });
    expect(parse(serialize(loaded))).toEqual(loaded);
  });

  it('rejects more miners or smiths than the places hold', () => {
    expect(parse(withWorks(2, 7, 0, 0))).toBeNull();
    expect(parse(withWorks(0, 1, 0, 0))).toBeNull();
    expect(parse(withWorks(1, 0, 3, 4))).toBeNull();
    expect(parse(withWorks(1, 0, 0, 1))).toBeNull();
  });

  it.each([
    ['a string', '1'],
    ['a fraction', 1.5],
    ['negative', -1],
    ['null', null],
    ['Infinity, which reads back as null', Infinity],
    ['an object', {}],
  ])('rejects a Mine or Blacksmith count that is %s', (_, value) => {
    for (const key of ['mine', 'blacksmith'])
      expect(parse(corrupt(['buildings', key], value))).toBeNull();
  });

  it('loads a Mine, a Blacksmith and their petitions, and the tools in store', () => {
    const base = parse(withWorks(1, 3, 1, 1))!;
    const petitions = [
      { building: 'mine' as const, backers: 2, timer: 1, waited: 0 },
      { building: 'blacksmith' as const, backers: 1, timer: 3, waited: 0 },
    ];
    const loaded: Realm = { ...base, petitions, stores: { ...base.stores, tools: 7.5 } };
    expect(parse(serialize(loaded))).toEqual(loaded);
    const queued = order({ ...base, stores: { ...base.stores, wood: 500, ore: 50 } }, 'blacksmith');
    expect(parse(serialize(queued))).toEqual(queued);
  });

  it('rejects an unknown key beside the new buildings and jobs', () => {
    for (const field of ['buildings', 'jobs']) {
      const save = saved();
      (save.realm[field] as Record<string, unknown>).distillery = 1;
      expect(parse(JSON.stringify(save))).toBeNull();
    }
  });

  it('keeps a huge Mine and miner count from breaking the first step', () => {
    const big = SAVE_LIMITS.count;
    const next = tick(parse(withWorks(big, big, big, big))!, 0.25);
    for (const k of Object.keys(next.stores) as (keyof typeof next.stores)[])
      expect(Number.isFinite(next.stores[k])).toBe(true);
  });
});

describe('millers and Mills in a save (§4, §5)', () => {
  /** The played save with `mills` Mills and `millers` millers. */
  const withMills = (mills: number, millers: number) => {
    const save = saved();
    Object.assign(save.realm.buildings as object, { mill: mills });
    Object.assign(save.realm.jobs as object, { miller: millers });
    return JSON.stringify(save);
  };

  it('loads millers up to 2 per Mill', () => {
    const loaded = parse(withMills(2, 4))!;
    expect(loaded.buildings.mill).toBe(2);
    expect(loaded.jobs.miller).toBe(4);
    expect(parse(serialize(loaded))).toEqual(loaded);
  });

  it('rejects more millers than the Mills have places for', () => {
    expect(parse(withMills(2, 5))).toBeNull();
    expect(parse(withMills(0, 1))).toBeNull();
  });

  it('loads a Mill in the queue, and a Mill petition', () => {
    const save = saved();
    const realm = parse(JSON.stringify(save))!;
    const queued = order(realm, 'mill');
    expect(queued.queue.map((o) => o.building)).toContain('mill');
    expect(parse(serialize(queued))).toEqual(queued);
    const petitioned = {
      ...realm,
      petitions: [{ building: 'mill' as const, backers: 3, timer: 1, waited: 0 }],
    };
    expect(parse(serialize(petitioned))).toEqual(petitioned);
  });

  it('keeps a huge Mill and miller count from breaking the first step', () => {
    const big = SAVE_LIMITS.count;
    const loaded = parse(withMills(big, big))!;
    const next = tick(loaded, 0.25);
    for (const k of Object.keys(next.stores) as (keyof typeof next.stores)[])
      expect(Number.isFinite(next.stores[k])).toBe(true);
  });

  it('ignores a miller count inherited from a polluted Object.prototype', () => {
    const save = without(['jobs', 'miller']);
    const proto = Object.prototype as Record<string, unknown>;
    proto.miller = 0;
    try {
      expect(parse(save)).toBeNull();
    } finally {
      delete proto.miller;
    }
  });

  it('refuses a save of the version before Mills', () => {
    const save = saved();
    // Version 10 is the one before Mills; the previous version (13) has its own test below.
    save.version = 10;
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it('starts a new game from a version 13 save, which has milestones, not goals', () => {
    const save = saved();
    const rest = { ...save.realm };
    delete rest.goals;
    const v13 = { ...save, version: 13, realm: { ...rest, milestones: ['storehouse'] } };
    expect(parse(JSON.stringify(v13))).toBeNull();
    // The same realm under the current version still needs its goals.
    expect(parse(JSON.stringify({ ...v13, version: SAVE_VERSION }))).toBeNull();
  });

  it('starts a new game from a version 17 save, which names the Wheat farm "farm"', () => {
    const save = saved();
    const { wheatFarm, ...rest } = save.realm.buildings as Record<string, number>;
    const v17 = {
      ...save,
      version: 17,
      realm: { ...save.realm, buildings: { ...rest, farm: wheatFarm } },
    };
    expect(parse(JSON.stringify(v17))).toBeNull();
    // The old id under the current version is no building: the save is refused, not guessed at.
    expect(parse(JSON.stringify({ ...v17, version: SAVE_VERSION }))).toBeNull();
  });

  it('refuses a queued site or a cool-off under the old "farm" id', () => {
    const save = saved();
    const site = {
      building: 'farm',
      count: 1,
      cost: { wood: 30 },
      work: 20,
      done: 0,
      started: false,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    expect(parse(JSON.stringify({ ...save, realm: { ...save.realm, queue: [site] } }))).toBeNull();
    const refusedUntil = { ...(save.realm.refusedUntil as object), farm: 0 };
    expect(parse(JSON.stringify({ ...save, realm: { ...save.realm, refusedUntil } }))).toBeNull();
  });

  it('round-trips the goals reached, in the order reached', () => {
    const realm: Realm = { ...played(), goals: ['tavern', 'people20', 'mill'] };
    expect(parse(serialize(realm))?.goals).toEqual(['tavern', 'people20', 'mill']);
  });
});

describe('construction queue in a save', () => {
  const withQueue = (fields: Record<string, unknown>) => {
    const save = saved();
    Object.assign(save.realm, fields);
    return JSON.stringify(save);
  };
  const storehouseOrder = {
    building: 'storehouse',
    count: 1,
    cost: {},
    work: 30,
    done: 0,
    started: true,
    waiting: false,
    by: 'command',
    share: 0,
    lift: 0,
  };

  it('keeps Storehouse level plus queued levels within the save limit', () => {
    const at = { storehouse: SAVE_LIMITS.storehouse, queue: [] };
    expect(parse(withQueue(at))).not.toBeNull();
    expect(parse(withQueue({ ...at, queue: [storehouseOrder] }))).toBeNull();
  });

  it('loads an empty queue and a cost with resources left out', () => {
    expect(parse(withQueue({ queue: [] }))!.queue).toEqual([]);
    const free = {
      building: 'house',
      count: 1,
      cost: {},
      work: 20,
      done: 20,
      started: true,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    expect(parse(withQueue({ queue: [free] }))!.queue).toEqual([free]);
  });

  it('does not copy __proto__ or unknown keys from an order or its cost', () => {
    const order = JSON.parse(
      '{"__proto__":{"polluted":true},"extra":1,"building":"house","count":1,' +
        '"cost":{"__proto__":{"polluted":true},"wood":25,"iron":3},"work":20,"done":5,"started":true,"waiting":false,' +
        '"by":"command","share":0,"lift":0}',
    );
    const loaded = parse(withQueue({ queue: [order] }))!;
    expect(loaded.queue).toEqual([
      {
        building: 'house',
        count: 1,
        cost: { wood: 25 },
        work: 20,
        done: 5,
        started: true,
        waiting: false,
        by: 'command',
        share: 0,
        lift: 0,
      },
    ]);
    expect(Object.getPrototypeOf(loaded.queue[0])).toBe(Object.prototype);
    expect(Object.getPrototypeOf(loaded.queue[0]!.cost)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refunds a hostile order cost only up to the store cap', () => {
    const huge = {
      building: 'house',
      count: 1,
      cost: { wood: SAVE_LIMITS.amount },
      work: 20,
      done: 0,
      started: true,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    const realm = parse(withQueue({ queue: [huge] }))!;
    const cancelled = cancelOrder(realm, 0);
    expect(cancelled.stores.wood).toBe(Math.max(realm.stores.wood, storeCaps(realm).wood));
    expect(cancelled.queue).toEqual([]);
  });

  it('accepts the smallest positive build work and finishes it at once', () => {
    const tiny = {
      building: 'house',
      count: 1,
      cost: {},
      work: Number.MIN_VALUE,
      done: 0,
      started: true,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    const realm = parse(withQueue({ queue: [tiny] }))!;
    expect(realm.queue).toEqual([tiny]);
    expect(tick({ ...realm, jobs: { ...realm.jobs, builder: 1 } }, 0.25).queue).toEqual([]);
  });

  it('shows a huge loaded queue without throwing', () => {
    const big = {
      building: 'house',
      count: 1,
      cost: {},
      work: SAVE_LIMITS.amount,
      done: 0,
      started: false,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    const realm = parse(withQueue({ queue: Array(QUEUE_MAX).fill(big) }))!;
    const view = queueView({ ...realm, jobs: { ...realm.jobs, builder: 1 } });
    expect(view).toHaveLength(QUEUE_MAX);
    for (const o of view) expect(o.secondsLeft === null || o.secondsLeft >= 0).toBe(true);
  });

  it('ticks a full queue with builders at the count limit quickly', () => {
    const big = {
      building: 'house',
      count: 1,
      cost: {},
      work: SAVE_LIMITS.amount,
      done: 0,
      started: false,
      waiting: false,
      by: 'command',
      share: 0,
      lift: 0,
    };
    const save = saved();
    Object.assign(save.realm, {
      queue: Array(QUEUE_MAX).fill(big),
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
        builder: SAVE_LIMITS.count,
        fletcher: 0,
        armourer: 0,
      },
    });
    const realm = parse(JSON.stringify(save))!;
    const start = performance.now();
    const next = tick(realm, 0.25);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(next.queue.length).toBeLessThanOrEqual(QUEUE_MAX);
    expect(parse(serialize(next))).toEqual(next);
  });
});

describe('levels and build counts in a save', () => {
  it('plays a save with every count and level at its limit without freezing', () => {
    const most = SAVE_LIMITS.count;
    const loaded = parse(
      withQueue([], {
        house: most,
        wheatFarm: most,
        camp: most,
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
      }),
    )!;
    expect(loaded).not.toBeNull();
    const later = advance(loaded, 600).realm;
    expect(Object.values(later.stores).every(Number.isFinite)).toBe(true);
    expect(parse(serialize(later))).toEqual(later);
  });

  const orderAt = (fields: Record<string, unknown>) => ({
    building: 'house',
    count: 1,
    cost: { wood: 25 },
    work: 20,
    done: 0,
    started: true,
    waiting: false,
    by: 'command',
    share: 0,
    lift: 0,
    ...fields,
  });
  const withQueue = (queue: unknown[], buildings: Record<string, unknown> = {}) => {
    const save = saved();
    Object.assign(save.realm.buildings as object, buildings);
    save.realm.queue = queue;
    return JSON.stringify(save);
  };

  it('restores a level and a count order exactly', () => {
    const base = played();
    const realm: Realm = {
      ...base,
      storehouse: 2,
      queue: [
        {
          building: 'house',
          count: 3,
          cost: { wood: 75 },
          work: 60,
          done: 10,
          started: true,
          waiting: false,
          by: 'command',
          share: 0,
          lift: 0,
        },
      ],
    };
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it.each([1, 3, 10])('accepts a House order of %i', (count) => {
    expect(parse(withQueue([orderAt({ count })]))!.queue[0]!.count).toBe(count);
  });

  it.each([
    ['0', 0],
    ['11', 11],
    ['1.5', 1.5],
    ['negative', -1],
    ['a string', '3'],
    ['null', null],
    ['an array', [3]],
  ])('rejects a House order with count %s', (_, count) => {
    expect(played().queue[0]!.building).toBe('house');
    expect(parse(corrupt(['queue', 0, 'count'], count))).toBeNull();
  });

  it('rejects a missing count, and one JSON reads as Infinity', () => {
    expect(parse(without(['queue', 0, 'count']))).toBeNull();
    const save = corrupt(['queue', 0, 'count'], 12345.5).replace('12345.5', '1e999');
    expect(JSON.parse(save).realm.queue[0].count).toBe(Infinity);
    expect(parse(save)).toBeNull();
  });

  it.each(['storehouse'])(
    'rejects a count of 2 on a %s order, which is always one level',
    (building) => {
      const order = orderAt({ building, cost: {} });
      expect(parse(withQueue([order]))).not.toBeNull();
      expect(parse(withQueue([{ ...order, count: 2 }]))).toBeNull();
    },
  );

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])(
    'rejects %s as the building of a count order',
    (building) => {
      expect(parse(withQueue([orderAt({ building, count: 3 })]))).toBeNull();
    },
  );

  it('does not pollute from a __proto__ key carrying a count', () => {
    const text = withQueue([orderAt({ count: 3 })]).replace(
      '"building":"house"',
      '"__proto__":{"count":9,"polluted":true},"building":"house"',
    );
    const loaded = parse(text)!;
    expect(loaded.queue[0]!.count).toBe(3);
    expect(Object.getPrototypeOf(loaded.queue[0])).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refunds a loaded count order whole on cancel, up to the cap', () => {
    const realm = parse(withQueue([orderAt({ count: 4, cost: { wood: 100 } })]))!;
    const rich: Realm = { ...realm, storehouse: 3, stores: { ...realm.stores, wood: 0 } };
    const cancelled = cancelOrder(rich, 0);
    expect(cancelled.stores.wood).toBe(100);
    expect(cancelled.queue).toEqual([]);
  });

  it('finishes a loaded count order by its count', () => {
    const realm = parse(withQueue([orderAt({ count: 5, work: 1 })], { house: 2 }))!;
    // Content, so one builder does 1 work a second (§7).
    const next = tick({ ...realm, mood: 60, jobs: { ...realm.jobs, builder: 1 } }, 1);
    expect(next.buildings.house).toBe(7);
    expect(next.queue).toEqual([]);
  });
});

describe('parse against prototype pollution', () => {
  it('does not copy __proto__, constructor or unknown keys', () => {
    const realm = played();
    const save = serialize(realm).replace(
      '"realm":{',
      '"realm":{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"extra":1,',
    );
    const loaded = parse(save)!;
    expect(loaded).toEqual(realm);
    expect(Object.getPrototypeOf(loaded)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(loaded.stores)).toBe(Object.prototype);
    expect(Object.keys(loaded)).not.toContain('extra');
    expect(Object.keys(loaded.stores)).toEqual([...RESOURCES]);
    // A key the stores don't have, __proto__ included, rejects the whole save.
    const stores = save.replace('"stores":{', '"stores":{"__proto__":{"polluted":true},');
    expect(stores).not.toBe(save);
    expect(parse(stores)).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects __proto__ keys in jobs or buildings', () => {
    for (const field of ['jobs', 'buildings']) {
      const save = saved();
      const realm = save.realm as Record<string, unknown>;
      const json = JSON.stringify(realm[field]).replace('{', '{"__proto__":{"polluted":true},');
      realm[field] = JSON.parse(json);
      expect(parse(JSON.stringify(save))).toBeNull();
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('does not copy __proto__ keys from Chronicle entries', () => {
    const save = saved();
    const realm = save.realm as Record<string, unknown>;
    const chronicle = JSON.stringify(realm.chronicle).replace(
      '[{',
      '[{"__proto__":{"polluted":true},',
    );
    realm.chronicle = JSON.parse(chronicle);
    const loaded = parse(JSON.stringify(save))!;
    expect(loaded).not.toBeNull();
    expect(Object.getPrototypeOf(loaded.chronicle[0])).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('ignores fields inherited from a polluted Object.prototype', () => {
    const save = without(['idle']);
    const proto = Object.prototype as Record<string, unknown>;
    proto.idle = 5;
    try {
      expect(parse(save)).toBeNull();
    } finally {
      delete proto.idle;
    }
  });
});

describe('save timestamp', () => {
  it('round-trips savedAt', () => {
    const realm = played();
    expect(parseSave(serialize(realm, 1_800_000_000_123))).toEqual({
      realm,
      savedAt: 1_800_000_000_123,
    });
    expect(parseSave(serialize(realm, 0))!.savedAt).toBe(0);
  });

  it('loads a save without a stamp with savedAt null', () => {
    const realm = played();
    expect(parseSave(serialize(realm))).toEqual({ realm, savedAt: null });
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past the last Date', 8.64e15 + 1],
    ['huge', 1e300],
    ['a string', '1800000000000'],
    ['null', null],
    ['an object', { valueOf: 1 }],
    ['an array', [1]],
    ['true', true],
  ])('rejects a %s savedAt', (_, savedAt) => {
    const save = JSON.stringify({ version: SAVE_VERSION, savedAt, realm: saved().realm });
    expect(parseSave(save)).toBeNull();
    expect(parse(save)).toBeNull();
  });

  it('rejects a savedAt JSON reads as Infinity', () => {
    const save = serialize(played(), 123456789).replace('123456789', '1e999');
    expect(parseSave(save)).toBeNull();
  });

  it('ignores a savedAt inherited from a polluted prototype', () => {
    const save = `{"__proto__":{"savedAt":5},"version":${SAVE_VERSION},"realm":${JSON.stringify(saved().realm)}}`;
    const loaded = parseSave(save)!;
    expect(loaded.savedAt).toBeNull();
    expect(({} as Record<string, unknown>).savedAt).toBeUndefined();
  });
});

describe('a loaded realm runs', () => {
  /** Ticks played() loaded with `fields` and returns the change in idle peasants. */
  function tickLoaded(fields: Record<string, unknown>) {
    const save = saved();
    Object.assign(save.realm, fields);
    const realm = parse(JSON.stringify(save))!;
    expect(realm).not.toBeNull();
    const start = performance.now();
    const next = tick(realm, 0.25);
    expect(performance.now() - start).toBeLessThan(1000);
    return { idle: next.idle - realm.idle };
  }

  it('works off a starving backlog at the limit quickly', () => {
    const fed = {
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
    const { idle } = tickLoaded({
      stores: fed,
      idle: SAVE_LIMITS.count,
      hunger: SAVE_LIMITS.backlog,
    });
    expect(-idle).toBeLessThanOrEqual(SAVE_LIMITS.backlog / 4 + 1);
  });

  it('works off a growth backlog at the limit quickly', () => {
    const buildings = { ...createRealm(1).buildings, house: SAVE_LIMITS.count };
    const { idle } = tickLoaded({ buildings, growth: SAVE_LIMITS.backlog });
    expect(idle).toBeLessThanOrEqual(SAVE_LIMITS.backlog / 4 + 1);
  });

  it('ticks a realm at the clock and Storehouse limits', () => {
    const year = 1 + Math.floor(SAVE_LIMITS.time / 8);
    tickLoaded({ time: SAVE_LIMITS.time, year, storehouse: SAVE_LIMITS.storehouse });
  });

  it('loads at most one Angry departure banked (§7)', () => {
    const save = saved();
    Object.assign(save.realm, { mood: 0, unrest: 8 });
    const loaded = parse(JSON.stringify(save))!;
    // The one banked departure leaves at the next step; no more.
    expect(population(loaded) - population(tick(loaded, 0.25))).toBe(1);
    expect(parse(corrupt(['unrest'], 8.01))).toBeNull();
    expect(parse(corrupt(['unrest'], 1e9))).toBeNull();
  });

  it.each(['growth', 'hunger'])('rejects a %s backlog past the limit', (key) => {
    expect(parse(corrupt([key], SAVE_LIMITS.backlog + 1))).toBeNull();
    expect(parse(corrupt([key], 1e9))).toBeNull();
  });
});

describe('late game', () => {
  it('keeps a very old realm saving after 8 hours away', () => {
    const save = saved();
    Object.assign(save.realm, { time: 25_000 * 8, year: 25_001 });
    const old = parse(JSON.stringify(save))!;
    expect(old).not.toBeNull();
    const later = advance(old, 8 * 60 * 60).realm;
    expect(parse(serialize(later))).toEqual(later);
  });
});

describe('petitions in a save (§8)', () => {
  /** A played realm with one open petition, a granted petition's site in the queue, a cool-off and a store at its cap. */
  function petitioned(): Realm {
    const base = played();
    const asked = { building: 'storehouse' as const, backers: 3, timer: 2, waited: 0 };
    const open: Realm = {
      ...base,
      // Storehouse level 2 needs a Mine (§5).
      buildings: { ...base.buildings, mine: 1 },
      petitions: [asked],
      stores: { ...base.stores, wood: 150 },
      atCap: { ...base.atCap, wood: 5 },
    };
    // A site from a granted petition sits in the queue; the open petition is another one asked later.
    const sited = grant(open, 'storehouse');
    return {
      ...sited,
      petitions: [asked],
      refusedUntil: { ...sited.refusedUntil, house: sited.time + 17.5 },
    };
  }

  /** The save of petitioned() with `fields` of its realm replaced. */
  const withFields = (fields: Record<string, unknown>) => {
    const save = saved(petitioned());
    Object.assign(save.realm, fields);
    return JSON.stringify(save);
  };
  const people = population(petitioned());
  const open = { building: 'storehouse', backers: 3, timer: 2, waited: 0 };
  const site = () => saved(petitioned()).realm.queue as Record<string, unknown>[];

  it("restores petitions, the cool-offs, the at-cap counts and a granted petition's site exactly", () => {
    const realm = petitioned();
    expect(realm.petitions).toHaveLength(1);
    expect(realm.queue.some((o) => o.by === 'petition' && o.lift > 0 && o.share > 0)).toBe(true);
    expect(realm.refusedUntil.house).toBeGreaterThan(0);
    expect(parse(serialize(realm))).toEqual(realm);
  });

  it('plays on the same after a load', () => {
    const realm = petitioned();
    expect(advance(parse(serialize(realm))!, 30)).toEqual(advance(realm, 30));
  });

  it.each([
    [['petitions']],
    [['refusedUntil']],
    [['atCap']],
    [['refusedUntil', 'house']],
    [['refusedUntil', 'storehouse']],
    [['refusedUntil', 'mill']],
    [['refusedUntil', 'mine']],
    [['refusedUntil', 'blacksmith']],
    [['refusedUntil', 'tavern']],
    [['lowMood']],
    [['jobs', 'keeper']],
    [['buildings', 'tavern']],
    [['atCap', 'wood']],
    [['petitions', 0, 'building']],
    [['petitions', 0, 'backers']],
    [['petitions', 0, 'timer']],
    [['petitions', 0, 'waited']],
  ])('rejects a save without %j', (path) => {
    const save = saved(petitioned());
    let at: Record<string | number, unknown> = save.realm;
    for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
    delete at[path.at(-1)!];
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it.each(['by', 'share', 'lift'])('rejects a site without its %s', (key) => {
    const save = saved(petitioned());
    delete (save.realm.queue as Record<string, unknown>[])[0]![key];
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it.each([
    ['a string', 'storehouse'],
    ['an object', {}],
    ['null', null],
    ['a number', 1],
    ['an entry that is a string', ['storehouse']],
    ['an entry that is null', [null]],
    ['an entry that is an array', [[]]],
    ['two petitions for one building', [open, open]],
    ['a building that has no petition yet', [{ ...open, building: 'house' }]],
    ['an unknown building', [{ ...open, building: 'castle' }]],
    ['__proto__ for a building', [{ ...open, building: '__proto__' }]],
    ['toString for a building', [{ ...open, building: 'toString' }]],
    ['no backers', [{ ...open, backers: 0 }]],
    ['negative backers', [{ ...open, backers: -1 }]],
    ['fractional backers', [{ ...open, backers: 1.5 }]],
    ['string backers', [{ ...open, backers: '3' }]],
    ['null backers', [{ ...open, backers: null }]],
    ['more backers than any realm holds', [{ ...open, backers: 1e301 }]],
    ['a negative timer', [{ ...open, timer: -1 }]],
    ['a timer of a whole backer step', [{ ...open, timer: PETITION.backerEvery }]],
    ['a fractional timer', [{ ...open, timer: 1.5 }]],
    ['a string timer', [{ ...open, timer: '1' }]],
    ['a negative wait', [{ ...open, waited: -1 }]],
    ['a fractional wait', [{ ...open, waited: 0.5 }]],
    ['a string wait', [{ ...open, waited: '1' }]],
    ['NaN for a wait (saved as null)', [{ ...open, waited: null }]],
    ['a wait that has reached a strike', [{ ...open, waited: DEMAND.strikeAfter }]],
    ['an absurd wait', [{ ...open, waited: 1e301 }]],
    ['a flood of petitions', Array.from({ length: 10_000 }, () => open)],
  ])('rejects petitions that are %s', (_, petitions) => {
    expect(parse(withFields({ petitions }))).toBeNull();
  });

  it('accepts every backer in the realm, and more, which the next second trims', () => {
    // People can leave between two once-a-second checks, so a save can hold more backers than people.
    const all = parse(withFields({ petitions: [{ ...open, backers: people }] }))!;
    expect(all.petitions[0]!.backers).toBe(people);
    const over = parse(withFields({ petitions: [{ ...open, backers: people + 5 }] }))!;
    expect(petitionView(over)[0]!.backers).toBe(people);
    const later = advance(over, 1).realm;
    expect(later.petitions[0]!.backers).toBeLessThanOrEqual(population(later));
  });

  it('does not copy __proto__ or unknown keys from a petition', () => {
    const entry = JSON.parse(
      '{"__proto__":{"polluted":true},"extra":1,"building":"storehouse","backers":3,"timer":2,"waited":0}',
    );
    const loaded = parse(withFields({ petitions: [entry] }))!;
    expect(loaded.petitions).toEqual([open]);
    expect(Object.getPrototypeOf(loaded.petitions[0])).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  /** Every building a cool-off is kept for: the petitionable ones and the Storehouse, and the ones no petition asks for yet. */
  const COOL_OFFS = [
    'house',
    'wheatFarm',
    'camp',
    'mill',
    'mine',
    'blacksmith',
    'storehouse',
  ] as const;

  const until = (key: string, value: unknown) => {
    const save = saved(petitioned());
    (save.realm.refusedUntil as Record<string, unknown>)[key] = value;
    return JSON.stringify(save);
  };

  it.each([
    ['negative', -1],
    ['a string', '5'],
    ['null', null],
    ['an object', {}],
    ['more than 5 years from now', 1e6],
    ['past any real time', 1e300],
  ])('rejects a cool-off that is %s', (_, value) => {
    for (const key of COOL_OFFS) expect(parse(until(key, value))).toBeNull();
  });

  it.each(COOL_OFFS)('rejects a %s cool-off that JSON reads as Infinity', (key) => {
    const save = until(key, 12345.5).replace('12345.5', '1e999');
    expect(JSON.parse(save).realm.refusedUntil[key]).toBe(Infinity);
    expect(parse(save)).toBeNull();
  });

  it.each(COOL_OFFS)('accepts a %s cool-off ending exactly 5 years from now, and none', (key) => {
    const realm = petitioned();
    const end = realm.time + PETITION.coolOff;
    expect(parse(until(key, end))!.refusedUntil[key]).toBe(end);
    expect(parse(until(key, 0))!.refusedUntil[key]).toBe(0);
  });

  it('rejects an unknown or __proto__ key in the cool-offs', () => {
    for (const key of ['castle', 'constructor']) {
      const save = saved(petitioned());
      (save.realm.refusedUntil as Record<string, unknown>)[key] = 0;
      expect(parse(JSON.stringify(save))).toBeNull();
    }
    const raw = serialize(petitioned()).replace(
      '"refusedUntil":{',
      '"refusedUntil":{"__proto__":{"polluted":true},',
    );
    expect(parse(raw)).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  const counted = (key: string, value: unknown) => {
    const save = saved(petitioned());
    (save.realm.atCap as Record<string, unknown>)[key] = value;
    return JSON.stringify(save);
  };

  it.each([
    ['negative', -1],
    ['more than a year', YEAR_SECONDS + 1],
    ['fractional', 2.5],
    ['a string', '3'],
    ['null', null],
    ['huge', 1e300],
  ])('rejects an at-cap count that is %s', (_, value) => {
    expect(parse(counted('wood', value))).toBeNull();
  });

  it('accepts an at-cap count of 0 and of a whole year, and rejects a key that is not a store', () => {
    expect(parse(counted('wood', 0))!.atCap.wood).toBe(0);
    expect(parse(counted('wood', YEAR_SECONDS))!.atCap.wood).toBe(YEAR_SECONDS);
    expect(parse(counted('iron', 1))).toBeNull();
    const raw = serialize(petitioned()).replace(
      '"atCap":{',
      '"atCap":{"__proto__":{"polluted":true},',
    );
    expect(parse(raw)).toBeNull();
  });

  const siteWith = (fields: Record<string, unknown>) => {
    const save = saved(petitioned());
    // The site a grant queued, which sits behind the commands.
    const queue = save.realm.queue as Record<string, unknown>[];
    Object.assign(
      queue.find((o) => o.by === 'petition')!,
      fields,
    );
    return JSON.stringify(save);
  };

  it.each([
    ['an unknown requester', { by: 'lord' }],
    ['__proto__ as requester', { by: '__proto__' }],
    ['a number as requester', { by: 1 }],
    ['null as requester', { by: null }],
    ['a share below 0', { share: -0.1 }],
    ['a share above 1', { share: 1.1 }],
    ['a string share', { share: '0.2' }],
    ['a null share', { share: null }],
    ['a negative lift', { lift: -1 }],
    ['a lift above 10', { lift: 10.5 }],
    ['a string lift', { lift: '1' }],
    ['a lift over 10 × its share', { share: 0.1, lift: 2 }],
    ['a petition site with no share', { share: 0, lift: 0 }],
  ])('rejects a petition site with %s', (_, fields) => {
    expect(parse(siteWith(fields))).toBeNull();
  });

  it.each([
    ['a command', 'command'],
    ['a site the people planned', 'people'],
  ])('rejects %s that carries a share or a lift', (_, by) => {
    expect(parse(siteWith({ by, share: 0.2, lift: 0 }))).toBeNull();
    expect(parse(siteWith({ by, share: 0, lift: 1 }))).toBeNull();
    expect(parse(siteWith({ by, share: 0, lift: 0 }))).not.toBeNull();
  });

  it('accepts a petition site whose lift was cut short by mood at 100', () => {
    expect(parse(siteWith({ by: 'petition', share: 0.5, lift: 0 }))).not.toBeNull();
    expect(parse(siteWith({ by: 'petition', share: 0.5, lift: 5 }))).not.toBeNull();
  });

  it("keeps a granted site's share and lift through a load", () => {
    const realm = petitioned();
    const loaded = parse(serialize(realm))!;
    expect(loaded.queue.find((o) => o.by === 'petition')).toEqual(
      realm.queue.find((o) => o.by === 'petition'),
    );
    expect(site().some((o) => o.by === 'petition')).toBe(true);
  });

  it('rejects a save of the version before petitions', () => {
    const save = saved(petitioned());
    expect(parse(JSON.stringify({ ...save, version: SAVE_VERSION - 1 }))).toBeNull();
  });
});

describe('Tavern keepers, the Tavern and the low-mood count in a save (§4, §5, §8)', () => {
  /** The played save with `taverns` Taverns and `keepers` keepers. */
  const withTaverns = (taverns: unknown, keepers: unknown) => {
    const save = saved();
    Object.assign(save.realm.buildings as object, { tavern: taverns });
    Object.assign(save.realm.jobs as object, { keeper: keepers });
    return JSON.stringify(save);
  };

  it('loads keepers up to 1 per Tavern', () => {
    const loaded = parse(withTaverns(3, 3))!;
    expect(loaded.buildings.tavern).toBe(3);
    expect(loaded.jobs.keeper).toBe(3);
    expect(parse(serialize(loaded))).toEqual(loaded);
    expect(parse(withTaverns(3, 0))).not.toBeNull();
  });

  it('rejects more keepers than Taverns hold places for', () => {
    expect(parse(withTaverns(0, 1))).toBeNull();
    expect(parse(withTaverns(2, 3))).toBeNull();
  });

  it.each([
    ['a string', '1'],
    ['a fraction', 1.5],
    ['negative', -1],
    ['null', null],
    ['Infinity, which reads back as null', Infinity],
    ['an object', {}],
    ['an array', [1]],
    ['a boolean', true],
    ['beyond the count limit', 1e301],
  ])('rejects a Tavern or keeper count that is %s', (_, value) => {
    expect(parse(corrupt(['buildings', 'tavern'], value))).toBeNull();
    expect(parse(corrupt(['jobs', 'keeper'], value))).toBeNull();
  });

  it('loads a Tavern petition and a Tavern site, and the Tavern cool-off', () => {
    const base = parse(withTaverns(1, 1))!;
    const petitions = [{ building: 'tavern' as const, backers: 4, timer: 2, waited: 0 }];
    const loaded: Realm = {
      ...base,
      petitions,
      lowMood: 5,
      refusedUntil: { ...base.refusedUntil, tavern: base.time + PETITION.coolOff },
    };
    expect(parse(serialize(loaded))).toEqual(loaded);
    const queued = order({ ...base, stores: { ...base.stores, wood: 500 } }, 'tavern');
    expect(queued.queue.map((o) => o.building)).toContain('tavern');
    expect(parse(serialize(queued))).toEqual(queued);
  });

  it.each([
    ['negative', -1],
    ['more than a year', YEAR_SECONDS + 1],
    ['fractional', 2.5],
    ['a string', '3'],
    ['null', null],
    ['an object', {}],
    ['a boolean', true],
    ['huge', 1e300],
  ])('rejects a low-mood count that is %s', (_, value) => {
    expect(parse(corrupt(['lowMood'], value))).toBeNull();
  });

  it('accepts a low-mood count of 0 and of a whole year', () => {
    expect(parse(corrupt(['lowMood'], 0))!.lowMood).toBe(0);
    expect(parse(corrupt(['lowMood'], YEAR_SECONDS))!.lowMood).toBe(YEAR_SECONDS);
  });

  it('rejects a Tavern cool-off that is negative, non-finite or past 5 years from now', () => {
    const time = saved().realm.time as number;
    for (const bad of [-1, null, '5', {}, time + PETITION.coolOff + 1, 1e300])
      expect(parse(corrupt(['refusedUntil', 'tavern'], bad))).toBeNull();
    expect(parse(corrupt(['refusedUntil', 'tavern'], time + PETITION.coolOff))).not.toBeNull();
  });

  it('does not copy __proto__ or unknown keys beside the Tavern fields', () => {
    for (const field of ['buildings', 'jobs', 'refusedUntil']) {
      const save = saved();
      const realm = save.realm as Record<string, unknown>;
      const json = JSON.stringify(realm[field]).replace('{', '{"__proto__":{"polluted":true},');
      realm[field] = JSON.parse(json);
      expect(parse(JSON.stringify(save))).toBeNull();
    }
    const raw = serialize(played()).replace(
      '"lowMood":',
      '"__proto__":{"polluted":true},"lowMood":',
    );
    // Unknown keys on the realm itself are dropped, never copied.
    const loaded = parse(raw)!;
    expect(loaded.lowMood).toBe(played().lowMood);
    expect(Object.keys(loaded)).not.toContain('polluted');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((loaded as unknown as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('keeps a huge Tavern and keeper count from breaking the first step', () => {
    const big = SAVE_LIMITS.count;
    const loaded = parse(withTaverns(big, big))!;
    const next = tick(loaded, 0.25);
    for (const k of Object.keys(next.stores) as (keyof typeof next.stores)[])
      expect(Number.isFinite(next.stores[k])).toBe(true);
    expect(Number.isFinite(next.mood)).toBe(true);
    expect(Number.isFinite(moodTarget(loaded))).toBe(true);
  });

  /** The save with `taverns` Taverns, `keepers` keepers and the given Tavern supply. */
  const withSupply = (taverns: number, keepers: number, supply: unknown) => {
    const save = JSON.parse(withTaverns(taverns, keepers));
    save.realm.tavernSupply = supply;
    return JSON.stringify(save);
  };

  it('loads a Tavern supply within the Taverns, even past the keepers who are left', () => {
    const loaded = parse(withSupply(3, 3, { flour: 2, grain: 1, ale: 2 }))!;
    expect(loaded.tavernSupply).toEqual({ flour: 2, grain: 1, ale: 2 });
    expect(parse(serialize(loaded))).toEqual(loaded);
    expect(parse(withSupply(3, 2, { flour: 1, grain: 1, ale: 0 }))).not.toBeNull();
  });

  it.each([
    ['more than the Taverns', 2, 2, { flour: 2, grain: 1, ale: 0 }],
    ['with no Taverns', 0, 0, { flour: 1, grain: 0, ale: 0 }],
    ['negative', 2, 2, { flour: -1, grain: 0, ale: 0 }],
    ['fractional', 2, 2, { flour: 0.5, grain: 0, ale: 0 }],
    ['a string', 2, 2, { flour: '1', grain: 0, ale: 0 }],
    ['null', 2, 2, { flour: null, grain: 0, ale: 0 }],
    ['huge', 2, 2, { flour: 1e300, grain: 0, ale: 0 }],
    ['missing grain', 2, 2, { flour: 1, ale: 0 }],
    ['missing ale', 2, 2, { flour: 1, grain: 0 }],
    ['negative ale', 2, 2, { flour: 1, grain: 0, ale: -1 }],
    ['fractional ale', 2, 2, { flour: 1, grain: 0, ale: 0.5 }],
    ['ale as a string', 2, 2, { flour: 1, grain: 0, ale: '1' }],
    ['ale as null', 2, 2, { flour: 1, grain: 0, ale: null }],
    ['ale as NaN', 2, 2, { flour: 1, grain: 0, ale: NaN }],
    ['ale as Infinity', 2, 2, { flour: 1, grain: 0, ale: Infinity }],
    ['huge ale', 2, 2, { flour: 1, grain: 0, ale: 1e300 }],
    ['ale past the supplied Taverns', 3, 3, { flour: 1, grain: 1, ale: 3 }],
    ['ale with no supplied Tavern', 2, 2, { flour: 0, grain: 0, ale: 1 }],
    ['an unknown key', 2, 2, { flour: 1, grain: 0, ale: 0, wine: 1 }],
    ['__proto__', 2, 2, JSON.parse('{"__proto__":{"polluted":true},"flour":1,"grain":0,"ale":0}')],
    [
      'ale beside __proto__',
      2,
      2,
      JSON.parse('{"flour":1,"grain":0,"ale":1,"__proto__":{"polluted":true}}'),
    ],
    ['not an object', 2, 2, 1],
    ['null itself', 2, 2, null],
    ['an array', 2, 2, [1, 0, 0]],
  ])('rejects a Tavern supply that is %s', (_, taverns, keepers, supply) => {
    expect(parse(withSupply(taverns, keepers, supply))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('round-trips a fallen realm with supplied Taverns and still loads it as fallen', () => {
    // The last person leaves at a second boundary with the Taverns supplied: the supply is stale.
    const start: Realm = {
      ...createRealm(1),
      idle: 1,
      jobs: { ...createRealm(1).jobs, farmer: 0, woodcutter: 0 },
      buildings: { ...createRealm(1).buildings, wheatFarm: 0, camp: 0, tavern: 1 },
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
      },
      mood: 5,
    };
    let r = everySecond(start);
    expect(r.tavernSupply).toEqual({ flour: 0, grain: 1, ale: 0 });
    for (let i = 0; i < 200 && !isFallen(r); i++) r = tick(r, 0.25);
    expect(isFallen(r)).toBe(true);
    expect(r.tavernSupply.flour + r.tavernSupply.grain).toBeGreaterThan(r.jobs.keeper);
    const loaded = parse(serialize(r));
    expect(loaded).not.toBeNull();
    expect(isFallen(loaded!)).toBe(true);
    expect(loaded).toEqual(r);
  });

  it('round-trips a state where a keeper left mid-second', () => {
    const r = createRealm(1);
    const fed: Realm = {
      ...r,
      buildings: { ...r.buildings, tavern: 2 },
      jobs: { ...r.jobs, keeper: 1 },
      tavernSupply: { flour: 0, grain: 2, ale: 0 },
    };
    expect(parse(serialize(fed))).toEqual(fed);
  });

  it('rejects a save without a Tavern supply', () => {
    expect(parse(without(['tavernSupply']))).toBeNull();
  });

  it('rejects a petition for a building that does not exist', () => {
    const save = saved();
    save.realm.petitions = [{ building: 'tavern ', backers: 1, timer: 0, waited: 0 }];
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it('refuses a save of the version before Taverns', () => {
    const save = saved();
    save.version = SAVE_VERSION - 1;
    expect(parse(JSON.stringify(save))).toBeNull();
  });
});

describe('the army in a save (design §21)', () => {
  /** A realm with soldiers, a recruit in training and some unpaid upkeep. */
  function garrisoned(): Realm {
    const r = played();
    return {
      ...r,
      buildings: { ...r.buildings, barracks: 1, fletcher: 1, armory: 1 },
      army: { spearman: 4, archer: 2, crossbowman: 0, halberdier: 1, swordsman: 0, cavalry: 1 },
      training: [
        { unit: 'swordsman', left: 3.25 },
        { unit: 'archer', left: 5 },
      ],
      unpaid: 1.5,
    };
  }
  const withArmy = (r: Realm, fields: Record<string, unknown>) => {
    const save = saved(r);
    Object.assign(save.realm, fields);
    return JSON.stringify(save);
  };

  it('comes back as it went, soldiers, recruits and unpaid time too', () => {
    const r = garrisoned();
    expect(parse(serialize(r))).toEqual(r);
    expect(parse(serialize(createRealm(3)))).toEqual(createRealm(3));
  });

  it('is version 31: a save from before the job sort held its band starts a new game', () => {
    expect(SAVE_VERSION).toBe(31);
    const old = saved(garrisoned());
    old.version = 30;
    expect(parse(JSON.stringify(old))).toBeNull();
  });

  it.each(['army', 'training', 'unpaid'])('rejects a save with no %s', (key) => {
    expect(parse(without([key]))).toBeNull();
  });

  it.each([
    ['a negative count', -1],
    ['a fractional count', 2.5],
    ['NaN (saved as null)', null],
    ['a string count', '3'],
    ['a count past the limit', 1e301],
    ['a boolean', true],
  ])('rejects an army with %s', (_, value) => {
    expect(parse(corrupt(['army', 'spearman'], value))).toBeNull();
  });

  it('accepts a huge count within the limit', () => {
    const loaded = parse(corrupt(['army', 'spearman'], SAVE_LIMITS.count));
    expect(loaded?.army.spearman).toBe(SAVE_LIMITS.count);
  });

  it.each([
    [
      'an unknown unit',
      {
        spearman: 0,
        archer: 0,
        crossbowman: 0,
        halberdier: 0,
        swordsman: 0,
        cavalry: 0,
        wizard: 1,
      },
    ],
    ['a missing unit', { spearman: 0, archer: 0, crossbowman: 0, halberdier: 0, swordsman: 0 }],
    ['an array', []],
    ['null', null],
    ['a number', 7],
  ])('rejects an army that is %s', (_, army) => {
    expect(parse(corrupt(['army'], army))).toBeNull();
  });

  it('rejects an army with a prototype key, and never reads an inherited one', () => {
    const raw = serialize(garrisoned()).replace(
      '"army":{',
      '"army":{"__proto__":{"spearman":9},"constructor":{"archer":9},',
    );
    expect(raw).toContain('"__proto__"');
    expect(parse(raw)).toBeNull();
    // A polluted prototype can't fill a missing key either.
    const proto = Object.prototype as unknown as Record<string, unknown>;
    proto.spearman = 5;
    try {
      expect(parse(without(['army', 'spearman']))).toBeNull();
    } finally {
      delete proto.spearman;
    }
  });

  it('rejects a training queue of more than 10 recruits, and accepts exactly 10', () => {
    const recruit = { unit: 'spearman', left: 5 };
    expect(parse(corrupt(['training'], Array(11).fill(recruit)))?.training).toBeUndefined();
    expect(parse(corrupt(['training'], Array(10).fill(recruit)))?.training).toHaveLength(10);
    expect(parse(corrupt(['training'], Array(1e5).fill(recruit)))).toBeNull();
  });

  it.each([
    ['not an array', {}],
    ['a string', 'spearman'],
    ['null', null],
    ['an unknown unit', [{ unit: 'wizard', left: 2 }]],
    ['a prototype unit name', [{ unit: '__proto__', left: 2 }]],
    ['a constructor unit name', [{ unit: 'constructor', left: 2 }]],
    ['a numeric unit', [{ unit: 0, left: 2 }]],
    ['no unit', [{ left: 2 }]],
    ['no time', [{ unit: 'archer' }]],
    ['negative time', [{ unit: 'archer', left: -1 }]],
    ['more than a full training', [{ unit: 'archer', left: 5.01 }]],
    ['NaN time (saved as null)', [{ unit: 'archer', left: null }]],
    ['string time', [{ unit: 'archer', left: '2' }]],
    ['infinite time', [{ unit: 'archer', left: Infinity }]],
    ['a recruit that is not an object', ['archer']],
    ['a null recruit', [null]],
  ])('rejects a training queue that is %s', (_, training) => {
    expect(parse(corrupt(['training'], training))).toBeNull();
  });

  it("copies only a recruit's allowed fields, so a hostile key never loads", () => {
    const raw = JSON.stringify(
      JSON.parse(corrupt(['training'], [{ unit: 'archer', left: 2, extra: 1 }])),
    ).replace('"extra":1', '"__proto__":{"polluted":true}');
    const loaded = parse(raw)!;
    expect(loaded.training).toEqual([{ unit: 'archer', left: 2 }]);
    expect(Object.keys(loaded.training[0]!)).toEqual(['unit', 'left']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -0.5],
    ['two seconds, a whole desertion', 2],
    ['past two seconds', 7],
    ['NaN (saved as null)', null],
    ['a string', '1'],
  ])('rejects unpaid time that is %s', (_, unpaid) => {
    expect(parse(corrupt(['unpaid'], unpaid))).toBeNull();
  });

  it('accepts unpaid time from 0 up to just under 2 s', () => {
    expect(parse(corrupt(['unpaid'], 0))?.unpaid).toBe(0);
    expect(parse(corrupt(['unpaid'], 1.75))?.unpaid).toBe(1.75);
    expect(parse(corrupt(['unpaid'], 1.9999999999999998))?.unpaid).toBe(1.9999999999999998);
  });

  it('keeps fletchers and armourers within their places, and needs the new building keys', () => {
    const r = garrisoned();
    const ok = (jobs: Partial<Realm['jobs']>) =>
      parse(withArmy(r, { jobs: { ...r.jobs, ...jobs } })) !== null;
    expect(ok({ fletcher: 1, armourer: 2 })).toBe(true);
    expect(ok({ fletcher: 2 })).toBe(false);
    expect(ok({ armourer: 3 })).toBe(false);
    expect(parse(without(['buildings', 'barracks']))).toBeNull();
    expect(parse(without(['buildings', 'fletcher']))).toBeNull();
    expect(parse(without(['buildings', 'armory']))).toBeNull();
    expect(parse(without(['jobs', 'fletcher']))).toBeNull();
    expect(parse(without(['refusedUntil', 'barracks']))).toBeNull();
    expect(parse(corrupt(['stores', 'spears'], -1))).toBeNull();
    expect(parse(without(['stores', 'gold']))).toBeNull();
  });

  it('plays on from a load exactly as without one', () => {
    const r = garrisoned();
    const loaded = parse(serialize(r))!;
    expect(advance(loaded, 600).realm).toEqual(advance(r, 600).realm);
  });
});

describe('rivals in a save (design §23)', () => {
  const ZERO_WIDTH = 'Kor' + String.fromCodePoint(0x200b) + 'wyn';
  const BIDI = 'Kor' + String.fromCodePoint(0x202e) + 'wyn';

  /** A realm far enough on to have scouted, plundered, conquered and had an invasion announced. */
  function campaigned(): Realm {
    let r: Realm = {
      ...createRealm(7),
      army: { spearman: 0, archer: 0, crossbowman: 0, halberdier: 0, swordsman: 300, cavalry: 0 },
      idle: 20,
      time: 280,
      year: 36,
    };
    r = scoutRival(r, 0);
    r = scoutRival(r, 1);
    r = plunderRival(r, 1);
    r = conquerRival(r, 0);
    r = {
      ...r,
      buildings: { ...r.buildings, barracks: 1 },
      rivals: r.rivals.map((x, i) => (i === 2 ? { ...x, stance: 'hostile' as const } : x)),
    };
    return scoutReport({ ...r, time: 290, year: 37 }, 5);
  }

  /** The save string of `realm` with `value` set at `path`. */
  function mutate(realm: Realm, path: (string | number)[], value: unknown): string {
    const save = saved(realm);
    let at: Record<string | number, unknown> = save.realm;
    for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
    at[path.at(-1)!] = value;
    return JSON.stringify(save);
  }

  it('restores a campaigning realm exactly: facts, a plunder time, conquests and the announcer', () => {
    const r = campaigned();
    expect(r.conquests).toBe(1);
    expect(r.rivals.some((x) => x.facts !== null)).toBe(true);
    expect(r.rivals.some((x) => x.plundered !== null)).toBe(true);
    expect(r.rivals.map((x) => x.name)).toContain(r.scouted?.from);
    expect(parse(serialize(r))).toEqual(r);
    expect(parse(serialize(createRealm(3)))).toEqual(createRealm(3));
  });

  it('plays on from a load exactly as without one, with rivals growing', () => {
    const r = campaigned();
    const loaded = parse(serialize(r))!;
    expect(advance(loaded, 3600).realm).toEqual(advance(r, 3600).realm);
  });

  it.each(['rivals', 'conquests', 'rivalBattles'])('rejects a save with no %s', (key) => {
    expect(parse(without([key]))).toBeNull();
  });

  it.each([
    ['none', []],
    ['one', [0]],
    ['two', [0, 1]],
    ['four', [0, 1, 2, 2]],
    ['a thousand', Array(1000).fill(0)],
    ['a hundred thousand', Array(1e5).fill(0)],
  ])('rejects %s rivals', (_, picks) => {
    const list = JSON.parse(serialize(createRealm(1))).realm.rivals as unknown[];
    const rivals = (picks as number[]).map((i) => list[i]);
    expect(parse(mutate(createRealm(1), ['rivals'], rivals))).toBeNull();
  });

  it.each([
    ['an object', {}],
    ['a string', 'rivals'],
    ['null', null],
    ['a number', 3],
  ])('rejects rivals that are %s', (_, value) => {
    expect(parse(corrupt(['rivals'], value))).toBeNull();
  });

  it('rejects two rivals with the same name or the same number', () => {
    const r = createRealm(1);
    expect(parse(mutate(r, ['rivals', 1, 'name'], r.rivals[0]!.name))).toBeNull();
    expect(parse(mutate(r, ['rivals', 1, 'id'], 0))).toBeNull();
  });

  it.each([
    ['lower case', 'korwyn'],
    ['empty', ''],
    ['a space', 'Kor wyn'],
    ['a number', 'Korwyn2'],
    ['a second capital', 'KorWyn'],
    ['a zero-width space', ZERO_WIDTH],
    ['a bidi override', BIDI],
    ['an accent', 'K' + String.fromCodePoint(0xf6) + 'rwyn'],
    ['markup', '<b>Korwyn</b>'],
    ['too long', 'K' + 'o'.repeat(40)],
    ['a prototype name', '__proto__'],
    ['a number value', 7],
    ['null', null],
  ])('rejects a rival name with %s', (_, name) => {
    expect(parse(corrupt(['rivals', 0, 'name'], name))).toBeNull();
  });

  it.each([
    ['level', 'city'],
    ['level', 'Village'],
    ['level', '__proto__'],
    ['level', 2],
    ['stance', 'angry'],
    ['stance', 'Hostile'],
    ['stance', null],
    ['style', 'navy'],
    ['style', 'constructor'],
    ['style', ['foot']],
  ])('rejects a rival whose %s is %j', (key, value) => {
    expect(parse(corrupt(['rivals', 0, key], value))).toBeNull();
  });

  it.each([
    ['start of 0', ['start'], 0],
    ['a fractional start', ['start'], 1.5],
    ['a start past the limit', ['start'], 1e10],
    ['a ceiling under its start', ['ceiling'], 5],
    ['a ceiling past the limit', ['ceiling'], 1e300],
    ['a negative count', ['army', 'spearman'], -1],
    ['a fractional count', ['army', 'spearman'], 2.5],
    ['NaN (saved as null)', ['army', 'spearman'], null],
    ['a string count', ['army', 'spearman'], '3'],
    ['a count past the ceiling', ['army', 'spearman'], 13],
    ['a count of 1e300', ['army', 'archer'], 1e300],
    ['a wall above the Village range', ['wall'], 1],
    ['a negative wall', ['wall'], -1],
    ['banked growth of 1', ['growth'], 1],
    ['negative growth', ['growth'], -0.1],
    ['NaN growth', ['growth'], null],
    ['a negative store', ['stores', 'grain'], -1],
    ['an infinite store (saved as null)', ['stores', 'gold'], Infinity],
    ['a string store', ['stores', 'wood'], '9'],
    ['a store past the limit', ['stores', 'ore'], 1e12],
    ['a plunder in the future', ['plundered'], 1e9],
    ['a negative plunder time', ['plundered'], -1],
    ['a fractional number', ['id'], 1.5],
    ['a number past the conquests', ['id'], 3],
  ])('rejects a rival with %s', (_, path, value) => {
    expect(parse(corrupt(['rivals', 0, ...path], value))).toBeNull();
  });

  it('rejects an army with more units in all than its ceiling, though each count is in range', () => {
    const army = {
      spearman: 6,
      archer: 6,
      crossbowman: 1,
      halberdier: 0,
      swordsman: 0,
      cavalry: 0,
    };
    expect(parse(corrupt(['rivals', 0, 'army'], army))).toBeNull();
    expect(
      parse(corrupt(['rivals', 0, 'army'], { ...army, crossbowman: 0 }))?.rivals[0]!.army.archer,
    ).toBe(6);
  });

  it('accepts a number one per conquest and a plunder at the clock', () => {
    const up = { ...createRealm(1), conquests: 4, time: 100, year: 13 };
    expect(parse(mutate(up, ['rivals', 0, 'id'], 6))?.rivals[0]!.id).toBe(6);
    expect(parse(mutate(up, ['rivals', 0, 'id'], 7))).toBeNull();
    expect(parse(mutate(up, ['rivals', 0, 'plundered'], 100))?.rivals[0]!.plundered).toBe(100);
  });

  it.each([
    ['conquests', -1],
    ['conquests', 2.5],
    ['conquests', null],
    ['conquests', 1e7],
    ['conquests', '1'],
    ['rivalBattles', -1],
    ['rivalBattles', 0.5],
    ['rivalBattles', null],
    ['rivalBattles', '3'],
  ])('rejects %s of %j', (key, value) => {
    expect(parse(corrupt([key], value))).toBeNull();
  });

  it.each([
    ['year 0', ['year'], 0],
    ['a year in the future', ['year'], 9999],
    ['a fractional year', ['year'], 1.5],
    ['a count past the ceiling', ['army', 'spearman'], 13],
    ['a negative count', ['army', 'archer'], -1],
    ['a wall out of range', ['wall'], 4],
    ['fractional people', ['people'], 2.5],
    ['negative people', ['people'], -1],
    ['a fractional store', ['stores', 'grain'], 1.5],
    ['a negative store', ['stores', 'gold'], -1],
    ['a store of 1e300', ['stores', 'ore'], 1e300],
  ])('rejects scouted facts with %s', (_, path, value) => {
    const r = scoutRival(createRealm(1), 0);
    expect(parse(mutate(r, ['rivals', 0, 'facts', ...path], value))).toBeNull();
    expect(parse(serialize(r))).toEqual(r);
  });

  it.each([
    ['not an object', 5],
    ['an array', []],
    ['a string', 'seen'],
  ])('rejects facts that are %s', (_, value) => {
    expect(parse(corrupt(['rivals', 0, 'facts'], value))).toBeNull();
  });

  it('bounds stores by a full store at the ceiling, and facts people by three per unit', () => {
    // A Village rival: ceiling 12 at most, so 120 grain, 72 wood, 24 ore, 36 gold.
    const r = scoutRival(createRealm(1), 0);
    const ceil = r.rivals[0]!.ceiling;
    const full = { grain: 10, wood: 6, ore: 2, gold: 3 };
    for (const k of ['grain', 'wood', 'ore', 'gold'] as const) {
      const top = full[k] * ceil;
      for (const where of ['stores', 'facts']) {
        const path = where === 'stores' ? ['stores', k] : ['facts', 'stores', k];
        expect(parse(mutate(r, ['rivals', 0, ...path], top))).not.toBeNull();
        expect(parse(mutate(r, ['rivals', 0, ...path], top + 1))).toBeNull();
      }
    }
    expect(parse(mutate(r, ['rivals', 0, 'facts', 'people'], 3 * ceil))).not.toBeNull();
    expect(parse(mutate(r, ['rivals', 0, 'facts', 'people'], 3 * ceil + 1))).toBeNull();
  });

  it('rejects an announcer that is not on the list, or is not a name', () => {
    const r = campaigned();
    const from = (value: unknown) => parse(mutate(r, ['scouted', 'from'], value));
    expect(from(r.scouted!.from)).toEqual(r);
    expect(from(null)?.scouted?.from).toBeNull();
    for (const bad of ['Nobody', 'korwyn', ZERO_WIDTH, BIDI, '__proto__', 7, undefined])
      expect(from(bad)).toBeNull();
  });

  it('rejects an announced invasion with no "from" at all', () => {
    const r = campaigned();
    const save = saved(r);
    delete (save.realm.scouted as Record<string, unknown>).from;
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it('rejects a prototype key in the stores of a rival, and ignores one beside them', () => {
    const raw = serialize(createRealm(1));
    expect(
      parse(raw.replace('"stores":{"grain"', '"stores":{"__proto__":{"gold":9},"grain"')),
    ).toBeNull();
    const extra = raw.replace('"facts":null', '"facts":null,"__proto__":{"polluted":true}');
    expect(extra).not.toBe(raw);
    const loaded = parse(extra);
    expect(loaded?.rivals[0]).toEqual(createRealm(1).rivals[0]);
    expect(Object.keys(loaded!.rivals[0]!)).not.toContain('__proto__');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('never reads a rival field from a polluted prototype', () => {
    const proto = Object.prototype as unknown as Record<string, unknown>;
    proto.level = 'town';
    try {
      expect(parse(without(['rivals', 0, 'level']))).toBeNull();
    } finally {
      delete proto.level;
    }
  });
});

describe('the Bakery and bread in a save (design §3, §5, §8)', () => {
  /** A played realm with a Bakery standing and `jobs` changed, as a save string. */
  const withBakery = (
    bakeries: number,
    jobs: Partial<Realm['jobs']>,
    stores: Partial<Realm['stores']> = {},
  ) => {
    const r = played();
    return JSON.stringify(
      saved({
        ...r,
        buildings: { ...r.buildings, mill: 1, bakery: bakeries },
        jobs: { ...r.jobs, ...jobs },
        stores: { ...r.stores, ...stores },
      }),
    );
  };

  it('round-trips bread, bakers and a Bakery, and a new game starts with none', () => {
    const r = played();
    const baking: Realm = {
      ...r,
      buildings: { ...r.buildings, mill: 1, bakery: 2 },
      jobs: { ...r.jobs, baker: 2 },
      stores: { ...r.stores, flour: 40.5, bread: 12.25 },
    };
    expect(parse(serialize(baking))).toEqual(baking);
    expect(createRealm(1).stores.bread).toBe(0);
    expect(createRealm(1).jobs.baker).toBe(0);
    expect(createRealm(1).buildings.bakery).toBe(0);
  });

  it('needs every new key: the bread store, the baker job, the Bakery and its cool-off and cap counts', () => {
    expect(parse(without(['stores', 'bread']))).toBeNull();
    expect(parse(without(['jobs', 'baker']))).toBeNull();
    expect(parse(without(['buildings', 'bakery']))).toBeNull();
    expect(parse(without(['refusedUntil', 'bakery']))).toBeNull();
    expect(parse(without(['atCap', 'bread']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an object', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a bread store that is %s', (_, bread) => {
    expect(parse(corrupt(['stores', 'bread'], bread))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects a bread cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'bread'], n))).toBeNull();
  });

  it('keeps bakers within their places: one per Bakery', () => {
    expect(parse(withBakery(1, { baker: 1 }))).not.toBeNull();
    expect(parse(withBakery(2, { baker: 2 }))).not.toBeNull();
    expect(parse(withBakery(1, { baker: 2 }))).toBeNull();
    expect(parse(withBakery(0, { baker: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
  ])('rejects a baker count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'baker'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'bakery'], n))).toBeNull();
  });

  it('rejects unknown or prototype keys among the jobs, buildings and stores', () => {
    for (const [field, key] of [
      ['jobs', 'bakers'],
      ['jobs', '__proto__'],
      ['buildings', 'bakeries'],
      ['buildings', 'constructor'],
      ['stores', 'loaves'],
    ] as const) {
      const save = saved();
      const part = save.realm[field] as Record<string, unknown>;
      const json = JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`);
      save.realm[field] = JSON.parse(json);
      expect(parse(JSON.stringify(save))).toBeNull();
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Bakery Chronicle line as plain text that loads back', () => {
    const r = played();
    const line = 'The first Bakery opens: bakers turn flour into bread, the best food.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings', text: line }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(line);
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const baking: Realm = {
      ...r,
      buildings: { ...r.buildings, mill: 1, bakery: 1 },
      jobs: { ...r.jobs, miller: 1, baker: 1 },
      stores: { ...r.stores, flour: 20, bread: 5 },
    };
    expect(advance(parse(serialize(baking))!, 300).realm).toEqual(advance(baking, 300).realm);
  });
});

describe('the Chapel and the faithful in a save (design §5, §8)', () => {
  it('round-trips Chapels and the faithful faction, and a new game starts with none', () => {
    const r = played();
    const praying: Realm = {
      ...r,
      buildings: { ...r.buildings, chapel: 3 },
      factions: { ...r.factions, faithful: { demand: 2, calm: 9, strike: 4 } },
    };
    expect(parse(serialize(praying))).toEqual(praying);
    expect(createRealm(1).buildings.chapel).toBe(0);
    expect(createRealm(1).factions.faithful).toEqual({ demand: 0, calm: 0, strike: 0 });
  });

  it('needs every new key: the Chapel count, its cool-off and the faithful faction', () => {
    expect(parse(without(['buildings', 'chapel']))).toBeNull();
    expect(parse(without(['refusedUntil', 'chapel']))).toBeNull();
    expect(parse(without(['factions', 'faithful']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '2'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a Chapel count that is %s', (_, n) => {
    expect(parse(corrupt(['buildings', 'chapel'], n))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['text with a bidi override', 'chapel' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'cha' + String.fromCodePoint(0x200b) + 'pel'],
    ['an oversized key', 'c'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'chapels'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['demand', -1],
    ['demand', DEMAND.max + 1],
    ['demand', 1e301],
    ['calm', DEMAND.calm],
    ['calm', null],
    ['strike', DEMAND.strike + 1],
    ['strike', '4'],
    ['strike', null],
  ])('rejects a faithful faction whose %s is %s', (key, value) => {
    expect(
      parse(corrupt(['factions', 'faithful'], { demand: 1, calm: 5, strike: 0, [key]: value })),
    ).toBeNull();
  });

  it('does not copy prototype keys or oversized text from the faithful', () => {
    const entry = JSON.parse(
      '{"__proto__":{"polluted":true},"demand":1,"calm":5,"strike":0,"note":"' +
        'x'.repeat(100_000) +
        '"}',
    );
    const loaded = parse(corrupt(['factions', 'faithful'], entry))!;
    expect(loaded.factions.faithful).toEqual({ demand: 1, calm: 5, strike: 0 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.stringify(loaded.factions).length).toBeLessThan(300);
  });

  it('writes the first-Chapel Chronicle line and the faction lines as plain text that loads back', () => {
    const r = played();
    const lines = [
      'The first Chapel opens: the people gather there, and the realm is the happier for it.',
      'The Faithful stop working: their petition has waited too long.',
      'The Faithful go back to work.',
    ];
    const next: Realm = {
      ...r,
      chronicle: [
        ...r.chronicle,
        ...lines.map((text) => ({ year: r.year, kind: 'buildings' as const, text })),
      ],
    };
    expect(
      parse(serialize(next))
        ?.chronicle.slice(-3)
        .map((c) => c.text),
    ).toEqual(lines);
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const praying: Realm = { ...r, buildings: { ...r.buildings, chapel: 2 } };
    expect(advance(parse(serialize(praying))!, 300).realm).toEqual(advance(praying, 300).realm);
  });
});

describe('the Market in a save (design §3, §5)', () => {
  it('round-trips Markets and the gold they bring, and a new game starts with none', () => {
    const r = played();
    const trading: Realm = {
      ...r,
      buildings: { ...r.buildings, market: 3 },
      stores: { ...r.stores, gold: 42.5 },
    };
    expect(parse(serialize(trading))).toEqual(trading);
    expect(createRealm(1).buildings.market).toBe(0);
    expect(createRealm(1).refusedUntil.market).toBe(0);
  });

  it('needs every new key: the Market count and its cool-off', () => {
    expect(parse(without(['buildings', 'market']))).toBeNull();
    expect(parse(without(['refusedUntil', 'market']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '2'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a Market count that is %s', (_, n) => {
    expect(parse(corrupt(['buildings', 'market'], n))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -5],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '10'],
    ['past the cap', 1e301],
  ])('rejects a gold store that is %s', (_, n) => {
    expect(parse(corrupt(['stores', 'gold'], n))).toBeNull();
  });

  it('brings a gold store loaded above its cap back to the cap on the next tick', () => {
    const over = parse(corrupt(['stores', 'gold'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.gold).toBe(storeCaps(over!).gold);
  });

  it.each([
    ['text with a bidi override', 'market' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'mar' + String.fromCodePoint(0x200b) + 'ket'],
    ['an oversized key', 'm'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'markets'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Market Chronicle line as plain text that loads back', () => {
    const r = played();
    const text =
      'The first Market opens: traders pay a tax in gold, and the soldiers must now be paid.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const trading: Realm = {
      ...r,
      buildings: { ...r.buildings, market: 2 },
      army: { ...r.army, spearman: 4 },
    };
    expect(advance(parse(serialize(trading))!, 300).realm).toEqual(advance(trading, 300).realm);
  });
});

describe('event cards in a save (§12)', () => {
  /** A played realm with two open cards, the first part-way through its wait. */
  function carded(): Realm {
    const r = openCard(openCard({ ...played(), cards: [] }, 'festival'), 'merchant');
    return { ...r, cards: [{ ...r.cards[0]!, left: 17.25 }, r.cards[1]!] };
  }
  const WAIT = CARD.years * YEAR_SECONDS;
  const withCards = (cards: unknown) => corrupt(['cards'], cards);

  it('restores the open cards and their time left exactly', () => {
    const realm = carded();
    expect(realm.cards).toHaveLength(2);
    expect(parse(serialize(realm))).toEqual(realm);
    expect(parse(serialize(createRealm(3)))!.cards).toEqual([]);
  });

  it('rejects a save with no cards, or cards that are not a list', () => {
    expect(parse(without(['cards']))).toBeNull();
    for (const bad of [null, 'festival', {}, 3, { length: 1 }])
      expect(parse(withCards(bad))).toBeNull();
  });

  it('rejects more than 2 cards, or the same card twice', () => {
    const one = { id: 'festival', left: 10 };
    expect(
      parse(withCards([one, { id: 'merchant', left: 10 }, { id: 'drought', left: 10 }])),
    ).toBeNull();
    expect(parse(withCards([one, one]))).toBeNull();
    expect(parse(withCards(Array.from({ length: 100_000 }, () => one)))).toBeNull();
    expect(parse(withCards([one, { id: 'merchant', left: 10 }]))).not.toBeNull();
  });

  it.each([
    ['an unknown card', { id: 'dragon', left: 10 }],
    ['a prototype id', { id: '__proto__', left: 10 }],
    ['a constructor id', { id: 'constructor', left: 10 }],
    ['no id', { left: 10 }],
    ['a numeric id', { id: 3, left: 10 }],
    ['no time', { id: 'festival' }],
    ['a time of 0', { id: 'festival', left: 0 }],
    ['a negative time', { id: 'festival', left: -1 }],
    ['a time past the wait', { id: 'festival', left: WAIT + 0.001 }],
    ['a huge time', { id: 'festival', left: 1e300 }],
    ['a text time', { id: 'festival', left: '10' }],
    ['a null time', { id: 'festival', left: null }],
    ['not an object', 'festival'],
    ['an array', ['festival', 10]],
    ['null', null],
  ])('rejects a card with %s', (_name, card) => {
    expect(parse(withCards([card]))).toBeNull();
  });

  it('rejects an infinite or NaN time, which JSON writes as 1e999 or null', () => {
    const json = serialize(carded()).replace('"left":17.25', '"left":1e999');
    expect(json).toContain('1e999');
    expect(parse(json)).toBeNull();
    expect(parse(serialize(carded()).replace('"left":17.25', '"left":NaN'))).toBeNull();
  });

  it('accepts the full wait and the smallest time left', () => {
    expect(parse(withCards([{ id: 'festival', left: WAIT }]))!.cards).toEqual([
      { id: 'festival', left: WAIT },
    ]);
    expect(parse(withCards([{ id: 'festival', left: Number.MIN_VALUE }]))).not.toBeNull();
  });

  it('does not copy __proto__ or unknown keys from a card', () => {
    const json = serialize(carded()).replace(
      '"cards":[{',
      '"cards":[{"__proto__":{"polluted":true},"extra":1,',
    );
    expect(json).toContain('"extra":1');
    const loaded = parse(json)!;
    expect(loaded.cards[0]).toEqual({ id: 'festival', left: 17.25 });
    expect(Object.keys(loaded.cards[0]!)).toEqual(['id', 'left']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects a card answer in the Chronicle that hides text with bidi or zero-width characters', () => {
    // Right-to-left override, zero-width space, left-to-right isolate and the byte order mark.
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const realm = carded();
      const text = 'Festival: held a feast' + String.fromCodePoint(code) + ' (-40 grain).';
      const line = { year: 1, kind: 'events' as const, text };
      expect(parse(serialize({ ...realm, chronicle: [...realm.chronicle, line] }))).toBeNull();
    }
  });

  it('refuses a save of the version before cards', () => {
    const old = saved(carded());
    delete old.realm.cards;
    old.version = SAVE_VERSION - 1;
    expect(parse(JSON.stringify(old))).toBeNull();
  });
});

describe('factions in a save (design §8)', () => {
  /** A realm with a demanding faction, a striking one and a petition that has waited. */
  const worked = (): Realm => {
    const r = createRealm(3);
    return {
      ...r,
      factions: {
        farmers: { demand: 2, calm: 17, strike: 0 },
        craftsmen: { demand: 3, calm: 4, strike: 9 },
        faithful: { demand: 1, calm: 6, strike: 0 },
      },
    };
  };
  const withFactions = (factions: unknown) => {
    const save = saved(worked());
    save.realm.factions = factions;
    return JSON.stringify(save);
  };
  const ok = { demand: 1, calm: 5, strike: 0 };

  it('restores every faction exactly and plays on the same', () => {
    const realm = worked();
    const back = parse(serialize(realm))!;
    expect(back.factions).toEqual(realm.factions);
    expect(advance(back, 30)).toEqual(advance(realm, 30));
  });

  it.each([
    [['factions']],
    [['factions', 'farmers']],
    [['factions', 'craftsmen', 'strike']],
    [['factions', 'faithful']],
  ])('rejects a save without %j', (path) => {
    const save = saved(worked());
    let at: Record<string, unknown> = save.realm;
    for (const k of path.slice(0, -1)) at = at[k] as Record<string, unknown>;
    delete at[path.at(-1)!];
    expect(parse(JSON.stringify(save))).toBeNull();
  });

  it.each([
    ['a string', 'farmers'],
    ['null', null],
    ['an array', []],
    ['an unknown faction', { farmers: ok, craftsmen: ok, faithful: ok, monks: ok }],
    [
      '__proto__ as a faction',
      JSON.parse('{"farmers":{},"craftsmen":{},"faithful":{},"__proto__":{"x":1}}'),
    ],
    ['a faction that is a string', { farmers: 'a', craftsmen: ok, faithful: ok }],
    ['a faction that is null', { farmers: null, craftsmen: ok, faithful: ok }],
    ['a faction that is an array', { farmers: [], craftsmen: ok, faithful: ok }],
  ])('rejects factions that are %s', (_, factions) => {
    expect(parse(withFactions(factions))).toBeNull();
  });

  it.each([
    ['demand', 'a negative demand', -1],
    ['demand', 'a demand past the top level', DEMAND.max + 1],
    ['demand', 'a fractional demand', 1.5],
    ['demand', 'a string demand', '2'],
    ['demand', 'NaN for a demand (saved as null)', null],
    ['demand', 'an absurd demand', 1e301],
    ['calm', 'a negative calm count', -1],
    ['calm', 'a calm count that has reached a level', DEMAND.calm],
    ['calm', 'a fractional calm count', 0.5],
    ['calm', 'NaN for a calm count (saved as null)', null],
    ['calm', 'a string calm count', '5'],
    ['calm', 'an absurd calm count', 1e301],
    ['strike', 'a negative strike', -1],
    ['strike', 'a strike longer than a strike lasts', DEMAND.strike + 1],
    ['strike', 'a fractional strike', 0.5],
    ['strike', 'a string strike', '5'],
    ['strike', 'NaN for a strike (saved as null)', null],
    ['strike', 'an absurd strike', 1e301],
  ])('rejects a faction with %s', (key, _, value) => {
    expect(
      parse(withFactions({ farmers: { ...ok, [key]: value }, craftsmen: ok, faithful: ok })),
    ).toBeNull();
  });

  it('rejects calm seconds counted for a faction that asks for nothing', () => {
    expect(
      parse(withFactions({ farmers: { ...ok, demand: 0 }, craftsmen: ok, faithful: ok })),
    ).toBeNull();
  });

  it('accepts the extremes: no demand, the top demand, the longest strike and a nearly full calm count', () => {
    const loaded = parse(
      withFactions({
        farmers: { demand: 0, calm: 0, strike: DEMAND.strike },
        craftsmen: { demand: DEMAND.max, calm: DEMAND.calm - 1, strike: 0 },
        faithful: ok,
      }),
    )!;
    expect(loaded.factions.farmers.strike).toBe(DEMAND.strike);
    expect(loaded.factions.craftsmen.calm).toBe(DEMAND.calm - 1);
  });

  it('does not copy __proto__ or unknown keys from a faction', () => {
    const entry = JSON.parse(
      '{"__proto__":{"polluted":true},"extra":1,"demand":1,"calm":5,"strike":0}',
    );
    const loaded = parse(withFactions({ farmers: entry, craftsmen: ok, faithful: ok }))!;
    expect(loaded.factions.farmers).toEqual(ok);
    expect(Object.getPrototypeOf(loaded.factions.farmers)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('keeps the save the same size whatever a hostile save puts in a faction', () => {
    const entry = { ...ok, note: 'x'.repeat(100_000) };
    const loaded = parse(withFactions({ farmers: entry, craftsmen: ok, faithful: ok }))!;
    // Unknown text is dropped, never kept: the 100,000 characters add nothing to the realm.
    expect(loaded.factions.farmers).toEqual(ok);
    expect(JSON.stringify(loaded.factions).length).toBeLessThan(200);
  });
});

describe('the Quarry and stone in a save (design §3, §5)', () => {
  /** A played realm with `quarries` Quarries standing and `jobs` changed, as a save string. */
  const withQuarry = (quarries: number, jobs: Partial<Realm['jobs']>) => {
    const r = played();
    return JSON.stringify(
      saved({
        ...r,
        buildings: { ...r.buildings, quarry: quarries },
        jobs: { ...r.jobs, ...jobs },
      }),
    );
  };

  it('round-trips stone, quarrymen and a Quarry, and a new game starts with none', () => {
    const r = played();
    const digging: Realm = {
      ...r,
      buildings: { ...r.buildings, quarry: 2 },
      jobs: { ...r.jobs, quarryman: 5 },
      stores: { ...r.stores, stone: 77.25 },
    };
    expect(parse(serialize(digging))).toEqual(digging);
    expect(createRealm(1).stores.stone).toBe(0);
    expect(createRealm(1).jobs.quarryman).toBe(0);
    expect(createRealm(1).buildings.quarry).toBe(0);
  });

  it('needs every new key: the stone store, the quarryman job, the Quarry, its cool-off and its cap count', () => {
    expect(parse(without(['stores', 'stone']))).toBeNull();
    expect(parse(without(['jobs', 'quarryman']))).toBeNull();
    expect(parse(without(['buildings', 'quarry']))).toBeNull();
    expect(parse(without(['refusedUntil', 'quarry']))).toBeNull();
    expect(parse(without(['atCap', 'stone']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a stone store that is %s', (_, stone) => {
    expect(parse(corrupt(['stores', 'stone'], stone))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects a stone cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'stone'], n))).toBeNull();
  });

  it('keeps quarrymen within their places: three per Quarry', () => {
    expect(parse(withQuarry(1, { quarryman: 3 }))).not.toBeNull();
    expect(parse(withQuarry(2, { quarryman: 6 }))).not.toBeNull();
    expect(parse(withQuarry(1, { quarryman: 4 }))).toBeNull();
    expect(parse(withQuarry(0, { quarryman: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
    ['past the limit', 1e301],
  ])('rejects a quarryman or Quarry count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'quarryman'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'quarry'], n))).toBeNull();
  });

  it.each([
    ['text with a bidi override', 'quarry' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'qua' + String.fromCodePoint(0x200b) + 'rry'],
    ['an oversized key', 'q'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'quarries'],
    ['the job as a building', 'quarryman'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['jobs', 'quarrymen'],
    ['jobs', '__proto__'],
    ['stores', 'stones'],
    ['stores', 'constructor'],
  ] as const)('rejects an unknown key %s.%s', (field, key) => {
    const save = saved();
    const part = save.realm[field] as Record<string, unknown>;
    save.realm[field] = JSON.parse(
      JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Quarry Chronicle line as plain text that loads back', () => {
    const r = played();
    const text = 'The first Quarry opens: quarrymen dig stone, and the Wall is built of it.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text = 'The first Quarry opens: quarrymen dig stone' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const digging: Realm = {
      ...r,
      buildings: { ...r.buildings, quarry: 1 },
      jobs: { ...r.jobs, quarryman: 3 },
      stores: { ...r.stores, stone: 20 },
    };
    expect(advance(parse(serialize(digging))!, 300).realm).toEqual(advance(digging, 300).realm);
  });

  it('keeps the stone a hostile save holds to the cap once it plays', () => {
    const over = parse(corrupt(['stores', 'stone'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.stone).toBe(storeCaps(over!).stone);
  });
});

describe('the Hop farm and hops in a save (design §3, §5)', () => {
  /** A played realm with `farms` Hop farms standing and `jobs` changed, as a save string. */
  const withHopFarm = (farms: number, jobs: Partial<Realm['jobs']>) => {
    const r = played();
    return JSON.stringify(
      saved({
        ...r,
        buildings: { ...r.buildings, hopFarm: farms },
        jobs: { ...r.jobs, ...jobs },
      }),
    );
  };

  it('round-trips hops, hoppers and a Hop farm, and a new game starts with none', () => {
    const r = played();
    const growing: Realm = {
      ...r,
      buildings: { ...r.buildings, hopFarm: 2 },
      jobs: { ...r.jobs, hopper: 3 },
      stores: { ...r.stores, hops: 77.25 },
    };
    expect(parse(serialize(growing))).toEqual(growing);
    expect(createRealm(1).stores.hops).toBe(0);
    expect(createRealm(1).jobs.hopper).toBe(0);
    expect(createRealm(1).buildings.hopFarm).toBe(0);
  });

  it('needs every new key: the hops store, the hopper job, the Hop farm, its cool-off and its cap count', () => {
    expect(parse(without(['stores', 'hops']))).toBeNull();
    expect(parse(without(['jobs', 'hopper']))).toBeNull();
    expect(parse(without(['buildings', 'hopFarm']))).toBeNull();
    expect(parse(without(['refusedUntil', 'hopFarm']))).toBeNull();
    expect(parse(without(['atCap', 'hops']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a hops store that is %s', (_, hops) => {
    expect(parse(corrupt(['stores', 'hops'], hops))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects a hops cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'hops'], n))).toBeNull();
  });

  it('keeps hoppers within their places: two per Hop farm', () => {
    expect(parse(withHopFarm(1, { hopper: 2 }))).not.toBeNull();
    expect(parse(withHopFarm(2, { hopper: 4 }))).not.toBeNull();
    expect(parse(withHopFarm(1, { hopper: 3 }))).toBeNull();
    expect(parse(withHopFarm(0, { hopper: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
    ['past the limit', 1e301],
  ])('rejects a hopper or Hop farm count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'hopper'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'hopFarm'], n))).toBeNull();
  });

  it.each([
    ['text with a bidi override', 'hopFarm' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'hop' + String.fromCodePoint(0x200b) + 'Farm'],
    ['an oversized key', 'h'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'hopFarms'],
    ['the job as a building', 'hopper'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['jobs', 'hoppers'],
    ['jobs', '__proto__'],
    ['stores', 'hop'],
    ['stores', 'constructor'],
  ] as const)('rejects an unknown key %s.%s', (field, key) => {
    const save = saved();
    const part = save.realm[field] as Record<string, unknown>;
    save.realm[field] = JSON.parse(
      JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Hop-farm Chronicle line as plain text that loads back', () => {
    const r = played();
    const text = 'The first Hop farm opens: hoppers grow hops, which the Brewery brews into ale.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text = 'The first Hop farm opens: hoppers grow hops' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const growing: Realm = {
      ...r,
      buildings: { ...r.buildings, hopFarm: 1 },
      jobs: { ...r.jobs, hopper: 2 },
      stores: { ...r.stores, hops: 20 },
    };
    expect(advance(parse(serialize(growing))!, 300).realm).toEqual(advance(growing, 300).realm);
  });

  it('keeps the hops a hostile save holds to the cap once it plays', () => {
    const over = parse(corrupt(['stores', 'hops'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.hops).toBe(storeCaps(over!).hops);
  });
});

describe('the Horse pasture and horses in a save (design §3, §5)', () => {
  /** A played realm with `pastures` Horse pastures standing and `jobs` changed, as a save string. */
  const withHorsePasture = (pastures: number, jobs: Partial<Realm['jobs']>) => {
    const r = played();
    return JSON.stringify(
      saved({
        ...r,
        buildings: { ...r.buildings, horsePasture: pastures },
        jobs: { ...r.jobs, ...jobs },
      }),
    );
  };

  it('round-trips horses, herders and a Horse pasture, and a new game starts with none', () => {
    const r = played();
    const growing: Realm = {
      ...r,
      buildings: { ...r.buildings, horsePasture: 2 },
      jobs: { ...r.jobs, herder: 3 },
      stores: { ...r.stores, horses: 77.25 },
    };
    expect(parse(serialize(growing))).toEqual(growing);
    expect(createRealm(1).stores.horses).toBe(0);
    expect(createRealm(1).jobs.herder).toBe(0);
    expect(createRealm(1).buildings.horsePasture).toBe(0);
  });

  it('needs every new key: the horses store, the herder job, the Horse pasture, its cool-off and its cap count', () => {
    expect(parse(without(['stores', 'horses']))).toBeNull();
    expect(parse(without(['jobs', 'herder']))).toBeNull();
    expect(parse(without(['buildings', 'horsePasture']))).toBeNull();
    expect(parse(without(['refusedUntil', 'horsePasture']))).toBeNull();
    expect(parse(without(['atCap', 'horses']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a horses store that is %s', (_, horses) => {
    expect(parse(corrupt(['stores', 'horses'], horses))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects a horses cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'horses'], n))).toBeNull();
  });

  it('keeps herders within their places: two per Horse pasture', () => {
    expect(parse(withHorsePasture(1, { herder: 2 }))).not.toBeNull();
    expect(parse(withHorsePasture(2, { herder: 4 }))).not.toBeNull();
    expect(parse(withHorsePasture(1, { herder: 3 }))).toBeNull();
    expect(parse(withHorsePasture(0, { herder: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
    ['past the limit', 1e301],
  ])('rejects a herder or Horse pasture count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'herder'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'horsePasture'], n))).toBeNull();
  });

  it.each([
    ['text with a bidi override', 'horsePasture' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'horse' + String.fromCodePoint(0x200b) + 'Pasture'],
    ['an oversized key', 'h'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'horsePastures'],
    ['the job as a building', 'herder'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['jobs', 'herders'],
    ['jobs', '__proto__'],
    ['stores', 'horse'],
    ['stores', 'constructor'],
  ] as const)('rejects an unknown key %s.%s', (field, key) => {
    const save = saved();
    const part = save.realm[field] as Record<string, unknown>;
    save.realm[field] = JSON.parse(
      JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Horse-pasture Chronicle line as plain text that loads back', () => {
    const r = played();
    const text = 'The first Horse pasture opens: herders raise horses, which the cavalry ride.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text =
        'The first Horse pasture opens: herders raise horses' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const growing: Realm = {
      ...r,
      buildings: { ...r.buildings, horsePasture: 1 },
      jobs: { ...r.jobs, herder: 2 },
      stores: { ...r.stores, horses: 20 },
    };
    expect(advance(parse(serialize(growing))!, 300).realm).toEqual(advance(growing, 300).realm);
  });

  it('keeps the horses a hostile save holds to the cap once it plays', () => {
    const over = parse(corrupt(['stores', 'horses'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.horses).toBe(storeCaps(over!).horses);
  });
});

describe('the Stable in a save (design §5, §21)', () => {
  it('round-trips a Stable and a recruit of cavalry, and a new game starts with none', () => {
    const r = played();
    const riding: Realm = {
      ...r,
      buildings: { ...r.buildings, barracks: 1, stable: 2 },
      stores: { ...r.stores, horses: 3, swords: 3 },
      training: [{ unit: 'cavalry', left: 2 }],
      army: { ...r.army, cavalry: 4 },
    };
    expect(parse(serialize(riding))).toEqual(riding);
    expect(createRealm(1).buildings.stable).toBe(0);
  });

  it('needs the Stable key in the buildings and its cool-off', () => {
    expect(parse(without(['buildings', 'stable']))).toBeNull();
    expect(parse(without(['refusedUntil', 'stable']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '1'],
    ['an array', [1]],
    ['past the limit', 1e301],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects a Stable count that is %s', (_, n) => {
    expect(parse(corrupt(['buildings', 'stable'], n))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['text with a bidi override', 'stable' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'sta' + String.fromCodePoint(0x200b) + 'ble'],
    ['an oversized key', 's'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'stables'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects an oversized or hostile cavalry recruit and army count', () => {
    for (const n of [-1, 1.5, null, '2', 1e301]) {
      expect(parse(corrupt(['army', 'cavalry'], n))).toBeNull();
    }
  });

  it('writes the first-Stable Chronicle line as plain text that loads back', () => {
    const r = played();
    const text =
      'The first Stable opens: the Barracks can now train cavalry from a horse and a sword.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text = 'The first Stable opens' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const riding: Realm = {
      ...r,
      buildings: { ...r.buildings, barracks: 1, stable: 1 },
      stores: { ...r.stores, horses: 5, swords: 5 },
    };
    const trained = train(riding, 'cavalry');
    expect(advance(parse(serialize(trained))!, 120).realm).toEqual(advance(trained, 120).realm);
  });
});

describe('the Brewery and ale in a save (design §3, §5, §7)', () => {
  /** A played realm with `n` Breweries standing and `jobs` changed, as a save string. */
  const withBrewery = (n: number, jobs: Partial<Realm['jobs']>) => {
    const r = played();
    return JSON.stringify(
      saved({ ...r, buildings: { ...r.buildings, brewery: n }, jobs: { ...r.jobs, ...jobs } }),
    );
  };

  it('round-trips ale, brewers and a Brewery, and a new game starts with none', () => {
    const r = played();
    const brewing: Realm = {
      ...r,
      buildings: { ...r.buildings, brewery: 2 },
      jobs: { ...r.jobs, brewer: 2 },
      stores: { ...r.stores, ale: 41.5 },
    };
    expect(parse(serialize(brewing))).toEqual(brewing);
    expect(createRealm(1).stores.ale).toBe(0);
    expect(createRealm(1).jobs.brewer).toBe(0);
    expect(createRealm(1).buildings.brewery).toBe(0);
    expect(createRealm(1).tavernSupply.ale).toBe(0);
  });

  it('needs every new key: the ale store, the brewer job, the Brewery, its cool-off, its cap count and the ale supply', () => {
    expect(parse(without(['stores', 'ale']))).toBeNull();
    expect(parse(without(['jobs', 'brewer']))).toBeNull();
    expect(parse(without(['buildings', 'brewery']))).toBeNull();
    expect(parse(without(['refusedUntil', 'brewery']))).toBeNull();
    expect(parse(without(['atCap', 'ale']))).toBeNull();
    expect(parse(without(['tavernSupply', 'ale']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects an ale store that is %s', (_, ale) => {
    expect(parse(corrupt(['stores', 'ale'], ale))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects an ale cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'ale'], n))).toBeNull();
  });

  it('keeps brewers within their places: one per Brewery', () => {
    expect(parse(withBrewery(1, { brewer: 1 }))).not.toBeNull();
    expect(parse(withBrewery(2, { brewer: 2 }))).not.toBeNull();
    expect(parse(withBrewery(1, { brewer: 2 }))).toBeNull();
    expect(parse(withBrewery(0, { brewer: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
    ['past the limit', 1e301],
  ])('rejects a brewer or Brewery count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'brewer'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'brewery'], n))).toBeNull();
  });

  it.each([
    ['text with a bidi override', 'brewery' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'brew' + String.fromCodePoint(0x200b) + 'ery'],
    ['an oversized key', 'b'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'breweries'],
    ['the job as a building', 'brewer'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['jobs', 'brewers'],
    ['jobs', '__proto__'],
    ['stores', 'beer'],
    ['stores', 'constructor'],
    ['tavernSupply', 'beer'],
    ['atCap', 'beer'],
  ] as const)('rejects an unknown key %s.%s', (field, key) => {
    const save = saved();
    const part = save.realm[field] as Record<string, unknown>;
    save.realm[field] = JSON.parse(
      JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-Brewery Chronicle line as plain text that loads back', () => {
    const r = played();
    const text = 'The first Brewery opens: brewers turn hops into ale, and the Taverns serve it.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text =
        'The first Brewery opens: brewers turn hops into ale' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const brewing: Realm = {
      ...r,
      buildings: { ...r.buildings, brewery: 1, hopFarm: 1 },
      jobs: { ...r.jobs, brewer: 1, hopper: 2 },
      stores: { ...r.stores, hops: 20, ale: 5 },
    };
    expect(advance(parse(serialize(brewing))!, 300).realm).toEqual(advance(brewing, 300).realm);
  });

  it('keeps the ale a hostile save holds to the cap once it plays', () => {
    const over = parse(corrupt(['stores', 'ale'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.ale).toBe(storeCaps(over!).ale);
  });

  it('keeps a huge Brewery and brewer count from breaking the first step', () => {
    const big = SAVE_LIMITS.count;
    const loaded = parse(withBrewery(big, { brewer: big }))!;
    expect(loaded).not.toBeNull();
    const next = tick(loaded, 0.25);
    for (const k of Object.keys(next.stores) as (keyof typeof next.stores)[])
      expect(Number.isFinite(next.stores[k])).toBe(true);
  });
});

describe('the Apple orchard and apples in a save (design §3, §5)', () => {
  /** A played realm with `orchards` Apple orchards standing and `jobs` changed, as a save string. */
  const withOrchard = (orchards: number, jobs: Partial<Realm['jobs']>) => {
    const r = played();
    return JSON.stringify(
      saved({
        ...r,
        buildings: { ...r.buildings, orchard: orchards },
        jobs: { ...r.jobs, ...jobs },
      }),
    );
  };

  it('round-trips apples, orchardists and an Apple orchard, and a new game starts with none', () => {
    const r = played();
    const picking: Realm = {
      ...r,
      buildings: { ...r.buildings, orchard: 2 },
      jobs: { ...r.jobs, orchardist: 3 },
      stores: { ...r.stores, apples: 41.5 },
    };
    expect(parse(serialize(picking))).toEqual(picking);
    expect(createRealm(1).stores.apples).toBe(0);
    expect(createRealm(1).jobs.orchardist).toBe(0);
    expect(createRealm(1).buildings.orchard).toBe(0);
  });

  it('needs every new key: the apples store, the orchardist job, the orchard, its cool-off and its cap count', () => {
    expect(parse(without(['stores', 'apples']))).toBeNull();
    expect(parse(without(['jobs', 'orchardist']))).toBeNull();
    expect(parse(without(['buildings', 'orchard']))).toBeNull();
    expect(parse(without(['refusedUntil', 'orchard']))).toBeNull();
    expect(parse(without(['atCap', 'apples']))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['NaN or Infinity (saved as null)', null],
    ['a string', '5'],
    ['past the limit', 1e301],
    ['an array', [3]],
    ['an object with a prototype key', JSON.parse('{"__proto__":{"polluted":true}}')],
  ])('rejects an apples store that is %s', (_, apples) => {
    expect(parse(corrupt(['stores', 'apples'], apples))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['past a year', 9],
    ['a string', '1'],
  ])('rejects an apples cap count that is %s', (_, n) => {
    expect(parse(corrupt(['atCap', 'apples'], n))).toBeNull();
  });

  it('keeps orchardists within their places: two per Apple orchard', () => {
    expect(parse(withOrchard(1, { orchardist: 2 }))).not.toBeNull();
    expect(parse(withOrchard(2, { orchardist: 4 }))).not.toBeNull();
    expect(parse(withOrchard(1, { orchardist: 3 }))).toBeNull();
    expect(parse(withOrchard(0, { orchardist: 1 }))).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['fractional', 0.5],
    ['NaN (saved as null)', null],
    ['a string', '1'],
    ['past the limit', 1e301],
  ])('rejects an orchardist or Apple orchard count that is %s', (_, n) => {
    expect(parse(corrupt(['jobs', 'orchardist'], n))).toBeNull();
    expect(parse(corrupt(['buildings', 'orchard'], n))).toBeNull();
  });

  it.each([
    ['text with a bidi override', 'orchard' + String.fromCodePoint(0x202e) + 'evil'],
    ['text with a zero-width space', 'orch' + String.fromCodePoint(0x200b) + 'ard'],
    ['an oversized key', 'o'.repeat(100_000)],
    ['a prototype key', '__proto__'],
    ['a constructor key', 'constructor'],
    ['the plural', 'orchards'],
    ['the job as a building', 'orchardist'],
  ])('rejects an unknown building key that is %s', (_, key) => {
    const save = saved();
    const part = save.realm.buildings as Record<string, unknown>;
    save.realm.buildings = JSON.parse(
      JSON.stringify(part).replace('{', `{${JSON.stringify(key)}:{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each([
    ['jobs', 'orchardists'],
    ['jobs', '__proto__'],
    ['stores', 'apple'],
    ['stores', 'constructor'],
  ] as const)('rejects an unknown key %s.%s', (field, key) => {
    const save = saved();
    const part = save.realm[field] as Record<string, unknown>;
    save.realm[field] = JSON.parse(
      JSON.stringify(part).replace('{', `{"${key}":{"polluted":true},`),
    );
    expect(parse(JSON.stringify(save))).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes the first-orchard Chronicle line as plain text that loads back', () => {
    const r = played();
    const text =
      'The first Apple orchard opens: orchardists pick apples, a second food, and a varied table lifts the mood.';
    const next: Realm = {
      ...r,
      chronicle: [...r.chronicle, { year: r.year, kind: 'buildings' as const, text }],
    };
    expect(parse(serialize(next))?.chronicle.at(-1)?.text).toBe(text);
  });

  it('rejects a Chronicle line that hides text with bidi or zero-width characters', () => {
    for (const code of [0x202e, 0x200b, 0x2066, 0xfeff]) {
      const r = played();
      const text =
        'The first Apple orchard opens: orchardists pick apples' + String.fromCodePoint(code) + '.';
      const line = { year: r.year, kind: 'buildings' as const, text };
      expect(parse(serialize({ ...r, chronicle: [...r.chronicle, line] }))).not.toEqual(
        expect.objectContaining({ chronicle: expect.arrayContaining([line]) }),
      );
    }
  });

  it('plays on from a load exactly as without one', () => {
    const r = played();
    const picking: Realm = {
      ...r,
      buildings: { ...r.buildings, orchard: 1 },
      jobs: { ...r.jobs, orchardist: 2 },
      stores: { ...r.stores, apples: 20 },
    };
    expect(advance(parse(serialize(picking))!, 300).realm).toEqual(advance(picking, 300).realm);
  });

  it('keeps the apples a hostile save holds to the cap once it plays', () => {
    const over = parse(corrupt(['stores', 'apples'], 1e9));
    expect(over).not.toBeNull();
    expect(tick(over!, 1).stores.apples).toBe(storeCaps(over!).apples);
  });
});
