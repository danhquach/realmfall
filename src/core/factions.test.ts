import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  awayFrom,
  createRealm,
  STRIKE,
  FACTION_INFO,
  FACTIONS,
  factionOf,
  factionsEverySecond,
  order,
  PETITION_RULES,
  PETITIONABLE,
  petitionsEverySecond,
  petitionView,
  population,
  strikeFactor,
  workSpeed,
  YEAR_SECONDS,
  type Construction,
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

/** One open petition of `backers` backers, as the checks leave it. */
const ask = (building: Construction, backers: number) => ({
  building,
  backers,
  timer: 0,
  waited: 0,
});

/**
 * 40 people, mood 50, wood and ore to pay for anything, and a Mine and a Mill standing so
 * their own shortages stay closed: only the petitions a test lists are open.
 */
const court = (open: [Construction, number][], fields: Partial<Realm> = {}): Realm => {
  const base = createRealm(1);
  return {
    ...base,
    buildings: { ...base.buildings, mill: 2, mine: 3, bakery: 4, blacksmith: 1, tavern: 1 },
    stores: { ...base.stores, wood: 150, ore: 100, flour: 0 },
    idle: 40,
    jobs: NOBODY,
    mood: 50,
    petitions: open.map(([b, n]) => ask(b, n)),
    ...fields,
  };
};

const lines = (r: Realm) => r.chronicle.filter((c) => c.kind === 'petitions').map((c) => c.text);

describe('factions (design §8)', () => {
  it('puts every petition in a faction, and gives every faction a petition', () => {
    for (const c of PETITIONABLE) expect(factionOf(c), c).toBeDefined();
    for (const f of FACTIONS)
      expect(
        PETITIONABLE.some((c) => factionOf(c) === f),
        f,
      ).toBe(true);
    expect(PETITIONABLE.map((c) => factionOf(c))).toEqual([
      'craftsmen',
      'farmers',
      'craftsmen',
      'farmers',
      'farmers',
      'craftsmen',
      'craftsmen',
      'farmers',
      'farmers',
      'faithful',
      'craftsmen',
    ]);
  });

  it('names no faction for a building no one petitions for', () => {
    expect(factionOf('market')).toBeUndefined();
    expect(factionOf('wall')).toBeUndefined();
    expect(Object.keys(PETITION_RULES).every((c) => factionOf(c as Construction))).toBe(true);
  });
});

describe('a petition row shows who asks and why (§8, §14)', () => {
  it('names the building, the faction, the backers and the reason, and nothing to answer', () => {
    const view = petitionView(court([['mill', 4]]))[0]!;
    expect(view).toMatchObject({
      building: 'mill',
      name: 'Mill',
      faction: 'Farmers',
      backers: 4,
      people: 40,
      why: PETITION_RULES.mill!.why,
    });
    expect(Object.keys(view).sort()).not.toContain('blocks');
    expect(Object.keys(view).sort()).not.toContain('blocked');
  });

  it('gives every petitionable building a reason of its own', () => {
    const why = PETITIONABLE.map((c) => PETITION_RULES[c]!.why);
    expect(why.every((w) => w.length > 0)).toBe(true);
    expect(new Set(why).size).toBe(why.length);
  });

  it('leaves two petitions of different factions open side by side, with no refusal', () => {
    const r = court([
      ['mill', 8],
      ['mine', 4],
    ]);
    expect(petitionView(r).map((v) => [v.building, v.faction])).toEqual([
      ['mill', 'Farmers'],
      ['mine', 'Craftsmen'],
    ]);
    const ordered = order({ ...r, stores: { ...r.stores, wood: 500 } }, 'mine');
    expect(ordered.petitions.map((p) => p.building)).toEqual(['mill']);
    expect(lines(ordered)).toEqual(['The Mine petition is fulfilled: it was ordered.']);
  });
});

describe('a faction ignored too long strikes (§8)', () => {
  /** A realm with a Mill petition (Farmers) open and nothing else asked. */
  const waiting = (waited = 0): Realm =>
    court([['mill', 4]], { petitions: [{ ...ask('mill', 4), waited }] });

  it('counts a second of waiting for each open petition, once a second', () => {
    let r = waiting();
    r = factionsEverySecond(r);
    expect(r.petitions[0]!.waited).toBe(1);
  });

  it('sends its faction on strike when the petition has waited 20 years, and the count starts over', () => {
    const r = factionsEverySecond(waiting(STRIKE.after - 1));
    expect(r.factions.farmers.strike).toBe(STRIKE.lasts);
    expect(r.factions.craftsmen.strike).toBe(0);
    expect(r.petitions[0]!.waited).toBe(0);
    expect(lines(r)).toContain('The Farmers stop working: their petition has waited too long.');
  });

  it('does not strike a second early', () => {
    const r = factionsEverySecond(waiting(STRIKE.after - 2));
    expect(r.factions.farmers.strike).toBe(0);
  });

  it("slows every job by the faction's share of the work while it lasts", () => {
    const r = court([]);
    expect(strikeFactor(r)).toBe(1);
    const farmers = {
      ...r,
      factions: { ...r.factions, farmers: { strike: 5 } },
    };
    expect(strikeFactor(farmers)).toBeCloseTo(1 - FACTION_INFO.farmers.weight);
    expect(workSpeed(farmers)).toBeCloseTo(workSpeed(r) * (1 - FACTION_INFO.farmers.weight));
    const both = {
      ...r,
      factions: {
        ...r.factions,
        farmers: farmers.factions.farmers,
        craftsmen: { strike: 1 },
      },
    };
    expect(strikeFactor(both)).toBeCloseTo(
      1 - FACTION_INFO.farmers.weight - FACTION_INFO.craftsmen.weight,
    );
    expect(strikeFactor(both)).toBeGreaterThan(0);
  });

  it('really costs food: a striking farmers faction makes less grain', () => {
    const r = court([], {
      idle: 0,
      jobs: { ...NOBODY, farmer: 6 },
      stores: { ...createRealm(1).stores, grain: 100 },
    });
    const striking = {
      ...r,
      factions: { ...r.factions, farmers: { strike: 5 } },
    };
    expect(advance(striking, 4).realm.stores.grain).toBeLessThan(advance(r, 4).realm.stores.grain);
  });

  it('ends after 2 years: the Farmers go back to work, said in the Chronicle', () => {
    let r = factionsEverySecond(waiting(STRIKE.after - 1));
    for (let i = 0; i < STRIKE.lasts - 1; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(1);
    r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(0);
    expect(lines(r)).toContain('The Farmers go back to work.');
  });

  it('does not restart a strike that is running', () => {
    let r = factionsEverySecond(waiting(STRIKE.after - 1));
    r = { ...r, petitions: [{ ...r.petitions[0]!, waited: STRIKE.after - 1 }] };
    r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(STRIKE.lasts - 1);
  });

  it('is ended for good by answering: an ordered building closes its petition, so it waits no longer', () => {
    const r = order(waiting(STRIKE.after - 5), 'mill');
    expect(r.petitions).toEqual([]);
    expect(factionsEverySecond(r).factions.farmers.strike).toBe(0);
  });

  it('is not triggered by a faction whose petition was answered in time', () => {
    let r = waiting();
    for (let i = 0; i < 100; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(0);
  });

  it('opens petitions with no wait', () => {
    const r = {
      ...createRealm(1),
      stores: { ...createRealm(1).stores, wood: 200 },
      atCap: { ...createRealm(1).atCap, wood: YEAR_SECONDS },
      idle: 20,
    };
    const opened = petitionsEverySecond({ ...r, stores: { ...r.stores, ore: 0 } });
    for (const p of opened.petitions) expect(p.waited).toBe(0);
  });
});

describe('away: petitions wait (§8, §11)', () => {
  const asked = () =>
    court(
      [
        ['mill', 8],
        ['mine', 4],
      ],
      {
        factions: {
          ...createRealm(1).factions,
          craftsmen: { strike: 7 },
        },
      },
    );

  it('leaves both petitions open and unanswered through hours away', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.petitions.map((p) => p.building).sort()).toEqual(['mill', 'mine']);
    expect(away.queue.some((o) => o.by === 'command')).toBe(false);
  });

  it('keeps their backers and waits: none counts toward a strike, none resolves itself', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.petitions).toEqual(before.petitions);
    expect(away.factions.farmers.strike).toBe(0);
  });

  it('holds mood (§11) and lets a strike run down', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.factions.craftsmen).toEqual({ strike: 0 });
    expect(away.mood).toBe(before.mood);
    expect(population(away)).toBeGreaterThan(0);
  });

  it('lets a strike under way run down while away: 8 hours later work is back to normal, the petitions still open and unanswered (§8, §11)', () => {
    const before = {
      ...asked(),
      factions: {
        ...createRealm(1).factions,
        farmers: { strike: STRIKE.lasts },
      },
    };
    expect(strikeFactor(before)).toBeLessThan(1);
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.factions.farmers.strike).toBe(0);
    expect(strikeFactor(away)).toBe(1);
    expect(workSpeed({ ...away, mood: 50 })).toBe(1);
    expect(away.petitions.map((p) => p.building).sort()).toEqual(['mill', 'mine']);
    expect(away.petitions.every((p) => p.waited === 0)).toBe(true);
    // The end is written to the Chronicle when it happens, 2 years in; over 8 hours the Chronicle's 200-line cap
    // (§12) rolls it off, so it is checked on a short absence.
    const short = advance(before, 60, awayFrom(before)).realm;
    expect(short.factions.farmers.strike).toBe(0);
    expect(lines(short)).toContain('The Farmers go back to work.');
  });

  it('is answered on return, when the player chooses: ordering the building fulfils the petition', () => {
    const before = asked();
    const away = advance(before, 3600, awayFrom(before)).realm;
    expect(petitionView(away).map((v) => v.faction)).toEqual(['Farmers', 'Craftsmen']);
    expect(order(away, 'mill').petitions.map((p) => p.building)).toEqual(['mine']);
  });
});
