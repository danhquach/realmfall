import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  awayFrom,
  cancelOrder,
  conflictsWith,
  createRealm,
  DEMAND,
  demandTerms,
  FACTION_INFO,
  FACTIONS,
  factionOf,
  factionsEverySecond,
  grant,
  moodTarget,
  moodTerms,
  order,
  PETITION,
  PETITION_RULES,
  PETITIONABLE,
  petitionsEverySecond,
  petitionView,
  population,
  refuse,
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
    expect(factionOf('house')).toBeUndefined();
    expect(factionOf('wall')).toBeUndefined();
    expect(Object.keys(PETITION_RULES).every((c) => factionOf(c as Construction))).toBe(true);
  });

  it('keeps a faction clear of its own: petitions of one faction never conflict', () => {
    expect(conflictsWith(['mill', 'bakery', 'tavern'], 'mill')).toEqual([]);
    expect(conflictsWith(['mine', 'blacksmith', 'storehouse'], 'mine')).toEqual([]);
  });

  it('conflicts across factions over the wood in store and over the builders (table of §8)', () => {
    const all = [...PETITIONABLE];
    expect(conflictsWith(all, 'mill')).toEqual(['mine', 'chapel']);
    expect(conflictsWith(all, 'mine')).toEqual(['mill', 'chapel']);
    expect(conflictsWith(all, 'chapel')).toEqual(['mill', 'mine']);
    expect(conflictsWith(all, 'bakery')).toEqual(['blacksmith', 'storehouse']);
    expect(conflictsWith(all, 'brewery')).toEqual(['blacksmith', 'storehouse']);
    expect(conflictsWith(all, 'tavern')).toEqual(['blacksmith', 'storehouse']);
    expect(conflictsWith(all, 'blacksmith')).toEqual(['bakery', 'brewery', 'tavern']);
    expect(conflictsWith(all, 'storehouse')).toEqual(['bakery', 'brewery', 'tavern']);
    expect(conflictsWith(all, 'house')).toEqual([]);
  });

  it('only counts the petitions that are open', () => {
    expect(conflictsWith(['mill'], 'mill')).toEqual([]);
    expect(conflictsWith(['mill', 'blacksmith'], 'mill')).toEqual([]);
    expect(conflictsWith(['mill', 'mine'], 'mill')).toEqual(['mine']);
  });

  it('is symmetrical: if A blocks B then B blocks A', () => {
    for (const a of PETITIONABLE)
      for (const b of conflictsWith(PETITIONABLE, a))
        expect(conflictsWith(PETITIONABLE, b)).toContain(a);
  });
});

describe('a petition shows what it blocks before you answer (§8, §14)', () => {
  it('names its faction and the petitions a grant would refuse', () => {
    const r = court([
      ['mill', 6],
      ['mine', 4],
    ]);
    const [mill, mine] = petitionView(r);
    expect(mill).toMatchObject({ building: 'mill', faction: 'Farmers', blocks: ['Mine'] });
    expect(mine).toMatchObject({ building: 'mine', faction: 'Craftsmen', blocks: ['Mill'] });
  });

  it('lists every petition it blocks, and none when none conflicts', () => {
    const r = court([
      ['bakery', 5],
      ['blacksmith', 4],
      ['storehouse', 3],
    ]);
    const view = petitionView(r);
    expect(view.find((v) => v.building === 'bakery')!.blocks).toEqual(['Blacksmith', 'Storehouse']);
    expect(view.find((v) => v.building === 'blacksmith')!.blocks).toEqual(['Bakery']);
    const alone = petitionView(court([['mill', 5]]));
    expect(alone[0]!.blocks).toEqual([]);
  });

  it('blocks nothing across a faction: Mill and Bakery stand together', () => {
    const r = court([
      ['mill', 5],
      ['bakery', 4],
    ]);
    expect(petitionView(r).every((v) => v.blocks.length === 0)).toBe(true);
  });
});

describe('granting one refuses the conflicting petition (§8)', () => {
  const both = () =>
    court([
      ['mill', 8],
      ['mine', 4],
    ]);

  it("closes the other petition, drops its backers' mood and starts its cool-off", () => {
    const r = both();
    const g = grant(r, 'mill');
    expect(g.petitions).toEqual([]);
    expect(g.queue.at(-1)!.building).toBe('mill');
    // +10 × 8/40 for the grant, then −20 × 4/40 for the refused Mine.
    expect(g.mood).toBeCloseTo(50 + PETITION.grantLift * 0.2 - PETITION.refuseDrop * 0.1);
    expect(g.refusedUntil.mine).toBe(r.time + PETITION.coolOff);
    expect(g.refusedUntil.mill).toBe(0);
  });

  it('does the same when the lord orders the building instead of granting it', () => {
    const r = both();
    const g = order(r, 'mill');
    expect(g.petitions).toEqual([]);
    expect(g.refusedUntil.mine).toBe(r.time + PETITION.coolOff);
    expect(g.mood).toBeCloseTo(50 + PETITION.grantLift * 0.2 - PETITION.refuseDrop * 0.1);
    expect(lines(g).some((t) => t.includes('Mine petition is refused'))).toBe(true);
    expect(g.factions.craftsmen.demand).toBe(0);
    expect(g.factions.farmers.demand).toBe(1);
  });

  it('says so in the Chronicle', () => {
    const g = grant(both(), 'mill');
    expect(lines(g)).toContain(
      'The Mine petition is refused: the Mill was granted and both need the same stock.',
    );
  });

  it('leaves a petition that does not conflict open', () => {
    const r = court([
      ['mill', 8],
      ['mine', 4],
      ['bakery', 3],
    ]);
    expect(grant(r, 'mill').petitions.map((p) => p.building)).toEqual(['bakery']);
  });

  it('refuses nothing when the grant itself is blocked', () => {
    const r = {
      ...both(),
      queue: Array.from({ length: 8 }, () => grant(both(), 'mill').queue[0]!),
    };
    expect(grant(r, 'mill')).toBe(r);
  });

  it('is won by whoever is granted: granting the Mine refuses the Mill', () => {
    const g = grant(both(), 'mine');
    expect(g.petitions).toEqual([]);
    expect(g.refusedUntil.mill).toBeGreaterThan(0);
    expect(g.refusedUntil.mine).toBe(0);
  });

  it('refusing one does not touch the other', () => {
    const r = refuse(both(), 'mill');
    expect(r.petitions.map((p) => p.building)).toEqual(['mine']);
  });

  it('keeps the refused petition from returning for 5 years even though its shortage holds', () => {
    // Nine miners fill the three Mines' places and ore is short: the Mine's own shortage (§8).
    const short = (r: Realm): Realm => ({
      ...r,
      time: r.time + 1,
      idle: 31,
      jobs: { ...NOBODY, miner: 9 },
      stores: { ...r.stores, ore: 0 },
    });
    const open = both();
    expect(
      petitionsEverySecond(short({ ...open, petitions: [] })).petitions.map((p) => p.building),
    ).toContain('mine');
    const g = grant(open, 'mill');
    expect(petitionsEverySecond(short(g)).petitions.some((p) => p.building === 'mine')).toBe(false);
  });
});

describe('demands (§8)', () => {
  it('rises by 1 with each grant of a faction, up to 3, and not for the other faction', () => {
    let r = court([['mill', 4]]);
    r = grant(r, 'mill');
    expect(r.factions.farmers.demand).toBe(1);
    expect(r.factions.craftsmen.demand).toBe(0);
    for (let i = 0; i < 5; i++)
      r = grant({ ...r, petitions: [ask('bakery', 4)], queue: [] }, 'bakery');
    expect(r.factions.farmers.demand).toBe(DEMAND.max);
  });

  it('falls by 1 with each refusal, never below 0', () => {
    let r = court([['mill', 4]], {
      factions: { ...createRealm(1).factions, farmers: { demand: 2, calm: 0, strike: 0 } },
    });
    r = refuse(r, 'mill');
    expect(r.factions.farmers.demand).toBe(1);
    r = refuse({ ...r, petitions: [ask('bakery', 3)] }, 'bakery');
    r = refuse({ ...r, petitions: [ask('tavern', 3)] }, 'tavern');
    expect(r.factions.farmers.demand).toBe(0);
  });

  it('is taken back with the grant when its site is cancelled (§6)', () => {
    const g = grant(court([['mill', 4]]), 'mill');
    expect(g.factions.farmers.demand).toBe(1);
    const c = cancelOrder(g, g.queue.length - 1);
    expect(c.factions.farmers.demand).toBe(0);
  });

  it('a conflict that refuses the other faction lets that faction ask for less', () => {
    const r = court(
      [
        ['mill', 8],
        ['mine', 4],
      ],
      { factions: { ...createRealm(1).factions, craftsmen: { demand: 2, calm: 3, strike: 0 } } },
    );
    const g = grant(r, 'mill');
    expect(g.factions.craftsmen.demand).toBe(1);
    expect(g.factions.farmers.demand).toBe(1);
  });

  it('lowers the mood target by 1 per level, naming the faction', () => {
    const r = court([], {
      factions: {
        farmers: { demand: 2, calm: 1, strike: 0 },
        craftsmen: { demand: 3, calm: 1, strike: 0 },
        faithful: { demand: 0, calm: 0, strike: 0 },
      },
    });
    expect(demandTerms(r)).toEqual([
      { reason: 'Farmers demand more', value: -2 * DEMAND.moodPerLevel },
      { reason: 'Craftsmen demand more', value: -3 * DEMAND.moodPerLevel },
      { reason: 'Faithful demand more', value: -0 },
    ]);
    const calm = court([]);
    expect(moodTarget(r)).toBeCloseTo(moodTarget(calm) - 5 * DEMAND.moodPerLevel);
    expect(moodTerms(r).map((t) => t.reason)).toContain('Craftsmen demand more');
    expect(moodTerms(calm).map((t) => t.reason)).not.toContain('Craftsmen demand more');
  });

  it('falls by 1 after 10 years left alone, and the count starts over', () => {
    let r = court([], {
      factions: { ...createRealm(1).factions, farmers: { demand: 2, calm: 0, strike: 0 } },
    });
    for (let i = 0; i < DEMAND.calm - 1; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers).toEqual({ demand: 2, calm: DEMAND.calm - 1, strike: 0 });
    r = factionsEverySecond(r);
    expect(r.factions.farmers).toEqual({ demand: 1, calm: 0, strike: 0 });
    for (let i = 0; i < DEMAND.calm; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers.demand).toBe(0);
    for (let i = 0; i < 3 * DEMAND.calm; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers).toEqual({ demand: 0, calm: 0, strike: 0 });
  });

  it('starts the calm count over at each grant', () => {
    let r = court([['mill', 4]], {
      factions: { ...createRealm(1).factions, farmers: { demand: 1, calm: 50, strike: 0 } },
    });
    r = grant(r, 'mill');
    expect(r.factions.farmers).toEqual({ demand: 2, calm: 0, strike: 0 });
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
    const r = factionsEverySecond(waiting(DEMAND.strikeAfter - 1));
    expect(r.factions.farmers.strike).toBe(DEMAND.strike);
    expect(r.factions.craftsmen.strike).toBe(0);
    expect(r.petitions[0]!.waited).toBe(0);
    expect(lines(r)).toContain('The Farmers stop working: their petition has waited too long.');
  });

  it('does not strike a second early', () => {
    const r = factionsEverySecond(waiting(DEMAND.strikeAfter - 2));
    expect(r.factions.farmers.strike).toBe(0);
  });

  it("slows every job by the faction's share of the work while it lasts", () => {
    const r = court([]);
    expect(strikeFactor(r)).toBe(1);
    const farmers = {
      ...r,
      factions: { ...r.factions, farmers: { demand: 0, calm: 0, strike: 5 } },
    };
    expect(strikeFactor(farmers)).toBeCloseTo(1 - FACTION_INFO.farmers.weight);
    expect(workSpeed(farmers)).toBeCloseTo(workSpeed(r) * (1 - FACTION_INFO.farmers.weight));
    const both = {
      ...r,
      factions: {
        ...r.factions,
        farmers: farmers.factions.farmers,
        craftsmen: { demand: 0, calm: 0, strike: 1 },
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
      factions: { ...r.factions, farmers: { demand: 0, calm: 0, strike: 5 } },
    };
    expect(advance(striking, 4).realm.stores.grain).toBeLessThan(advance(r, 4).realm.stores.grain);
  });

  it('ends after 2 years: the Farmers go back to work, said in the Chronicle', () => {
    let r = factionsEverySecond(waiting(DEMAND.strikeAfter - 1));
    for (let i = 0; i < DEMAND.strike - 1; i++) r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(1);
    r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(0);
    expect(lines(r)).toContain('The Farmers go back to work.');
  });

  it('does not restart a strike that is running', () => {
    let r = factionsEverySecond(waiting(DEMAND.strikeAfter - 1));
    r = { ...r, petitions: [{ ...r.petitions[0]!, waited: DEMAND.strikeAfter - 1 }] };
    r = factionsEverySecond(r);
    expect(r.factions.farmers.strike).toBe(DEMAND.strike - 1);
  });

  it('is ended for good by answering: a granted or refused petition waits no longer', () => {
    expect(grant(waiting(DEMAND.strikeAfter - 5), 'mill').petitions).toEqual([]);
    expect(refuse(waiting(DEMAND.strikeAfter - 5), 'mill').petitions).toEqual([]);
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

describe('away: conflicting petitions wait (§8, §11)', () => {
  const asked = () =>
    court(
      [
        ['mill', 8],
        ['mine', 4],
      ],
      {
        factions: {
          ...createRealm(1).factions,
          farmers: { demand: 2, calm: 10, strike: 0 },
          craftsmen: { demand: 1, calm: 20, strike: 7 },
        },
      },
    );

  it('leaves both conflicting petitions open and unanswered through hours away', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.petitions.map((p) => p.building).sort()).toEqual(['mill', 'mine']);
    expect(away.refusedUntil.mill).toBe(0);
    expect(away.refusedUntil.mine).toBe(0);
    expect(away.queue.some((o) => o.by === 'petition')).toBe(false);
  });

  it('keeps their backers and waits: none counts toward a strike, none resolves itself', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.petitions).toEqual(before.petitions);
    expect(away.factions.farmers.strike).toBe(0);
  });

  it('holds demands and calm counts, as it holds mood (§11)', () => {
    const before = asked();
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.factions.farmers).toEqual(before.factions.farmers);
    expect(away.factions.craftsmen).toEqual({ ...before.factions.craftsmen, strike: 0 });
    expect(away.mood).toBe(before.mood);
    expect(population(away)).toBeGreaterThan(0);
  });

  it('lets a strike under way run down while away: 8 hours later work is back to normal, the petitions still open and unanswered (§8, §11)', () => {
    const before = {
      ...asked(),
      factions: {
        ...createRealm(1).factions,
        farmers: { demand: 2, calm: 10, strike: DEMAND.strike },
      },
    };
    expect(strikeFactor(before)).toBeLessThan(1);
    const away = advance(before, 8 * 3600, awayFrom(before)).realm;
    expect(away.factions.farmers.strike).toBe(0);
    expect(strikeFactor(away)).toBe(1);
    expect(workSpeed({ ...away, mood: 50 })).toBe(1);
    expect(away.petitions.map((p) => p.building).sort()).toEqual(['mill', 'mine']);
    expect(away.petitions.every((p) => p.waited === 0)).toBe(true);
    expect(away.refusedUntil.mill).toBe(0);
    expect(away.factions.farmers.demand).toBe(2);
    // The end is written to the Chronicle when it happens, 2 years in; over 8 hours the Chronicle's 200-line cap
    // (§12) rolls it off, so it is checked on a short absence.
    const short = advance(before, 60, awayFrom(before)).realm;
    expect(short.factions.farmers.strike).toBe(0);
    expect(lines(short)).toContain('The Farmers go back to work.');
  });

  it('is answered on return, when the player chooses', () => {
    const before = asked();
    const away = advance(before, 3600, awayFrom(before)).realm;
    expect(petitionView(away).map((v) => v.blocks.length)).toEqual([1, 1]);
    expect(grant(away, 'mill').petitions).toEqual([]);
  });
});
