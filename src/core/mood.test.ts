import { describe, expect, it } from 'vitest';
import { catchUp } from './loop.ts';
import {
  BAND_INFO,
  bandLine,
  buildRate,
  chronicle,
  createRealm,
  isFallen,
  LEAVING_LINE,
  MOOD,
  moodBand,
  moodLine,
  moodReasons,
  moodTarget,
  moodTerms,
  population,
  rates,
  tick,
  type Realm,
} from './realm.ts';
import { parse, serialize } from './save.ts';

/**
 * Runs `seconds` of 0.25 s ticks with the clock rewound before each, so no
 * year or event lands: for tests of mood alone.
 */
const untimed = (realm: Realm, seconds: number): Realm => {
  for (let t = 0; t < seconds; t += 0.25) realm = tick({ ...realm, time: 0 }, 0.25);
  return realm;
};

/** `people` idle people, fed for ages, in `houses` Houses (5 each), with mood `mood`. */
const village = (people: number, houses: number, mood: number = MOOD.start): Realm => ({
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
    house: houses,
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
  mood,
});

const lines = (r: Realm) => r.chronicle.map((c) => c.text);

describe('mood bands (design §7)', () => {
  it('starts at 60, Content', () => {
    const realm = createRealm(1);
    expect(realm.mood).toBe(60);
    expect(moodBand(realm.mood)).toBe('content');
    expect(moodLine(realm)).toBe('Mood 60, Content');
  });

  it.each([
    [100, 'joyful'],
    [80, 'joyful'],
    [79.99, 'content'],
    [50, 'content'],
    [49.99, 'unhappy'],
    [25, 'unhappy'],
    [24.99, 'angry'],
    [0, 'angry'],
  ] as const)('mood %d is %s', (mood, band) => {
    expect(moodBand(mood)).toBe(band);
  });

  it('has the design growth and work factors', () => {
    expect(BAND_INFO.joyful).toMatchObject({ growth: 1.5, work: 1.1 });
    expect(BAND_INFO.content).toMatchObject({ growth: 1, work: 1 });
    expect(BAND_INFO.unhappy).toMatchObject({ growth: 0.5, work: 0.85 });
    expect(BAND_INFO.angry).toMatchObject({ growth: 0, work: 0.7 });
  });
});

describe('mood target (design §7)', () => {
  it('is 50 with no term', () => {
    const realm = village(10, 3);
    expect(moodTerms(realm)).toEqual([]);
    expect(moodTarget(realm)).toBe(50);
  });

  it('adds 20 × the share of food eaten as bread', () => {
    // 10 people eat 5 food/s: 1 bread covers it all.
    const all = { ...village(10, 3), stores: { ...village(10, 3).stores, bread: 100 } };
    expect(moodTarget(all)).toBeCloseTo(70);
    expect(moodReasons(all)).toEqual(['eating bread']);
    // 0.5 bread (2.5 food) of 5: half eaten as bread (+10), the rest as grain: two kinds of food, +5 for variety.
    const some = { ...village(10, 3), stores: { ...village(10, 3).stores, bread: 0.5 } };
    expect(moodTarget(some)).toBeCloseTo(65);
    // Flour is not food, so it lifts no mood.
    const floury = { ...village(10, 3), stores: { ...village(10, 3).stores, flour: 100 } };
    expect(moodTarget(floury)).toBeCloseTo(50);
  });

  it('takes 40 × the shortfall', () => {
    const starving = { ...village(10, 3), stores: { ...village(10, 3).stores, grain: 0 } };
    expect(moodTarget(starving)).toBe(10);
    expect(moodReasons(starving)).toEqual(['hungry']);
  });

  it('takes 10 while population is at or over housing', () => {
    expect(moodTarget(village(14, 3))).toBe(50);
    expect(moodTarget(village(15, 3))).toBe(40);
    expect(moodReasons(village(15, 3))).toEqual(['crowded']);
  });

  it('takes 1 per 10 people past the first 30, at most 30', () => {
    expect(moodTarget(village(39, 100))).toBe(50);
    // A realm that never grants flour or Taverns sinks to Unhappy from 40 people.
    expect(moodTarget(village(40, 100))).toBe(49);
    expect(moodBand(moodTarget(village(40, 100)))).toBe('unhappy');
    expect(moodTarget(village(330, 100))).toBe(20);
    expect(moodTarget(village(5000, 2000))).toBe(20);
  });

  it('stays within 0 to 100', () => {
    // Starving (−40), crowded (−10) and large (−30): 50 − 80 is held at 0.
    const worst = { ...village(400, 10), stores: { ...village(400, 10).stores, grain: 0 } };
    expect(moodTarget(worst)).toBe(0);
  });

  it('gives the two biggest reasons, biggest first', () => {
    // Crowded (−10) and 130 people (−10), then hungry at a small shortfall.
    const realm: Realm = {
      ...village(120, 26),
      jobs: {
        farmer: 10,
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
    const terms = moodTerms(realm);
    expect(terms.map((t) => t.reason)).toEqual(['hungry', 'crowded', 'a large realm']);
    expect(moodReasons(realm)).toHaveLength(2);
    expect(moodLine({ ...village(60, 12), mood: 46.7 })).toBe(
      'Mood 46, Unhappy: crowded, a large realm',
    );
  });
});

describe('waiting petitions rank as one reason (design §7)', () => {
  const waiting = (
    buildings: ('mill' | 'bakery' | 'mine' | 'tavern' | 'blacksmith')[],
    demand = 0,
  ): Realm => {
    const base = village(100, 100);
    return {
      ...base,
      petitions: buildings.map((building) => ({ building, backers: 12, timer: 0, waited: 0 })),
      factions: {
        ...base.factions,
        craftsmen: { ...base.factions.craftsmen, demand },
      },
    };
  };

  it('puts 5 petitions at a share of 0.12 ahead of a smaller demand term', () => {
    const realm = waiting(['mill', 'bakery', 'mine', 'tavern', 'blacksmith'], 3);
    const terms = moodTerms(realm);
    expect(terms.map((t) => t.reason)).toContain('Craftsmen demand more');
    expect(moodReasons(realm)).toEqual(['5 petitions waiting', 'a large realm']);
    expect(moodLine({ ...realm, mood: 46 })).toBe(
      'Mood 46, Unhappy: 5 petitions waiting, a large realm',
    );
  });

  it('sums the terms, so the target is the same as with the terms apart', () => {
    const realm = waiting(['mill', 'bakery', 'mine', 'tavern', 'blacksmith'], 3);
    const apart = moodTerms(realm).reduce((s, t) => s + t.value, 50);
    expect(moodTarget(realm)).toBeCloseTo(apart);
    expect(apart).toBeCloseTo(50 - 12 - 7 - 3, 5);
  });

  it('names the building for one petition, and counts two or more', () => {
    expect(moodReasons(waiting(['mill']))).toContain('Mill petition waiting');
    expect(moodReasons(waiting(['mill', 'mine']))).toContain('2 petitions waiting');
    expect(moodReasons(waiting([])).some((r) => /petition/.test(r))).toBe(false);
  });
});

describe('mood over time (design §7)', () => {
  it('moves toward its target by 0.5 a second without passing it', () => {
    const realm = village(10, 20, 60);
    expect(untimed(realm, 4).mood).toBeCloseTo(58);
    expect(untimed(realm, 30).mood).toBe(50);
    expect(untimed(village(10, 3, 20), 10).mood).toBeCloseTo(25);
  });

  it('writes a change of band to the Chronicle once', () => {
    const falling = untimed(village(15, 3, 51), 10);
    expect(lines(falling).filter((l) => l.startsWith('Mood'))).toEqual(['Mood falls to Unhappy.']);
    expect(falling.chronicle.at(-1)!.kind).toBe('realm');
    const rising = untimed(village(10, 3, 49), 10);
    expect(lines(rising).filter((l) => l.startsWith('Mood'))).toEqual(['Mood rises to Content.']);
  });

  it('scales growth by the band (Joyful × 1.5, Unhappy × 0.5)', () => {
    // Held in band by the flour term (Joyful) and a large realm (Unhappy).
    const flour = {
      grain: 300,
      flour: 150,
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
    const joyful = { ...village(10, 20, 90), stores: flour };
    expect(population(untimed(joyful, 2.75))).toBe(11);
    const content = village(10, 20, 60);
    expect(population(untimed(content, 3.75))).toBe(10);
    expect(population(untimed(content, 4))).toBe(11);
    const unhappy = village(40, 20, 40);
    expect(population(untimed(unhappy, 7.75))).toBe(40);
    expect(population(untimed(unhappy, 8))).toBe(41);
  });

  it('scales every job and builder work by the work speed, farming included', () => {
    const working: Realm = {
      ...village(0, 3),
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
        builder: 2,
        fletcher: 0,
        armourer: 0,
      },
    };
    const at = (mood: number) => ({ ...working, mood });
    // 4 farmers grow 6 grain/s at × 1; 8 people eat 4.
    expect(rates(at(60)).grain).toBeCloseTo(2);
    expect(rates(at(40)).grain).toBeCloseTo(6 * 0.85 - 4);
    expect(rates(at(90)).wood).toBeCloseTo(1.6 * 1.1);
    expect(rates(at(10)).wood).toBeCloseTo(1.6 * 0.7);
    expect(buildRate(at(60))).toBe(2);
    expect(buildRate(at(40))).toBeCloseTo(1.7);
  });

  it('while Angry, sends one person away every 8 s, idle first, and stops growth', () => {
    const angry: Realm = {
      ...village(3, 20, 0),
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
    expect(population(untimed(angry, 7.75))).toBe(5);
    const later = untimed(angry, 8);
    expect(population(later)).toBe(4);
    expect(later.idle).toBe(2);
    expect(untimed(angry, 24)).toMatchObject({ idle: 0, jobs: { farmer: 2 } });
  });

  it('notes in the Chronicle, once per spell of Angry, that people are leaving (§7)', () => {
    const angry = village(6, 20, 7);
    const noted = (r: Realm) => r.chronicle.filter((c) => c.text === LEAVING_LINE).length;
    expect(noted(untimed(angry, 7.75))).toBe(0);
    expect(noted(untimed(angry, 8))).toBe(1);
    expect(untimed(angry, 8).chronicle.at(-1)).toMatchObject({ kind: 'realm', text: LEAVING_LINE });
    // Three departures, one line.
    expect(population(untimed(angry, 24))).toBe(3);
    expect(noted(untimed(angry, 24))).toBe(1);
  });

  it('says it again when the mood falls into Angry a second time', () => {
    let realm = untimed(village(6, 20, 7), 8);
    expect(realm.chronicle.filter((c) => c.text === LEAVING_LINE)).toHaveLength(1);
    // The mood climbed out and fell in again (its own line is what ends a spell).
    realm = chronicle(realm, 'realm', bandLine('unhappy', 'angry'));
    realm = untimed(realm, 9);
    expect(realm.chronicle.filter((c) => c.text === LEAVING_LINE)).toHaveLength(2);
  });

  it('ends a realm that stays Angry: it falls and stands still', () => {
    // Starving and Angry, so the target holds it there.
    const angry: Realm = {
      ...village(3, 20, 0),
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
    const fallen = untimed(angry, 30);
    expect(isFallen(fallen)).toBe(true);
    expect(lines(fallen).at(-1)).toBe('Hearthmoor has fallen: everyone has left.');
    expect(tick(fallen, 60)).toBe(fallen);
  });

  it('is held while away: no band change and no one leaves from mood (§11)', () => {
    // Fed by 4 farmers, so only mood could move people.
    const angry: Realm = {
      ...village(6, 20, 10),
      jobs: {
        farmer: 4,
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
      unrest: 7,
    };
    const away = catchUp(angry, 3600);
    expect(away.mood).toBe(10);
    // The held band still rules growth: Angry, so no one arrives either.
    expect(population(away)).toBe(10);
    expect(lines(away).some((l) => l.startsWith('Mood'))).toBe(false);
    // An absence under a minute is live play: mood moves and people leave.
    const reload = catchUp(angry, 30);
    expect(reload.mood).toBeGreaterThan(10);
    expect(population(reload)).toBeLessThan(10);
  });

  it('reads food quality over a whole second, however the step is split', () => {
    // 0.5 flour is 30% of a second's food for 10 people: target 56, not 70.
    const scrap = { ...village(10, 20, 60), stores: { ...village(10, 20).stores, flour: 0.5 } };
    expect(tick({ ...scrap, time: 0 }, 0.25).mood).toBeCloseTo(59.875);
  });

  it('banks nothing once Angry departures and hunger empty the realm', () => {
    const last: Realm = {
      ...village(1, 20, 0),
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
      hunger: 3.9,
      unrest: 7.9,
    };
    const fallen = tick({ ...last, time: 0 }, 0.25);
    expect(isFallen(fallen)).toBe(true);
    expect(fallen.unrest).toBe(0);
    expect(parse(serialize(fallen))).toEqual(fallen);
  });

  it('survives a save round trip', () => {
    const realm = untimed({ ...village(10, 20, 10), unrest: 3 }, 2);
    expect(parse(serialize(realm))).toEqual(realm);
  });
});
