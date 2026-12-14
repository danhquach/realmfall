import { describe, expect, it } from 'vitest';
import { MAX_CATCHUP, STEP, advance, catchUp, play } from './loop.ts';
import {
  canAfford,
  CONSTRUCTIONS,
  PETITIONABLE,
  UNITS,
  WALL,
  armyPower,
  arrive,
  battleRoll,
  buildingDetail,
  construct,
  createRealm,
  defence,
  everySecond,
  fight,
  inGrace,
  invaders,
  invasionRng,
  invasionSlots,
  invasionSecondsLeft,
  invasionWarning,
  isFallen,
  lateReport,
  offence,
  order,
  orderBlock,
  orderCost,
  orderWork,
  population,
  rollForce,
  roughForce,
  scoutReport,
  soldiers,
  tick,
  unmetNeeds,
  wallFactor,
  wallLine,
  winChance,
  type Realm,
  type Resource,
  type Unit,
} from './realm.ts';
import { decide } from './sim.ts';
import { parse, serialize } from './save.ts';

const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

type Units = Record<Unit, number>;
const none: Units = {
  spearman: 0,
  archer: 0,
  crossbowman: 0,
  halberdier: 0,
  swordsman: 0,
  cavalry: 0,
};
const units = (a: Partial<Units>): Units => ({ ...none, ...a });
const total = (u: Units) => UNITS.reduce((s, k) => s + u[k], 0);

/** `r` with every rival at peace, so the invaders are bandits (§22) unless a test says otherwise. */
const calm = (r: Realm): Realm => ({
  ...r,
  rivals: r.rivals.map((x) => ({ ...x, stance: 'peace' as const })),
});

/** The starting realm moved to game second ${seconds} (its year follows the clock, §11), with fields laid over it. */
function at(seconds: number, over: Partial<Realm> = {}): Realm {
  return {
    ...calm(createRealm(1)),
    time: seconds,
    year: 1 + Math.floor(seconds / 8),
    ...over,
  };
}

/** Invasions fought so far, repelled and lost. */
const fought = (r: Realm) => r.invasions.repelled + r.invasions.lost;

/** A realm in year 36 (no grace period) with stores and fields laid over it. */
function late(stores: Partial<Record<Resource, number>> = {}, over: Partial<Realm> = {}): Realm {
  const r = at(280, over);
  return { ...r, stores: { ...r.stores, ...stores } };
}

/** ${r} with buildings laid over it. */
const built = (r: Realm, b: Partial<Realm['buildings']>): Realm => ({
  ...r,
  buildings: { ...r.buildings, ...b },
});

/** The first invasion number whose battle roll passes ${pred}, so a test knows how a fight ends. */
function slotWhere(seed: number, pred: (roll: number) => boolean): number {
  for (let n = 1; n < 500; n++) if (pred(battleRoll(seed, n))) return n;
  throw new Error('no such slot');
}

/** The Army lines ${after} added to ${before}. */
const armyLines = (after: Realm, before: Realm = createRealm(after.seed)) =>
  after.chronicle.slice(before.chronicle.length).filter((c) => c.kind === 'army');

describe('the invaders (design §22)', () => {
  it("rolls 2 + one in 8 of the people, ±25%, from the invasion's own stream", () => {
    for (const people of [0, 7, 8, 40, 200]) {
      const base = 2 + Math.floor(people / 8);
      for (let n = 1; n <= 40; n++) {
        const count = total(rollForce(invasionRng(1, n), 20, people));
        expect(count).toBeGreaterThanOrEqual(Math.max(1, Math.round(base * 0.75)));
        expect(count).toBeLessThanOrEqual(Math.round(base * 1.25));
      }
    }
    expect(rollForce(invasionRng(7, 3), 20, 50)).toEqual(rollForce(invasionRng(7, 3), 20, 50));
    expect(rollForce(invasionRng(7, 3), 20, 50)).not.toEqual(rollForce(invasionRng(8, 3), 20, 50));
  });

  it('is mostly spearmen, with some archers and swordsmen, and no cavalry before year 60', () => {
    let spears = 0;
    let all = 0;
    for (let n = 1; n <= 200; n++) {
      const u = rollForce(invasionRng(2, n), 59, 160);
      expect(u.crossbowman + u.halberdier + u.cavalry).toBe(0);
      spears += u.spearman;
      all += total(u);
    }
    expect(spears / all).toBeGreaterThan(0.5);
    expect(spears / all).toBeLessThan(0.7);
  });

  it('brings a few cavalry from year 60, about 10% at most', () => {
    const forces = Array.from({ length: 200 }, (_, n) => rollForce(invasionRng(2, n + 1), 60, 400));
    expect(forces.some((u) => u.cavalry > 0)).toBe(true);
    for (const u of forces) expect(u.cavalry / total(u)).toBeLessThanOrEqual(0.1 + 1 / total(u));
  });

  it('is always whole units, at least one', () => {
    for (let n = 1; n <= 100; n++) {
      const u = rollForce(invasionRng(4, n), 70, 0);
      for (const k of UNITS) expect(Number.isInteger(u[k]) && u[k] >= 0).toBe(true);
      expect(total(u)).toBeGreaterThanOrEqual(1);
    }
  });

  it('reports a rough count (nearest 5, at least 5) and mix', () => {
    expect(roughForce(units({ spearman: 2 }))).toBe('about 5, all spearmen');
    expect(roughForce(units({ spearman: 9, archer: 3, swordsman: 2 }))).toBe(
      'about 15, mostly spearmen, some archers and swordsmen',
    );
    expect(roughForce(units({ spearman: 6, archer: 4 }))).toBe(
      'about 10, mostly spearmen, some archers',
    );
    expect(roughForce(units({ spearman: 7, archer: 3, swordsman: 2, cavalry: 1 }))).toBe(
      'about 15, mostly spearmen, some archers, swordsmen and cavalry',
    );
    expect(roughForce(units({ archer: 12, spearman: 1 }))).toBe(
      'about 15, mostly archers, some spearmen',
    );
    expect(roughForce(units({ archer: 1 }))).toBe('about 5, all archers');
    expect(roughForce(units({ spearman: 12 }))).toBe('about 10, all spearmen');
  });
});

describe('the grace period (design §22)', () => {
  it('has no invasion before year 15, Barracks or not', () => {
    expect(inGrace(at(8 * 13 + 7))).toBe(true);
    expect(inGrace(built(at(8 * 13 + 7), { barracks: 1 }))).toBe(true);
    expect(at(8 * 14).year).toBe(15);
    expect(inGrace(built(at(8 * 14), { barracks: 1 }))).toBe(false);
  });

  it('from year 15 comes only once a Barracks stands, and a queued one does not count', () => {
    const r = built(at(8 * 14), { mine: 1 });
    expect(inGrace(r)).toBe(true);
    const queued = order({ ...r, stores: { ...r.stores, wood: 500, ore: 500 } }, 'barracks');
    expect(queued.queue).toHaveLength(1);
    expect(inGrace(queued)).toBe(true);
    expect(inGrace(built(r, { barracks: 1 }))).toBe(false);
  });

  it('from year 30 comes with or without a Barracks', () => {
    expect(inGrace(at(8 * 29 - 1))).toBe(true);
    expect(at(8 * 29).year).toBe(30);
    expect(inGrace(at(8 * 29))).toBe(false);
    expect(inGrace(at(8 * 100))).toBe(false);
  });

  it('skips an invasion due in the grace period: no report, no line, nothing saved up', () => {
    // Year 15, no Barracks: 100 s pass with nothing (year 30 begins at 232 s).
    const r = at(8 * 14);
    const after = advance(r, 100).realm;
    expect(after.scouted).toBeNull();
    expect(armyLines(after, r)).toEqual([]);
    expect(after.invasions).toEqual({ repelled: 0, lost: 0, live: 0 });
    // With the Barracks up, invasions begin at the next slot: one, none owed from the skipped ones.
    const guarded = advance(built(after, { barracks: 1 }), 120).realm;
    expect(fought(guarded)).toBe(1);
  });

  it('writes no scout report when the report falls in the grace period', () => {
    const r = at(29.75);
    expect(tick(r, STEP).scouted).toBeNull();
    expect(scoutReport(r, 1)).toBe(r);
  });
});

/** A standing realm in year 41 with an army that holds off the bandits, so a run of invasions doesn't end it. */
function defended(): Realm {
  const r = late(
    { grain: 1500, flour: 400, bread: 0, wood: 400 },
    { storehouse: 2, army: units({ spearman: 60, archer: 40 }) },
  );
  return everySecond({
    ...r,
    time: 320,
    year: 41,
    idle: 40,
    buildings: { ...r.buildings, house: 30, wheatFarm: 8, camp: 3 },
  });
}

describe('cadence and the scout report (design §22)', () => {
  it('lands a report at n × 60 − 30 s and the invasion at n × 60 s', () => {
    expect(invasionSlots(0, 29, null)).toEqual([]);
    expect(invasionSlots(29, 30, null).map((s) => s.at)).toEqual([30]);
    expect(invasionSlots(0, 600, null).map((s) => s.at)).toEqual(
      Array.from({ length: 20 }, (_, i) => 30 * (i + 1)),
    );
    // Away there is no scout report: only arrivals are listed, and arrive() keeps the hourly one.
    expect(invasionSlots(0, 600, { since: 0 }).map((s) => s.at)).toEqual(
      Array.from({ length: 10 }, (_, i) => 60 * (i + 1)),
    );
  });

  it('writes the scout report once, counts down, then fights what it announced', () => {
    const start = at(329.75);
    const announced = tick(start, STEP);
    expect(announced.time).toBe(330);
    expect(announced.scouted?.slot).toBe(6);
    const report = armyLines(announced, start);
    expect(report).toHaveLength(1);
    expect(report[0]!.text).toMatch(
      /^Scouts report bandits on the road: about \d+, (mostly|all) [a-z, ]+\. They arrive in 30 s\.$/,
    );
    expect(invasionWarning(announced)).toMatch(/^Bandits arrive in 30 s: about \d+, /);
    expect(invasionSecondsLeft(announced)).toBe(30);
    expect(invasionSecondsLeft(start)).toBeNull();
    // The countdown: whole seconds rounded up, never under 1 while announced, null once it has arrived.
    const nearly = advance(announced, 29.75).realm;
    expect(nearly.time).toBe(359.75);
    expect(invasionSecondsLeft(nearly)).toBe(1);
    expect(invasionSecondsLeft({ ...announced, time: 360 })).toBe(1);
    expect(invasionSecondsLeft({ ...announced, time: 361 })).toBe(1);
    expect(invasionSecondsLeft(advance(announced, 30).realm)).toBeNull();
    const later = advance(announced, 10).realm;
    expect(invasionWarning(later)).toMatch(/^Bandits arrive in 20 s: /);
    expect(armyLines(later, start)).toHaveLength(1);
    // The invaders that arrive are the ones announced.
    const count = total(announced.scouted!.units);
    const arrived = advance(announced, 30).realm;
    expect(arrived.time).toBe(360);
    expect(arrived.scouted).toBeNull();
    expect(invasionWarning(arrived)).toBeNull();
    const lines = armyLines(arrived, start);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.text).toMatch(new RegExp('^Bandits \\(' + count + ': '));
    expect(arrived.invasions.repelled + arrived.invasions.lost).toBe(1);
  });

  it('keeps one invasion a minute', () => {
    const r = defended();
    const after = advance(r, 600).realm;
    // 10 minutes from the first report: ten arrivals, every one announced.
    expect(fought(after)).toBe(10);
    expect(armyLines(after, r).filter((c) => c.text.startsWith('Scouts'))).toHaveLength(10);
  });

  it('replays the same invasions from the same seed', () => {
    const r = defended();
    expect(advance(r, 400).realm).toEqual(advance(r, 400).realm);
  });

  it('ignores an announcement for another invasion and clears it', () => {
    const r = late({}, { scouted: { slot: 5, units: units({ spearman: 3 }), from: null } });
    const after = arrive(r, 6, null);
    expect(after.scouted).toBeNull();
    expect(armyLines(after, r)).toEqual([]);
    expect(after.invasions).toEqual({ repelled: 0, lost: 0, live: 0 });
  });

  it('does not fight a live invasion that had no report, and never on a fallen realm', () => {
    const r = late();
    expect(arrive(r, 6, null)).toBe(r);
    const fallen = late({}, { idle: 0, jobs: { ...r.jobs, farmer: 0, woodcutter: 0 } });
    expect(isFallen(fallen)).toBe(true);
    expect(arrive(fallen, 6, null)).toBe(fallen);
  });
});

describe('a scout report swallowed by an absence (design §22)', () => {
  it('is written when the absence ends inside the 30 s window, with the seconds left', () => {
    // 3600 s from 280 ends at 3880, 20 s before invasion 65: the report fell while away.
    const start = late();
    const back = catchUp(start, 3600);
    expect(back.time).toBe(3880);
    expect(back.scouted?.slot).toBe(65);
    const lines = armyLines(back, start).filter((c) => c.text.startsWith('Scouts'));
    expect(lines).toHaveLength(1);
    expect(lines[0]!.text).toMatch(/They arrive in 20 s\.$/);
    expect(invasionWarning(back)).toMatch(/^Bandits arrive in 20 s: /);
    // It is fought as announced, live.
    const count = total(back.scouted!.units);
    const after = advance(back, 20).realm;
    expect(after.invasions.live).toBe(1);
    expect(armyLines(after).at(-1)!.text).toMatch(new RegExp('^Bandits \\(' + count + ': '));
  });

  it('also when a background tab comes back (play)', () => {
    const start = late();
    const { realm } = play(start, 0, 3600);
    expect(realm.scouted?.slot).toBe(65);
  });

  it('is not written when the absence ends outside the window, in the grace period or already announced', () => {
    const start = late();
    expect(catchUp(start, 3600 - 40).scouted).toBeNull();
    const early = at(8 * 20);
    expect(catchUp(early, 100).scouted).toBeNull();
    const back = catchUp(start, 3600);
    expect(lateReport(back)).toBe(back);
  });
});

describe('the early cap (design §22)', () => {
  const crowd = (over: Partial<Realm> = {}) => late({}, { idle: 400, ...over });

  it('holds an empty-army realm to the power of 3 spearmen, which it still loses to', () => {
    const r = crowd();
    const u = invaders(r, 1);
    const cap = armyPower({ spearman: 3 }, r.army);
    expect(cap).toBe(6);
    expect(offence(r, u)).toBeGreaterThan(0);
    expect(offence(r, u)).toBeLessThanOrEqual(cap + 1e-9);
    const lost = fight(r, 1, u, false);
    expect(lost.invasions).toEqual({ repelled: 0, lost: 1, live: 1 });
    expect(winChance(defence(r, u), offence(r, u))).toBe(0);
  });

  it('holds a defended realm to 1.5 × its defending power', () => {
    const r = crowd({ army: units({ spearman: 12, archer: 8 }), wall: 2 });
    const rolled = rollForce(invasionRng(r.seed, 1), r.year, population(r));
    const cap = Math.max(1.5 * defence(r, rolled), 6);
    expect(offence(r, rolled)).toBeGreaterThan(cap);
    const u = invaders(r, 1);
    expect(offence(r, u)).toBeLessThanOrEqual(cap + 1e-9);
    expect(offence(r, u)).toBeGreaterThan(cap * 0.8);
    // The Wall lifts the cap with the defence.
    const walled = { ...r, wall: 5 };
    expect(offence(walled, invaders(walled, 1))).toBeGreaterThan(offence(r, u));
  });

  it('applies to the first 5 invasions fought, not the sixth', () => {
    const rolled = rollForce(invasionRng(1, 1), 36, population(crowd()));
    for (const fought of [0, 4]) {
      const r = crowd({
        invasions: {
          repelled: fought - 1 < 0 ? 0 : fought - 1,
          lost: fought > 0 ? 1 : 0,
          live: fought,
        },
      });
      expect(offence(r, invaders(r, 1))).toBeLessThanOrEqual(6 + 1e-9);
    }
    const veteran = crowd({ invasions: { repelled: 3, lost: 2, live: 5 } });
    expect(invaders(veteran, 1)).toEqual(rolled);
    expect(offence(veteran, rolled)).toBeGreaterThan(60);
  });

  it('is spent by live fights only: 8 h away with a Barracks leaves the first live invasion capped', () => {
    const start = built(crowd(), { barracks: 1 });
    const away = catchUp(start, MAX_CATCHUP);
    expect(fought(away)).toBeGreaterThanOrEqual(7);
    expect(away.invasions.live).toBe(0);
    expect(offence(away, invaders(away, 1))).toBeLessThanOrEqual(6 + 1e-9);
  });

  it('counts a live fight toward the cap, and an away fight not', () => {
    const r = late();
    expect(fight(r, 1, units({ spearman: 3 }), false).invasions.live).toBe(1);
    const away = fight(r, 1, units({ spearman: 3 }), true);
    expect(fought(away)).toBe(1);
    expect(away.invasions.live).toBe(0);
  });

  it('leaves a small invasion alone and always keeps at least one unit', () => {
    const r = late();
    const rolled = rollForce(invasionRng(r.seed, 1), r.year, population(r));
    if (offence(r, rolled) <= 6) expect(invaders(r, 1)).toEqual(rolled);
    for (let n = 1; n <= 50; n++) expect(total(invaders(crowd(), n))).toBeGreaterThanOrEqual(1);
  });
});

describe('the battle (design §22)', () => {
  it('weighs defence by counters, defending archers and armour', () => {
    const r = late({}, { army: units({ archer: 2 }) });
    const inv = units({ spearman: 4 });
    // An archer defends at 2 × 1.25 and beats spearmen ×1.5.
    expect(defence(r, inv)).toBeCloseTo(2 * 2 * 1.25 * 1.5, 10);
    // The spearmen are beaten by archers.
    expect(offence(r, inv)).toBeCloseTo(4 * 2 * 0.67, 10);
    // One armour equips one archer: ×1.25.
    const armoured = { ...r, stores: { ...r.stores, armour: 1 } };
    expect(defence(armoured, inv)).toBeCloseTo((2 + 0.25) * 2 * 1.25 * 1.5, 10);
    // The same archers attacking do not get the defending bonus.
    expect(armyPower(r.army, inv)).toBeCloseTo(2 * 2 * 1.5, 10);
  });

  it('counters swing the odds: the right unit against the same invaders', () => {
    const inv = units({ spearman: 6 });
    const archers = late({}, { army: units({ archer: 6 }) });
    const crossbows = late({}, { army: units({ crossbowman: 4 }) });
    const swords = late({}, { army: units({ swordsman: 4 }) });
    // Archers and swordsmen beat spearmen; crossbowmen are not countered by them.
    expect(winChance(defence(archers, inv), offence(archers, inv))).toBeGreaterThan(0.85);
    expect(winChance(defence(swords, inv), offence(swords, inv))).toBeGreaterThan(0.8);
    expect(winChance(defence(crossbows, inv), offence(crossbows, inv))).toBeLessThan(
      winChance(defence(swords, inv), offence(swords, inv)),
    );
  });

  it('multiplies defence by 1 + 0.2 per Wall level', () => {
    const r = late({}, { army: units({ spearman: 5 }) });
    const inv = units({ spearman: 5 });
    const base = defence(r, inv);
    expect(base).toBe(10);
    for (let level = 1; level <= WALL.max; level++) {
      expect(defence({ ...r, wall: level }, inv)).toBeCloseTo(base * (1 + 0.2 * level), 10);
      expect(wallFactor(level)).toBeCloseTo(1 + 0.2 * level, 12);
    }
  });

  it('wins with D² / (D² + E²), and never with no defence', () => {
    expect(winChance(10, 5)).toBeCloseTo(0.8, 12);
    expect(winChance(5, 5)).toBe(0.5);
    expect(winChance(1, 0)).toBe(1);
    expect(winChance(0, 5)).toBe(0);
    expect(winChance(0, 0)).toBe(0);
    expect(winChance(Infinity, Infinity)).toBe(0.5);
  });

  it('rolls the battle from the invasion stream, the same each time, in [0, 1)', () => {
    expect(battleRoll(5, 9)).toBe(battleRoll(5, 9));
    expect(battleRoll(5, 9)).not.toBe(battleRoll(5, 10));
    for (let n = 1; n < 100; n++) {
      const roll = battleRoll(3, n);
      expect(roll >= 0 && roll < 1).toBe(true);
    }
  });

  it('is repelled when the roll is under the win chance, lost otherwise', () => {
    const r = late({}, { army: units({ spearman: 10 }) });
    const inv = units({ spearman: 10 });
    expect(winChance(defence(r, inv), offence(r, inv))).toBe(0.5);
    const won = fight(
      r,
      slotWhere(r.seed, (x) => x < 0.5),
      inv,
      false,
    );
    const beaten = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.5),
      inv,
      false,
    );
    expect(won.invasions).toEqual({ repelled: 1, lost: 0, live: 1 });
    expect(beaten.invasions).toEqual({ repelled: 0, lost: 1, live: 1 });
  });
});

describe('losses (design §22)', () => {
  it('repelled: ⌈soldiers × 0.3 × (1 − win chance)⌉ fall, here one', () => {
    const r = late({}, { army: units({ spearman: 20 }) });
    const inv = units({ spearman: 1 });
    const slot = slotWhere(r.seed, (x) => x < 0.99);
    const after = fight(r, slot, inv, false);
    expect(soldiers(after)).toBe(19);
    expect(armyLines(after, r)[0]!.text).toBe(
      'Bandits (1: 1 spearman) were driven off; 1 soldier fell.',
    );
    expect(after.stores).toEqual(r.stores);
    expect(after.buildings).toEqual(r.buildings);
  });

  it('repelled: the formula with a real win chance', () => {
    const r = late({}, { army: units({ spearman: 100 }) });
    const inv = units({ spearman: 40 });
    const chance = winChance(defence(r, inv), offence(r, inv));
    const lost = Math.ceil(100 * 0.3 * (1 - chance));
    expect(lost).toBe(5);
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x < chance),
      inv,
      false,
    );
    expect(soldiers(after)).toBe(100 - lost);
    expect(armyLines(after, r)[0]!.text).toBe(
      'Bandits (40: 40 spearmen) were driven off; 5 soldiers fell.',
    );
  });

  it('says so when no soldier fell', () => {
    const r = late({}, { army: units({ spearman: 100 }) });
    const inv = units({ spearman: 1 });
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x < 0.5),
      inv,
      false,
    );
    expect(soldiers(after)).toBe(99);
    const none0 = fight(
      late(),
      slotWhere(1, (x) => x >= 0),
      units({ spearman: 1 }),
      false,
    );
    expect(armyLines(none0)[0]!.text).toMatch(/; no soldiers fell/);
  });

  it('lost: half the soldiers (rounded up) fall, spread over the types by biggest remainder', () => {
    const r = late({}, { army: units({ spearman: 7, archer: 2 }) });
    const inv = units({ spearman: 60 });
    const chance = winChance(defence(r, inv), offence(r, inv));
    expect(chance).toBeLessThan(0.1);
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.5),
      inv,
      false,
    );
    // ⌈9 / 2⌉ = 5: 3.89 and 1.11, so 3 + 1 and the left-over to the spearmen's remainder.
    expect(after.army).toEqual(units({ spearman: 3, archer: 1 }));
    expect(soldiers(after)).toBe(4);
  });

  it('spreads an exact half in exact proportion', () => {
    const r = late({}, { army: units({ spearman: 10, archer: 4, swordsman: 6 }) });
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.5),
      units({ spearman: 80 }),
      false,
    );
    expect(after.army).toEqual(units({ spearman: 5, archer: 2, swordsman: 3 }));
  });

  it('never touches recruits, civilians or housing', () => {
    const r = late(
      {},
      {
        army: units({ spearman: 4 }),
        training: [{ unit: 'archer', left: 3 }],
        idle: 7,
      },
    );
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.5),
      units({ spearman: 90 }),
      false,
    );
    expect(after.training).toEqual(r.training);
    expect(after.idle).toBe(7);
    expect(after.jobs).toEqual(r.jobs);
    expect(population(after)).toBe(population(r) - 2);
  });

  it('never takes more than the army has, and nothing with none', () => {
    const r = late({}, { army: units({ cavalry: 1 }) });
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.5),
      units({ spearman: 90 }),
      false,
    );
    expect(soldiers(after)).toBe(0);
    expect(Object.values(after.army).every((n) => n >= 0)).toBe(true);
  });
});

describe('loot (design §22)', () => {
  /** A lost battle: no army, so none of the roll matters. */
  const lose = (r: Realm, inv: Units, away = false) => fight(r, 1, inv, away);

  it('takes 25% of grain, flour, wood, ore and gold, rounded down (bread has its own test)', () => {
    const r = late({ grain: 40, flour: 20, bread: 0, wood: 12, ore: 4, gold: 5 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.grain).toBe(30);
    expect(after.stores.flour).toBe(15);
    expect(after.stores.wood).toBe(9);
    expect(after.stores.ore).toBe(3);
    expect(after.stores.gold).toBe(4);
    expect(armyLines(after, r)[0]!.text).toMatch(
      /they took 10 grain, 5 flour, 3 wood, 1 ore, 1 gold;/,
    );
  });

  it('takes 25% of the stone too, after the ore', () => {
    const r = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 24, gold: 0 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.stone).toBe(18);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 6 stone;/);
  });

  it('takes 25% of the apples too, after the bread', () => {
    const r = late({
      grain: 40,
      flour: 0,
      apples: 24,
      horses: 0,
      wood: 12,
      ore: 4,
      stone: 0,
      hops: 0,
      gold: 0,
    });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.apples).toBe(18);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 6 apples, 3 wood, 1 ore;/);
  });

  it('says "1 apple" when one apple is taken', () => {
    const r = late({
      grain: 40,
      flour: 0,
      apples: 4,
      horses: 0,
      wood: 12,
      ore: 4,
      stone: 0,
      hops: 0,
      gold: 0,
    });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.apples).toBe(3);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 1 apple, 3 wood, 1 ore;/);
  });

  it('takes 25% of the hops too, after the stone', () => {
    const r = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 0, hops: 24, gold: 0 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.hops).toBe(18);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 6 hops;/);
  });

  it('says "1 hop" when one hop is taken', () => {
    const r = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 0, hops: 4, gold: 0 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.hops).toBe(3);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 1 hop;/);
  });

  it('takes 25% of the ale too, after the hops, and says "1 ale" for one', () => {
    const r = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 0, hops: 8, ale: 24, gold: 0 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.ale).toBe(18);
    expect(after.stores.hops).toBe(6);
    expect(armyLines(after, r)[0]!.text).toMatch(
      /they took 10 grain, 3 wood, 1 ore, 2 hops, 6 ale;/,
    );
    const one = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 0, hops: 0, ale: 4, gold: 0 });
    const less = lose(one, units({ spearman: 10 }));
    expect(less.stores.ale).toBe(3);
    expect(armyLines(less, one)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 1 ale;/);
  });

  it('takes 25% of the horses too, after the ale, and says "1 horse" for one', () => {
    const r = late({
      grain: 40,
      flour: 0,
      wood: 12,
      ore: 4,
      stone: 0,
      ale: 0,
      horses: 24,
      gold: 0,
    });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.horses).toBe(18);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 6 horses;/);
    const one = late({ grain: 40, flour: 0, wood: 12, ore: 4, stone: 0, horses: 4, gold: 0 });
    const less = lose(one, units({ spearman: 10 }));
    expect(less.stores.horses).toBe(3);
    expect(armyLines(less, one)[0]!.text).toMatch(/they took 10 grain, 3 wood, 1 ore, 1 horse;/);
  });

  it('takes 25% of the bread too, the best food', () => {
    const r = late({ grain: 40, flour: 20, bread: 8, wood: 12, ore: 4, gold: 5 });
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores.bread).toBe(6);
    expect(armyLines(after, r)[0]!.text).toMatch(
      /they took 10 grain, 5 flour, 2 bread, 3 wood, 1 ore, 1 gold;/,
    );
  });

  it('takes at most 10 per invader in all, split in proportion to what was there', () => {
    const r = late({ grain: 400, wood: 200, ore: 100, flour: 0, gold: 0 });
    const after = lose(r, units({ spearman: 4 }));
    const took = {
      grain: r.stores.grain - after.stores.grain,
      wood: r.stores.wood - after.stores.wood,
      ore: r.stores.ore - after.stores.ore,
    };
    // 25% would be 100, 50 and 25; the limit is 40 in all, scaled down by 40 / 175.
    expect(took).toEqual({ grain: 22, wood: 11, ore: 5 });
    expect(took.grain + took.wood + took.ore).toBeLessThanOrEqual(40);
    expect(took.grain / took.wood).toBeCloseTo(2, 0);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took 22 grain, 11 wood, 5 ore;/);
  });

  it('never takes tools or weapons, and says so when there is nothing to take', () => {
    const r = late(
      { grain: 0, flour: 0, bread: 0, wood: 0, ore: 0, gold: 0, tools: 30, spears: 10, armour: 4 },
      {},
    );
    const after = lose(r, units({ spearman: 10 }));
    expect(after.stores).toEqual(r.stores);
    expect(armyLines(after, r)[0]!.text).toMatch(/they took nothing;/);
  });

  it('a repelled invasion takes nothing', () => {
    const r = late({ grain: 400 }, { army: units({ spearman: 50 }) });
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x < 0.5),
      units({ spearman: 1 }),
      false,
    );
    expect(after.stores).toEqual(r.stores);
  });
});

describe('burning (design §22)', () => {
  const burned = (b: Partial<Realm['buildings']>, over: Partial<Realm> = {}) => {
    const r = built(late({}, over), b);
    const after = fight(r, 1, units({ spearman: 30 }), false);
    return { r, after, text: armyLines(after, r)[0]!.text };
  };
  const zero = { wheatFarm: 0, camp: 0, mill: 0, bakery: 0, mine: 0, tavern: 0, blacksmith: 0 };

  it('burns the most numerous of the burnable buildings when E is over 2 × D', () => {
    const { r, after, text } = burned({ ...zero, camp: 2, mine: 1 });
    expect(after.buildings.camp).toBe(1);
    expect(after.buildings.mine).toBe(1);
    expect(text).toMatch(/; they burned a Woodcutter's camp\.$/);
    expect(offence(r, units({ spearman: 30 }))).toBeGreaterThan(
      2 * defence(r, units({ spearman: 30 })),
    );
  });

  it('breaks a tie by the table order: camp, Mine, Tavern, Blacksmith, Fletcher, Armory, Barracks', () => {
    expect(burned({ ...zero, camp: 3, mine: 3, tavern: 3 }).after.buildings.camp).toBe(2);
    expect(burned({ ...zero, mine: 3, tavern: 3 }).after.buildings.mine).toBe(2);
    const later = burned({ ...zero, fletcher: 2, armory: 2, barracks: 2 });
    expect(later.after.buildings.fletcher).toBe(1);
    expect(later.after.buildings.barracks).toBe(2);
  });

  it('names the building with its article', () => {
    expect(burned({ ...zero, camp: 4 }).text).toMatch(/they burned a Woodcutter's camp\.$/);
    expect(burned({ ...zero, armory: 4 }).text).toMatch(/they burned an Armory\.$/);
  });

  it('never burns food: a Wheat farm or a Mill, however many stand', () => {
    const r = burned({ ...zero, wheatFarm: 9, mill: 9, camp: 1 });
    expect(r.after.buildings.wheatFarm).toBe(9);
    expect(r.after.buildings.mill).toBe(9);
    expect(r.after.buildings.camp).toBe(0);
  });

  it('never burns a House, a Wheat farm, a Mill, the Storehouse or the Wall, and burns nothing if only those stand', () => {
    const only = burned({ ...zero, wheatFarm: 5, mill: 5, house: 40 }, { storehouse: 2, wall: 3 });
    expect(only.after.buildings).toEqual(only.r.buildings);
    expect(only.after.storehouse).toBe(2);
    expect(only.after.wall).toBe(3);
    expect(only.text).not.toMatch(/burned/);
  });

  it('lets an army-less realm live through many lost invasions, live: they never make it fall', () => {
    // 20 people in year 41, no army: every invasion is lost and burns what it may.
    const start = everySecond({ ...late(), idle: 12 });
    expect(population(start)).toBe(20);
    let r = start;
    // The lord answers petitions once a second, as the runner's lord does (§18), so unanswered
    // petitions don't sour the mood and empty the realm: only the invasions are on trial.
    for (let i = 0; i < 40 * 60; i++) {
      r = advance(decide(r, 'build-suggested'), 1).realm;
      expect(isFallen(r)).toBe(false);
    }
    expect(r.invasions.lost).toBeGreaterThanOrEqual(35);
    expect(r.invasions.repelled).toBe(0);
    expect(r.buildings.wheatFarm).toBeGreaterThanOrEqual(start.buildings.wheatFarm);
    expect(population(r)).toBeGreaterThan(0);
  });

  it('burns nothing when E is at most 2 × D, even in a lost battle', () => {
    const r = late({}, { army: units({ spearman: 5 }) });
    const inv = units({ spearman: 7 });
    expect(offence(r, inv)).toBeLessThanOrEqual(2 * defence(r, inv));
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x >= 0.8),
      inv,
      false,
    );
    expect(after.invasions.lost).toBe(1);
    expect(after.buildings).toEqual(r.buildings);
    expect(armyLines(after, r)[0]!.text).not.toMatch(/burned/);
  });

  it('burns nothing when the invasion is repelled', () => {
    const r = late({}, { army: units({ spearman: 50 }) });
    const after = fight(
      r,
      slotWhere(r.seed, (x) => x < 0.5),
      units({ spearman: 1 }),
      false,
    );
    expect(after.buildings).toEqual(r.buildings);
  });
});

describe('the Chronicle lines (design §13, §22)', () => {
  it('writes the whole line with the real count and mix, as the design shows it', () => {
    const inv = units({ spearman: 9, archer: 3, swordsman: 2 });
    const r = late({ grain: 360, wood: 120 }, {});
    const lost = fight(r, 1, inv, false);
    expect(armyLines(lost, r)).toEqual([
      {
        year: 36,
        kind: 'army',
        text:
          'Bandits (14: 9 spearmen, 3 archers, 2 swordsmen) broke through: they took 90 grain, 30 wood; ' +
          "no soldiers fell; they burned a Woodcutter's camp.",
      },
    ]);
    const guarded = late({}, { army: units({ spearman: 60 }) });
    const won = fight(
      guarded,
      slotWhere(1, (x) => x < 0.5),
      inv,
      false,
    );
    expect(armyLines(won, guarded)[0]!.text).toMatch(
      /^Bandits \(14: 9 spearmen, 3 archers, 2 swordsmen\) were driven off; \d+ soldiers? fell\.$/,
    );
  });

  it('keeps a line within the save limit even with huge numbers, dropping the mix', () => {
    const big = 123456789;
    const r = late(
      { grain: 1e9, flour: 1e9, wood: 1e9, ore: 1e9, gold: 1e9 },
      { buildings: { ...createRealm(1).buildings, camp: 9 } },
    );
    const after = fight(
      r,
      1,
      units({ spearman: big, archer: big, swordsman: big, cavalry: big, crossbowman: big }),
      false,
    );
    const text = armyLines(after, r)[0]!.text;
    expect(text.length).toBeLessThanOrEqual(200);
    expect(text).toMatch(/^Bandits \([0-9.e+]+\) broke through: /);
    expect(parse(serialize(after))).toEqual(after);
  });

  it('stays finite and ends with absurd numbers', () => {
    const r = late(
      { grain: 1e300, wood: 1e300 },
      { idle: 1e300, army: units({ spearman: 1e300 }) },
    );
    const u = invaders(r, 1);
    expect(UNITS.every((k) => Number.isFinite(u[k]))).toBe(true);
    const after = fight(r, 1, u, false);
    expect(Number.isNaN(after.army.spearman)).toBe(false);
    expect(Number.isNaN(after.stores.grain)).toBe(false);
  });
});

describe('away (design §11, §22)', () => {
  it('fights at most one invasion per hour away, the first slot after each full hour', () => {
    const r = late({}, { army: units({ spearman: 3 }) });
    const away = (seconds: number) => advance(r, seconds, { since: r.time }).realm;
    expect(fought(away(3599))).toBe(0);
    expect(fought(away(3600 + 120))).toBe(1);
    expect(fought(away(2 * 3600 + 120))).toBe(2);
    // No scout report while away, only the fight, and nothing waits to be announced.
    const one = away(3600 + 120);
    expect(one.scouted).toBeNull();
    expect(armyLines(one, r).every((c) => c.text.startsWith('Bandits ('))).toBe(true);
  });

  it('a lost defence costs stores only: no soldier, no building', () => {
    const r = late({ grain: 100, wood: 40 }, { army: units({ spearman: 4 }) });
    const away = fight(r, 1, units({ spearman: 50 }), true);
    expect(away.invasions.lost).toBe(1);
    expect(away.army).toEqual(r.army);
    expect(away.buildings).toEqual(r.buildings);
    expect(away.stores.grain).toBe(75);
    expect(away.stores.wood).toBe(30);
    expect(armyLines(away, r)[0]!.text).toBe(
      'Bandits (50: 50 spearmen) broke through: they took 25 grain, 10 wood.',
    );
  });

  it('a won defence costs nothing', () => {
    const r = late({}, { army: units({ spearman: 50 }) });
    const away = fight(
      r,
      slotWhere(r.seed, (x) => x < 0.5),
      units({ spearman: 1 }),
      true,
    );
    expect(away.army).toEqual(r.army);
    expect(away.stores).toEqual(r.stores);
    expect(armyLines(away, r)[0]!.text).toBe('Bandits (1: 1 spearman) were driven off.');
  });

  it('keeps the grace period', () => {
    // Slot 2 is the first after an hour away for this absence (it began an hour before the clock).
    const r = at(8 * 20);
    const away = { since: -3500 };
    expect(arrive(r, 2, away)).toBe(r);
    expect(fought(arrive(built(r, { barracks: 1 }), 2, away))).toBe(1);
    expect(fought(arrive(at(8 * 100), 2, away))).toBe(1);
  });

  it('8 h away with no army past year 30: one fight an hour, never fallen, no one lost and no building burned by an invader', () => {
    const start = late();
    const away = catchUp(start, MAX_CATCHUP);
    expect(isFallen(away)).toBe(false);
    expect(population(away)).toBeGreaterThanOrEqual(population(start));
    // One per full hour: the eighth hour ends with the cap, so seven or eight.
    expect(fought(away)).toBeGreaterThanOrEqual(7);
    expect(fought(away)).toBeLessThanOrEqual(8);
    // An invasion burns nothing while away (§11). A fire still can, and no one rebuilds while the lord is away (§6),
    // so only the fire's buildings may be fewer.
    expect(armyLines(away, start).some((c) => /burned/.test(c.text))).toBe(false);
    const fire: (keyof Realm['buildings'])[] = ['house', 'camp', 'tavern', 'fletcher'];
    for (const b of Object.keys(start.buildings) as (keyof Realm['buildings'])[])
      if (!fire.includes(b)) expect(away.buildings[b]).toBeGreaterThanOrEqual(start.buildings[b]);
    expect(away.time).toBe(start.time + MAX_CATCHUP);
  });

  it('8 h away with an army keeps every soldier', () => {
    const start = late({}, { army: units({ spearman: 3, archer: 2 }) });
    const away = catchUp(start, MAX_CATCHUP);
    expect(away.army).toEqual(start.army);
    expect(isFallen(away)).toBe(false);
  });
});

describe('the Wall (design §5, §22)', () => {
  const ready = (wall = 0): Realm =>
    built(late({ wood: 5000, ore: 5000, stone: 5000 }, { wall, storehouse: 3 }), {
      barracks: 1,
      mine: 1,
      quarry: 1,
    });

  it('costs 50 × 2^(n−1) wood and 30 × 2^(n−1) stone, with 50 × 2^(n−1) work, to level 5', () => {
    for (let n = 1; n <= WALL.max; n++) {
      expect(orderCost(ready(n - 1), 'wall')).toEqual({
        wood: 50 * 2 ** (n - 1),
        stone: 30 * 2 ** (n - 1),
      });
      expect(orderWork(ready(n - 1), 'wall')).toBe(50 * 2 ** (n - 1));
    }
    expect(orderBlock(ready(WALL.max), 'wall')).toBe('Already at its top level');
    expect(WALL.max).toBe(5);
  });

  it('needs a Barracks and a Quarry', () => {
    const r = built(ready(), { barracks: 0 });
    expect(unmetNeeds(r, 'wall')).toEqual([{ building: 'barracks', level: 1 }]);
    expect(orderBlock(r, 'wall')).toBe('Needs: Barracks');
    const dry = built(ready(), { quarry: 0 });
    expect(unmetNeeds(dry, 'wall')).toEqual([{ building: 'quarry', level: 1 }]);
    expect(orderBlock(dry, 'wall')).toBe('Needs: Quarry');
    expect(orderBlock(ready(), 'wall')).toBeNull();
  });

  it('is paid in stone, not ore: ore and the other stores are left alone', () => {
    const r = ready();
    const after = order(r, 'wall');
    const started = construct(after, 1000);
    expect(started.stores.stone).toBe(5000 - 30);
    expect(started.stores.ore).toBe(5000);
    // Without the stone the Wall's site waits, whatever ore and wood the realm holds.
    const bare: Realm = { ...r, stores: { ...r.stores, stone: 29 } };
    expect(canAfford(bare, orderCost(bare, 'wall'))).toBe(false);
    expect(canAfford(r, orderCost(r, 'wall'))).toBe(true);
  });

  it('is built level by level by command, and written to the Chronicle', () => {
    let r = order(ready(), 'wall');
    expect(r.queue.map((o) => [o.building, o.by])).toEqual([['wall', 'command']]);
    expect(r.chronicle.at(-1)!.text).toBe('Ordered Wall level 1.');
    r = construct(r, 1000);
    expect(r.wall).toBe(1);
    expect(r.chronicle.at(-1)).toMatchObject({
      kind: 'buildings',
      text: 'Raised the Wall to level 1.',
    });
    expect(r.stores.wood).toBe(5000 - 50);
    expect(r.stores.stone).toBe(5000 - 30);
    r = construct(order(r, 'wall'), 1000);
    expect(r.wall).toBe(2);
    expect(buildingDetail(r, 'wall')).toBe('+40% defence');
    expect(wallLine(r)).toBe('Wall level 2 (+40% defence)');
    expect(wallLine(createRealm(1))).toBe('Wall level 0 (+0% defence)');
  });

  it('is never petitioned for, and has a row in the Buildings tile', () => {
    expect(PETITIONABLE).not.toContain('wall');
    expect(CONSTRUCTIONS).toContain('wall');
  });

  it('raises the battle defence by 20% a level', () => {
    const r = ready(0);
    const guarded = { ...r, army: units({ spearman: 8 }) };
    const inv = units({ spearman: 8 });
    const bare = winChance(defence(guarded, inv), offence(guarded, inv));
    const walled = { ...guarded, wall: 3 };
    expect(defence(walled, inv)).toBeCloseTo(1.6 * defence(guarded, inv), 10);
    expect(winChance(defence(walled, inv), offence(walled, inv))).toBeGreaterThan(bare);
  });

  it('matches the cost table in the design doc', () => {
    const row = design.split('\n').find((l) => l.startsWith('| Cost | 50 wood, 30 stone'))!;
    const cells = row
      .split('|')
      .map((c) => c.trim())
      .slice(2, -1);
    const levels = Array.from({ length: WALL.max }, (_, i) => {
      const c = orderCost(ready(i), 'wall');
      return `${c.wood!.toLocaleString('en-US')} wood, ${c.stone} stone`;
    });
    expect(cells).toEqual(levels);
  });
});

describe('invasions in a save (design §22)', () => {
  /** A realm with an announced invasion, a Wall and a record of fights. */
  const announced = (): Realm => ({
    ...tick(at(329.75), STEP),
    wall: 3,
    invasions: { repelled: 4, lost: 2, live: 3 },
  });
  const edited = (change: (realm: Record<string, unknown>) => void, r = announced()) => {
    const save = JSON.parse(serialize(r));
    change(save.realm);
    return JSON.stringify(save);
  };

  it('comes back as it went, announcement and all', () => {
    const r = announced();
    expect(r.scouted).not.toBeNull();
    expect(parse(serialize(r))).toEqual(r);
    expect(parse(serialize(createRealm(3)))).toEqual(createRealm(3));
  });

  it('loads an announcement of 1e300 units each and plays through its arrival without NaN', () => {
    const base = announced();
    const huge = {
      ...base,
      scouted: {
        slot: base.scouted!.slot,
        units: units(Object.fromEntries(UNITS.map((u) => [u, 1e300]))),
        from: null,
      },
    };
    const back = parse(serialize(huge))!;
    expect(back).toEqual(huge);
    const after = advance(back, 31).realm;
    expect(fought(after)).toBe(back.invasions.repelled + back.invasions.lost + 1);
    const nums = [
      ...Object.values(after.stores),
      ...Object.values(after.army),
      after.invasions.repelled,
      after.invasions.lost,
      population(after),
    ];
    expect(nums.every((n) => Number.isFinite(n))).toBe(true);
    expect(parse(serialize(after))).toEqual(after);
  });

  it('keeps the same invasion after a reload, so replay matches live play', () => {
    const r = announced();
    const back = parse(serialize(r))!;
    expect(advance(back, 40).realm).toEqual(advance(r, 40).realm);
  });

  it.each(['wall', 'invasions', 'scouted'])('rejects a save with no %s', (key) => {
    expect(parse(edited((r) => delete r[key]))).toBeNull();
  });

  it.each([-1, 6, 1.5, '2', null, NaN, Infinity])('rejects a Wall level of %s', (v) => {
    expect(parse(edited((r) => (r.wall = v)))).toBeNull();
  });

  it.each([
    ['negative repelled', { repelled: -1, lost: 0, live: 0 }],
    ['fractional lost', { repelled: 0, lost: 0.5, live: 0 }],
    ['text', { repelled: '1', lost: 0, live: 0 }],
    ['a missing key', { repelled: 1, lost: 0 }],
    ['an extra key', { repelled: 1, lost: 1, live: 0, fled: 2 }],
    ['more live than fought', { repelled: 1, lost: 1, live: 3 }],
    ['negative live', { repelled: 1, lost: 1, live: -1 }],
    ['an array', [1, 2]],
    ['null', null],
  ])('rejects invasion counts with %s', (_, v) => {
    expect(parse(edited((r) => (r.invasions = v)))).toBeNull();
  });

  it.each([
    ['slot 0', (s: Record<string, unknown>) => (s.slot = 0)],
    ['a fractional slot', (s: Record<string, unknown>) => (s.slot = 5.5)],
    ['a slot not next', (s: Record<string, unknown>) => (s.slot = 7)],
    ['an old slot', (s: Record<string, unknown>) => (s.slot = 5)],
    ['a text slot', (s: Record<string, unknown>) => (s.slot = '6')],
    ['no units', (s: Record<string, unknown>) => delete s.units],
    ['an empty army', (s: Record<string, unknown>) => (s.units = { ...none })],
    ['a negative count', (s: Record<string, unknown>) => (s.units = { ...none, spearman: -1 })],
    ['a fractional count', (s: Record<string, unknown>) => (s.units = { ...none, spearman: 1.5 })],
    [
      'an unknown type',
      (s: Record<string, unknown>) => (s.units = { ...none, spearman: 1, wolf: 3 }),
    ],
    ['a missing type', (s: Record<string, unknown>) => (s.units = { spearman: 3 })],
  ])('rejects an announcement with %s', (_, change) => {
    expect(parse(edited((r) => change(r.scouted as Record<string, unknown>)))).toBeNull();
  });

  it('rejects an announcement outside the 30 s before its arrival', () => {
    expect(parse(edited((r) => ((r.time = 329.75), (r.year = 42))))).toBeNull();
    expect(parse(edited((r) => ((r.time = 360), (r.year = 46))))).toBeNull();
    expect(parse(edited((r) => ((r.time = 340), (r.year = 43))))).not.toBeNull();
    expect(
      parse(
        serialize({
          ...createRealm(1),
          scouted: { slot: 6, units: units({ archer: 2 }), from: null },
        }),
      ),
    ).toBeNull();
  });

  it.each(['scouted', 'wall', 'invasions'])('is not fooled by a polluted %s', (key) => {
    const text = serialize(announced()).replace(
      new RegExp('"' + key + '":'),
      '"__proto__":{"slot":6},"' + key + '":',
    );
    // Refused, or loaded without the planted key: nothing of it reaches the realm or Object.prototype.
    const loaded = parse(text);
    if (loaded) expect(loaded).toEqual(announced());
    expect(({} as Record<string, unknown>).slot).toBeUndefined();
  });

  it('is not fooled by a __proto__ in the announced units', () => {
    const text = serialize(announced()).replace(
      '"units":{',
      '"units":{"__proto__":{"spearman":9},',
    );
    expect(parse(text)).toBeNull();
    expect(({} as Record<string, unknown>).spearman).toBeUndefined();
  });

  it('writes lines the save always takes back, for every invasion seed', () => {
    let r = late({ grain: 300, wood: 100 });
    // Every second the people re-sort after a burnt building, as tick() does.
    for (let n = 1; n <= 80; n++) r = everySecond(fight(r, n, invaders(r, n), n % 2 === 0));
    expect(fought(r)).toBe(80);
    expect(parse(serialize(r))).toEqual(r);
  });
});

describe('the defend policy (design §18)', () => {
  const ready = (over: Partial<Realm> = {}, stores: Partial<Record<Resource, number>> = {}) => {
    const r = built(late({ wood: 400, ore: 200, ...stores }, over), { mine: 1, blacksmith: 1 });
    return { ...r, idle: 40 };
  };

  it('orders a Barracks first, then a Fletcher and an Armory, once each can be paid', () => {
    const r = decide(ready(), 'defend');
    expect(r.queue.map((o) => o.building)).toContain('barracks');
    const poor = decide(ready({}, { wood: 10, ore: 0 }), 'defend');
    expect(poor.queue).toHaveLength(0);
  });

  it('trains the counter to the announced type while its weapons are in store', () => {
    const base = built(ready({}, { spears: 5, bows: 5, swords: 5, shields: 5 }), { barracks: 1 });
    const spear = {
      ...base,
      scouted: { slot: 6, units: units({ spearman: 9, archer: 1 }), from: null },
    };
    expect(decide(spear, 'defend').training.map((t) => t.unit)).toEqual(['archer']);
    // With no bows, the swordsman is the other counter to spearmen.
    const noBows = { ...spear, stores: { ...spear.stores, bows: 0 } };
    expect(decide(noBows, 'defend').training.map((t) => t.unit)).toEqual(['swordsman']);
    // Announced archers: swordsmen counter them.
    const archers = { ...base, scouted: { slot: 6, units: units({ archer: 9 }), from: null } };
    expect(decide(archers, 'defend').training.map((t) => t.unit)).toEqual(['swordsman']);
  });

  it('keeps soldiers under a sixth of the people', () => {
    const base = built(ready({}, { spears: 50 }), { barracks: 1 });
    // Soldiers are over a sixth of everyone once there are a fifth as many as the civilians.
    let r: Realm = { ...base, army: units({ spearman: Math.ceil(population(base) / 5) }) };
    expect(decide(r, 'defend').training).toHaveLength(0);
    r = { ...base, army: units({ spearman: 0 }) };
    expect(decide(r, 'defend').training).toHaveLength(1);
  });

  it('raises the Wall a level at a time when it is paid for', () => {
    const r = decide(built(ready({}, { stone: 200 }), { barracks: 1, quarry: 1 }), 'defend');
    expect(r.queue.filter((o) => o.building === 'wall')).toHaveLength(1);
    expect(decide(r, 'defend').queue.filter((o) => o.building === 'wall')).toHaveLength(1);
  });

  it('orders a Quarry once the Barracks stands, and the Wall only once stone is in store', () => {
    const none = decide(ready(), 'defend');
    expect(none.queue.map((o) => o.building)).not.toContain('quarry');
    const r = decide(built(ready(), { barracks: 1 }), 'defend');
    expect(r.queue.map((o) => o.building)).toContain('quarry');
    // No Quarry yet, so no Wall.
    expect(r.queue.map((o) => o.building)).not.toContain('wall');
    const stocked = decide(built(ready({}, { stone: 200 }), { barracks: 1, quarry: 1 }), 'defend');
    expect(stocked.queue.map((o) => o.building)).toContain('wall');
  });
});
