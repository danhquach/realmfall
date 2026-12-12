import { describe, expect, it } from 'vitest';
import {
  CHAPEL,
  buildingDetail,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  DEMAND,
  FACTION_INFO,
  MOOD_TERMS,
  PETITION,
  PETITION_RULES,
  YEAR_SECONDS,
  canOrder,
  chapelShare,
  createRealm,
  everySecond,
  factionOf,
  grant,
  moodLine,
  moodTarget,
  moodTerms,
  order,
  orderCost,
  orderWork,
  petitionView,
  petitionsEverySecond,
  places,
  population,
  refuse,
  strikeFactor,
  tick,
  type Realm,
} from './realm.ts';
import { advance } from './loop.ts';
import { decide } from './sim.ts';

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
  return everySecond({
    ...base,
    idle: people,
    jobs: NOBODY,
    mood: 60,
    stores: { ...base.stores, grain: 100, wood: 0, ...stores },
    buildings: {
      ...Object.fromEntries(Object.keys(base.buildings).map((k) => [k, 0])),
      house: Math.floor(people / 5),
      wheatFarm: 8,
      ...built,
    } as Realm['buildings'],
    ...fields,
  });
}

/** The realm with mood under 50 for a whole year (§8). */
const low = (r: Realm): Realm => ({ ...r, mood: 40, lowMood: YEAR_SECONDS });

/** A realm of 15 whose Tavern serves everyone, mood low for a whole year (under 20, so no Mill petition joins in). */
const served = (people = 15, built: Partial<Realm['buildings']> = {}) =>
  low(village(people, { tavern: 1, ...built }, { flour: 50 }));

/** The value of the "Chapels" mood term, or 0 when it is not among the terms. */
const chapelled = (r: Realm) => moodTerms(r).find((t) => t.reason === 'Chapels')?.value ?? 0;

describe('the Chapel (§5)', () => {
  it('is a Civil building at 80 wood and 60 work, with no worker places and no requirement', () => {
    const r = createRealm(1);
    expect(CONSTRUCTION_INFO.chapel).toMatchObject({
      name: 'Chapel',
      category: 'civil',
      max: Infinity,
    });
    expect(CONSTRUCTIONS).toContain('chapel');
    expect(orderCost(r, 'chapel')).toEqual({ wood: 80 });
    expect(orderWork(r, 'chapel')).toBe(60);
    expect(canOrder(r, 'chapel')).toBe(true);
    expect(CONSTRUCTION_INFO.chapel.needs).toEqual([]);
    // No job is made at a Chapel: it adds no worker place of any kind.
    const built = { ...r, buildings: { ...r.buildings, chapel: 3 } };
    for (const job of Object.keys(r.jobs) as (keyof Realm['jobs'])[])
      expect(places(built, job)).toBe(places(r, job));
  });

  it('costs the same for every Chapel, however many stand', () => {
    const r = village(20, { chapel: 4 });
    expect(orderCost(r, 'chapel', 2)).toEqual({ wood: 160 });
    expect(orderWork(r, 'chapel')).toBe(60);
  });

  it('is a command or a granted petition, not something people plan for themselves (§6)', () => {
    const r = village(20, {}, { wood: 500 });
    expect(r.queue.map((o) => o.building)).not.toContain('chapel');
    expect(order(r, 'chapel').queue[0]).toMatchObject({ building: 'chapel', by: 'command' });
  });

  const buildOne = (r: Realm): Realm => {
    let next = order(r, 'chapel');
    for (let i = 0; i < 400 && next.queue.length > 0; i++) next = tick(next, 1);
    return next;
  };
  const buildings = (r: Realm) =>
    r.chronicle.filter((c) => c.kind === 'buildings').map((c) => c.text);

  it('is built like any building, and the first one has its own Chronicle line', () => {
    const r = buildOne(village(10, {}, { wood: 200 }));
    expect(r.buildings.chapel).toBe(1);
    expect(buildings(r)).toContain(
      'The first Chapel opens: the people gather there, and the realm is the happier for it.',
    );
  });

  it('writes the plain line for a second Chapel, and the first line only once', () => {
    const second = buildOne(village(10, { chapel: 1 }, { wood: 200 }));
    expect(second.buildings.chapel).toBe(2);
    expect(buildings(second)).toContain('Built a Chapel.');
    expect(buildings(second).some((t) => t.startsWith('The first Chapel'))).toBe(false);
  });

  it('shows what it covers in the Buildings tile', () => {
    expect(buildingDetail(village(10), 'chapel')).toBe('Mood for 0 people');
    expect(buildingDetail(village(10, { chapel: 2 }), 'chapel')).toBe('Mood for 80 people');
  });
});

describe('the mood term (§7)', () => {
  it('adds +10 × the share of people the Chapels cover, 40 people each', () => {
    expect(chapelled(village(10, { chapel: 1 }))).toBe(10);
    expect(chapelled(village(40, { chapel: 1 }))).toBe(10);
    expect(chapelled(village(80, { chapel: 1 }))).toBeCloseTo(5, 9);
    expect(chapelled(village(80, { chapel: 2 }))).toBe(10);
    expect(chapelled(village(80, { chapel: 5 }))).toBe(10);
    expect(chapelShare(village(60, { chapel: 1 }))).toBeCloseTo(40 / 60, 9);
    expect(CHAPEL.covers).toBe(40);
    expect(MOOD_TERMS.chapels).toBe(10);
  });

  it('raises the mood target by exactly 10 when the Chapels cover everyone', () => {
    const with1 = village(30, { chapel: 1 });
    const without = { ...with1, buildings: { ...with1.buildings, chapel: 0 } };
    expect(moodTarget(with1) - moodTarget(without)).toBeCloseTo(10, 9);
    const half = village(80, { chapel: 1 });
    expect(
      moodTarget(half) - moodTarget({ ...half, buildings: { ...half.buildings, chapel: 0 } }),
    ).toBeCloseTo(5, 9);
  });

  it('needs no keeper, no food and no supply: it works in a realm with nothing in store', () => {
    const bare = village(10, { chapel: 1, wheatFarm: 0 }, { grain: 0, flour: 0 });
    expect(chapelled(bare)).toBe(10);
  });

  it('shows no term with no Chapel, and none for an empty realm', () => {
    expect(chapelled(village(10))).toBe(0);
    expect(chapelShare({ ...village(10, { chapel: 1 }), jobs: NOBODY, idle: 0 })).toBe(0);
    expect(chapelled({ ...village(10, { chapel: 1 }), jobs: NOBODY, idle: 0 })).toBe(0);
  });

  it('shows "Chapels" in the mood line while it is one of the two biggest reasons', () => {
    const r = village(10, { chapel: 1 });
    expect(moodTerms(r).map((t) => t.reason)).toContain('Chapels');
    expect(moodLine(r)).toContain('Chapels');
    expect(moodLine(village(10))).not.toContain('Chapels');
  });

  it('lifts mood toward the target at 0.5 a second', () => {
    const r = village(10, { chapel: 1, house: 3 }, {}, { mood: 50 });
    const later = advance(r, 10).realm;
    expect(later.mood).toBeCloseTo(55, 6);
    const none = advance({ ...r, buildings: { ...r.buildings, chapel: 0 } }, 10).realm;
    expect(later.mood).toBeGreaterThan(none.mood);
  });

  it('counts soldiers, recruits and the sick among the people it covers, like every share', () => {
    const r = village(80, { chapel: 1 });
    expect(chapelShare({ ...r, army: { ...r.army, spearman: 20 }, idle: r.idle - 20 })).toBeCloseTo(
      0.5,
      9,
    );
  });
});

describe('the Chapel petition (§8)', () => {
  const opens = (r: Realm) => PETITION_RULES.chapel!.shortage(r);

  it('opens when mood has been under 50 for a whole year, the Taverns serve everyone and the Chapels cover fewer', () => {
    expect(opens(served())).toBe(true);
    expect(petitionsEverySecond(served()).petitions.map((p) => p.building)).toEqual(['chapel']);
  });

  it('needs the whole year: one second short does not open it', () => {
    expect(opens({ ...served(), lowMood: YEAR_SECONDS - 1 })).toBe(false);
  });

  it('does not open while mood is not low', () => {
    expect(opens({ ...served(), mood: 70, lowMood: 0 })).toBe(false);
  });

  it('leaves the Tavern first: nothing opens while the Taverns serve fewer than everyone', () => {
    const none = low(village(15));
    expect(opens(none)).toBe(false);
    expect(petitionsEverySecond(none).petitions.map((p) => p.building)).toEqual(['tavern']);
    // A Tavern with no keeper serves no one either.
    expect(opens({ ...served(), jobs: NOBODY, idle: 15 })).toBe(false);
  });

  it('does not open while the Chapels cover everyone, and does with one person more', () => {
    expect(opens(served(40, { chapel: 1, house: 8 }))).toBe(false);
    expect(opens(low(village(41, { tavern: 1, chapel: 1 }, { flour: 500 })))).toBe(false);
    // The Tavern serves 30: a 41st person leaves it short, so the rule waits for the Tavern too.
    expect(chapelShare(village(41, { chapel: 1 }))).toBeLessThan(1);
  });

  it('opens again for another Chapel as the realm outgrows its Chapels', () => {
    const grown = low(village(30, { tavern: 1, chapel: 0 }, { flour: 500 }));
    expect(opens(grown)).toBe(true);
    const two = low(village(30, { tavern: 1, chapel: 1 }, { flour: 500 }));
    expect(chapelShare(two)).toBe(1);
    expect(opens(two)).toBe(false);
  });

  it('says what it gives, which faction asks, and asks for a Chapel', () => {
    const r = petitionsEverySecond({ ...served(), stores: { ...served().stores, wood: 500 } });
    const view = petitionView(r).find((p) => p.building === 'chapel')!;
    expect(view.label).toBe('Chapel');
    expect(view.cost).toEqual({ wood: 80 });
    expect(view.faction).toBe('Faithful');
    expect(view.gives).toBe('Mood for up to 40 people, and a plague halved');
    expect(view.blocked).toBeNull();
    expect(r.chronicle.map((c) => c.text)).toContain(
      'People petition for Chapel: 2 of 15 ask for it.',
    );
  });

  it('waiting lowers the mood target like any petition, with its reason', () => {
    const r = petitionsEverySecond(served());
    expect(moodTerms(r).map((t) => t.reason)).toContain('Chapel petition waiting');
  });

  it('is granted into the queue, and the faithful ask for more', () => {
    const r = petitionsEverySecond({ ...served(), stores: { ...served().stores, wood: 500 } });
    const granted = grant(r, 'chapel');
    expect(granted.queue.map((o) => [o.building, o.by])).toContainEqual(['chapel', 'petition']);
    expect(granted.petitions).toEqual([]);
    expect(granted.factions.faithful.demand).toBe(1);
    expect(granted.factions.farmers.demand).toBe(0);
    expect(moodTerms(granted).map((t) => t.reason)).toContain('Faithful demand more');
  });

  it('is refused with the 5-year cool-off, and nothing opens again within it', () => {
    const r = petitionsEverySecond(served());
    const refused = refuse(r, 'chapel');
    expect(refused.refusedUntil.chapel).toBe(refused.time + PETITION.coolOff);
    expect(petitionsEverySecond(low(refused)).petitions.map((p) => p.building)).not.toContain(
      'chapel',
    );
  });

  it('opens no second petition while a Chapel is queued', () => {
    const queued = order({ ...served(), stores: { ...served().stores, wood: 500 } }, 'chapel');
    expect(petitionsEverySecond(queued).petitions.map((p) => p.building)).not.toContain('chapel');
  });

  it('closes when the shortage ends: mood back at 50 withdraws it, with no mood change', () => {
    let r = petitionsEverySecond(served());
    expect(r.petitions.map((p) => p.building)).toEqual(['chapel']);
    r = { ...r, mood: 70 };
    for (let i = 0; i < 8; i++) r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.petitions).toEqual([]);
    expect(r.lowMood).toBe(0);
    expect(r.mood).toBe(70);
    expect(r.chronicle.map((c) => c.text)).toContain(
      'The Chapel petition is withdrawn: no one backs it now.',
    );
  });

  it('closes when the Chapels come to cover everyone, backers falling 1 every 4 seconds', () => {
    let r = petitionsEverySecond(served());
    r = { ...r, buildings: { ...r.buildings, chapel: 1 } };
    expect(opens(r)).toBe(false);
    for (let i = 0; i < 8; i++) r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.petitions.map((p) => p.building)).not.toContain('chapel');
  });

  it('opens through tick() once mood has stayed under 50 for a year in a realm the Tavern serves', () => {
    // 15 people in 3 Houses are crowded (target 40 plus the Tavern's 20 would hold them up): with no Tavern food
    // the Tavern serves no one, so give it flour and make the realm unhappy another way, with a waiting petition.
    let r: Realm = village(15, { tavern: 1, house: 3 }, { flour: 500, grain: 500 }, { mood: 30 });
    r = { ...r, petitions: [{ building: 'mill', backers: 15, timer: 0, waited: 0 }] };
    const chapel = (x: Realm) => x.petitions.some((p) => p.building === 'chapel');
    for (let i = 0; i < 400 && !chapel(r); i++)
      r = tick({ ...r, mood: Math.min(r.mood, 40) }, 0.25);
    expect(chapel(r)).toBe(true);
    expect(r.lowMood).toBeGreaterThanOrEqual(YEAR_SECONDS);
  });

  it('opens no Chapel petition while away: mood is held, the count waits (§11)', () => {
    const r = served();
    expect(petitionsEverySecond(r, true).petitions).toEqual([]);
    expect(petitionsEverySecond(r, true).lowMood).toBe(r.lowMood);
    expect(petitionsEverySecond(r).petitions.map((p) => p.building)).toEqual(['chapel']);
  });
});

describe('the faithful (§8)', () => {
  it('are the third faction: the Chapel petition is theirs, and they weigh 0.1 of the work', () => {
    expect(factionOf('chapel')).toBe('faithful');
    expect(FACTION_INFO.faithful).toEqual({ name: 'Faithful', weight: 0.1 });
    const total = Object.values(FACTION_INFO).reduce((n, f) => n + f.weight, 0);
    expect(total).toBeLessThan(1);
  });

  it('slow every job by their weight on strike, and a strike of all three still leaves some work', () => {
    const r = createRealm(1);
    const on = (f: 'farmers' | 'craftsmen' | 'faithful') => ({
      ...r,
      factions: { ...r.factions, [f]: { demand: 0, calm: 0, strike: 5 } },
    });
    expect(strikeFactor(on('faithful'))).toBeCloseTo(0.9, 9);
    const all = {
      ...r,
      factions: {
        farmers: { demand: 0, calm: 0, strike: 5 },
        craftsmen: { demand: 0, calm: 0, strike: 5 },
        faithful: { demand: 0, calm: 0, strike: 5 },
      },
    };
    expect(strikeFactor(all)).toBeCloseTo(0.1, 9);
    expect(strikeFactor(all)).toBeGreaterThan(0);
  });

  it('strike when the Chapel petition waits 20 years', () => {
    let r = petitionsEverySecond(served());
    r = { ...r, petitions: r.petitions.map((p) => ({ ...p, waited: DEMAND.strikeAfter - 1 })) };
    r = petitionsEverySecond({ ...r, time: r.time + 1 });
    expect(r.factions.faithful.strike).toBe(DEMAND.strike);
    expect(r.chronicle.map((c) => c.text)).toContain(
      'The Faithful stop working: their petition has waited too long.',
    );
  });

  it('conflict with the Mill and the Mine, which lean on the same builders: granting one refuses the other', () => {
    const base = village(30, { tavern: 1 }, { flour: 500, wood: 500 });
    const r = low({
      ...base,
      petitions: [
        { building: 'mill', backers: 5, timer: 0, waited: 0 },
        { building: 'chapel', backers: 5, timer: 0, waited: 0 },
      ],
    });
    const view = petitionView(r).find((p) => p.building === 'chapel')!;
    expect(view.blocks).toEqual(['Mill']);
    const granted = grant(r, 'chapel');
    expect(granted.petitions).toEqual([]);
    expect(granted.chronicle.map((c) => c.text)).toContain(
      'The Mill petition is refused: the Chapel was granted and both need the same stock.',
    );
  });

  it('do not conflict with the Tavern: both can be granted', () => {
    const base = village(30, { tavern: 1 }, { flour: 500, wood: 500 });
    const r = {
      ...base,
      petitions: [
        { building: 'tavern' as const, backers: 5, timer: 0, waited: 0 },
        { building: 'chapel' as const, backers: 5, timer: 0, waited: 0 },
      ],
    };
    expect(petitionView(r).every((p) => p.blocks.length === 0)).toBe(true);
    expect(grant(r, 'chapel').petitions.map((p) => p.building)).toEqual(['tavern']);
  });
});

describe('balance: mood with Chapels and without (§7, §8, §18)', () => {
  /** Mean mood over `years` years of a judged run; the Chapel petition is dropped unanswered when `chapels` is false. */
  function meanMood(
    seed: number,
    chapels: boolean,
    years = 100,
  ): { mood: number; chapels: number } {
    let r = createRealm(seed);
    let sum = 0;
    const seconds = years * YEAR_SECONDS;
    for (let s = 0; s < seconds; s++) {
      r = advance(decide(r, 'judged'), 1).realm;
      if (!chapels) r = { ...r, petitions: r.petitions.filter((p) => p.building !== 'chapel') };
      sum += r.mood;
    }
    return { mood: sum / seconds, chapels: r.buildings.chapel };
  }

  it('is better with Chapels than without on seeds 1 to 5: no seed worse, the mean up by at least 1 point', () => {
    let gain = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const yes = meanMood(seed, true);
      const no = meanMood(seed, false);
      expect(no.chapels, `seed ${seed}`).toBe(0);
      expect(yes.mood, `seed ${seed}`).toBeGreaterThanOrEqual(no.mood);
      gain += yes.mood - no.mood;
    }
    expect(gain / 5).toBeGreaterThanOrEqual(1);
  });

  it('is 10 points better in a realm of 120 that the Chapels cover, settled over 30 years', () => {
    const base = village(
      120,
      { tavern: 4, house: 24, chapel: 0 },
      { flour: 5000, grain: 5000 },
      { mood: 50 },
    );
    const covered = { ...base, buildings: { ...base.buildings, chapel: 3 } };
    const settle = (r: Realm) => advance(r, 30 * YEAR_SECONDS).realm.mood;
    const gap = settle(covered) - settle(base);
    expect(gap).toBeGreaterThanOrEqual(9.9);
    expect(population(covered)).toBe(120);
  });
});
