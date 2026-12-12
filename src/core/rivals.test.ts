import { describe, expect, it } from 'vitest';
import { advance, catchUp } from './loop.ts';
import {
  CHRONICLE_TEXT_MAX,
  JOBS,
  NO_UNITS,
  PEOPLE,
  RIVAL,
  RIVAL_ACTIONS,
  RIVAL_INFO,
  RIVAL_LEVELS,
  RIVAL_NAME,
  STYLE_MIX,
  UNITS,
  YEAR_SECONDS,
  arrive,
  battleChance,
  conquerRival,
  createRealm,
  defeatInvaders,
  fight,
  foe,
  growRivals,
  tick,
  housingCap,
  invasionWarning,
  payTribute,
  plunderRival,
  population,
  rivalBlock,
  rivalViews,
  scoutReport,
  scoutRival,
  shownChance,
  soldiers,
  startingRivals,
  storeCaps,
  unitTotal,
  type Realm,
  type Rival,
  type Units,
} from './realm.ts';

const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

const units = (a: Partial<Units>): Units => ({ ...NO_UNITS, ...a });
/** Every rival at peace, so nothing but the test's own choices make one hostile. */
const calm = (r: Realm): Realm => ({
  ...r,
  rivals: r.rivals.map((x) => ({ ...x, stance: 'peace' as const })),
});
/** A realm of year `year` with its clock to match, rivals at peace. */
function at(year = 1, over: Partial<Realm> = {}): Realm {
  const time = (year - 1) * YEAR_SECONDS;
  return { ...calm(createRealm(1)), time, year, ...over };
}
/** `realm` with rival `i` changed. */
function tweak(realm: Realm, i: number, over: Partial<Rival>): Realm {
  return { ...realm, rivals: realm.rivals.map((r, j) => (j === i ? { ...r, ...over } : r)) };
}
/** A realm with a legion that beats any early rival almost surely. */
const legion = (over: Partial<Realm> = {}): Realm =>
  at(1, { army: units({ swordsman: 200 }), idle: 30, ...over });
/** A rival with the army of `a` and plenty to plunder. */
const weak = (a: Partial<Units> = { spearman: 1 }): Partial<Rival> => ({
  army: units(a),
  stores: { grain: 1000, wood: 600, ore: 200, gold: 300 },
});
const total = (r: Rival) => unitTotal(r.army);
const armyLines = (r: Realm) => r.chronicle.filter((c) => c.kind === 'army').map((c) => c.text);
const last = (r: Realm) => r.chronicle.at(-1)!.text;
const id = (r: Realm, i = 0) => r.rivals[i]!.id;
type Loot = 'grain' | 'wood' | 'ore' | 'gold';

describe('the list of rivals (design §23)', () => {
  it('starts with two Villages and a Town, three in all, from the seed', () => {
    const rivals = createRealm(1).rivals;
    expect(rivals.map((r) => r.level)).toEqual(['village', 'village', 'town']);
    expect(rivals.map((r) => r.id)).toEqual([0, 1, 2]);
    expect(createRealm(1).rivals).toEqual(startingRivals(1));
    expect(createRealm(1).rivals).not.toEqual(createRealm(2).rivals);
  });

  it('gives each rival a generated name, all different', () => {
    for (let seed = 0; seed < 200; seed++) {
      const names = startingRivals(seed).map((r) => r.name);
      expect(new Set(names).size).toBe(3);
      for (const n of names) expect(n).toMatch(RIVAL_NAME);
    }
  });

  it("rolls stance, style and wall from the rival's own stream: about half start hostile", () => {
    let hostile = 0;
    const styles = new Set<string>();
    for (let seed = 0; seed < 300; seed++)
      for (const r of startingRivals(seed)) {
        hostile += r.stance === 'hostile' ? 1 : 0;
        styles.add(r.style);
        const [lo, hi] = RIVAL_INFO[r.level].wall;
        expect(r.wall).toBeGreaterThanOrEqual(lo);
        expect(r.wall).toBeLessThanOrEqual(hi);
      }
    expect(hostile / 900).toBeGreaterThan(0.4);
    expect(hostile / 900).toBeLessThan(0.6);
    expect([...styles].sort()).toEqual(['archers', 'foot', 'horse', 'mixed']);
  });

  it("starts each army at its level's start units, leaning to its style, with full stores", () => {
    for (const r of startingRivals(5)) {
      const info = RIVAL_INFO[r.level];
      expect(total(r)).toBe(info.start);
      expect(r.start).toBe(info.start);
      expect(r.ceiling).toBe(info.ceiling);
      const mix = STYLE_MIX[r.style];
      for (const u of UNITS) expect(Math.abs(r.army[u] - mix[u] * info.start)).toBeLessThan(1);
      expect(r.stores).toEqual({
        grain: 10 * info.start,
        wood: 6 * info.start,
        ore: 2 * info.start,
        gold: 3 * info.start,
      });
      expect(r.facts).toBeNull();
      expect(r.plundered).toBeNull();
    }
  });

  it('every generated name fits the pattern the save checks, and look-alikes do not', () => {
    for (let seed = 0; seed < 2000; seed++)
      for (const r of startingRivals(seed)) expect(RIVAL_NAME.test(r.name)).toBe(true);
    expect(RIVAL_NAME.test('hearthmoor')).toBe(false);
    expect(RIVAL_NAME.test('Kor' + String.fromCodePoint(0x200b) + 'wyn')).toBe(false);
    expect(RIVAL_NAME.test('Kor' + String.fromCodePoint(0x202e) + 'wyn')).toBe(false);
    expect(RIVAL_NAME.test('Korwyn 2')).toBe(false);
  });

  it('matches the numbers of the design table', () => {
    for (const level of RIVAL_LEVELS) {
      const i = RIVAL_INFO[level];
      const [lo, hi] = i.wall;
      const wall = lo === hi ? String(lo) : `${lo}–${hi}`;
      const row = `| ${i.name} | ${i.start} | ${i.ceiling} | ${Math.round(i.growth * 100)}% | ${wall} |`;
      expect(design).toContain(row);
    }
    expect(design).toContain('## 23. Rivals');
    expect(design).not.toContain('Scouting is how you learn');
  });
});

describe('growth and ceilings (design §23)', () => {
  it("adds the level's share of its start units a year, banking the part", () => {
    let r = at();
    expect(r.rivals[0]!.level).toBe('village');
    for (let y = 0; y < 26; y++) r = growRivals(r);
    // 2% of 6 is 0.12 a year: three whole units in 26 years, 0.12 banked.
    expect(total(r.rivals[0]!)).toBe(6 + 3);
    expect(r.rivals[0]!.growth).toBeCloseTo(0.12, 9);
    let t = at();
    for (let y = 0; y < 11; y++) t = growRivals(t);
    // 3% of 10 is 0.3 a year: three in 11 years.
    expect(total(t.rivals[2]!)).toBe(10 + 3);
  });

  it('never goes above its ceiling over thousands of years, and tops out there', () => {
    let r = at();
    for (let y = 0; y < 3600; y++) {
      r = growRivals(r);
      for (const x of r.rivals) expect(total(x)).toBeLessThanOrEqual(x.ceiling);
    }
    for (const x of r.rivals) expect(total(x)).toBe(x.ceiling);
    expect(r.rivals.map((x) => x.ceiling)).toEqual([12, 12, 30]);
  });

  it('keeps leaning to its style as it grows', () => {
    let r = at();
    for (let y = 0; y < 3600; y++) r = growRivals(r);
    for (const x of r.rivals)
      for (const u of UNITS)
        expect(Math.abs(x.army[u] - STYLE_MIX[x.style][u] * x.ceiling)).toBeLessThan(2);
  });

  it('keeps ceilings through live play and through 8 hours away', () => {
    for (const r of [advance(at(), 1000).realm, catchUp(at(), 8 * 3600)])
      for (const x of r.rivals) expect(total(x)).toBeLessThanOrEqual(x.ceiling);
    // A year passes every 8 s, so 3600 years in 8 hours bring every rival to its ceiling.
    for (const x of catchUp(at(), 8 * 3600).rivals) expect(total(x)).toBe(x.ceiling);
  });

  it('never goes above the ceiling after any number of lost battles', () => {
    let r = at(1, { army: units({ spearman: 1 }), idle: 20 });
    for (let i = 0; i < 300; i++) {
      r = { ...r, army: units({ spearman: 1 }) };
      r = i % 2 ? plunderRival(r, id(r, 2)) : conquerRival(r, id(r, 2));
      for (const x of r.rivals) expect(total(x)).toBeLessThanOrEqual(x.ceiling);
    }
  });

  it('refills plundered stores by 2% of full a year, up to full', () => {
    let r = tweak(at(), 0, { stores: { grain: 0, wood: 0, ore: 0, gold: 0 } });
    r = growRivals(r);
    const full = 10 * total(r.rivals[0]!);
    expect(r.rivals[0]!.stores.grain).toBeCloseTo(0.02 * full, 9);
    for (let y = 0; y < 100; y++) r = growRivals(r);
    const rival = r.rivals[0]!;
    expect(rival.stores.grain).toBeCloseTo(10 * total(rival), 6);
    expect(rival.stores.gold).toBeCloseTo(3 * total(rival), 6);
  });

  it('grows once for each year that begins, also in a long step', () => {
    const r = advance(at(), 100).realm;
    expect(r.year).toBe(13);
    // Twelve years of 0.12.
    expect(total(r.rivals[0]!)).toBe(7);
  });
});

describe('growth in one long step (design §23)', () => {
  it('runs once for each year crossed, however long the step', () => {
    const r = at();
    const long = tick(r, 3 * YEAR_SECONDS + 1);
    expect(long.year).toBe(4);
    let by = r;
    for (let y = 2; y <= 4; y++) by = growRivals({ ...by, year: y });
    expect(long.rivals.map((x) => [x.army, x.growth])).toEqual(
      by.rivals.map((x) => [x.army, x.growth]),
    );
    expect(long.rivals).not.toEqual(r.rivals);
  });
});

describe('scouting (design §23)', () => {
  it('costs 40 grain, always succeeds and reveals every fact as of now, stamped with the year', () => {
    const r = at(9);
    const x = r.rivals[1]!;
    const next = scoutRival(r, x.id);
    expect(next.stores.grain).toBe(r.stores.grain - RIVAL.scoutGrain);
    expect(next.rivals[1]!.facts).toEqual({
      year: 9,
      army: x.army,
      wall: x.wall,
      people: 3 * total(x),
      stores: x.stores,
    });
    expect(last(next)).toMatch(
      /^Scouted \w+ \(Village, at peace\): 6 units \(.*\), wall 0, 18 people\.$/,
    );
    expect(next.chronicle.at(-1)!.kind).toBe('army');
  });

  it('refreshes every fact when scouted again, and facts age while the rival grows', () => {
    let r = scoutRival(at(2), 0);
    const old = r.rivals[0]!.facts!;
    for (let y = 0; y < 30; y++) r = growRivals({ ...r, year: r.year + 1 });
    expect(r.rivals[0]!.facts).toEqual(old);
    expect(unitTotal(r.rivals[0]!.facts!.army)).toBeLessThan(total(r.rivals[0]!));
    const again = scoutRival(r, 0);
    expect(again.rivals[0]!.facts!.year).toBe(r.year);
    expect(again.rivals[0]!.facts!.army).toEqual(r.rivals[0]!.army);
  });

  it('is blocked without the grain, changing nothing', () => {
    const r = at(1, { stores: { ...at().stores, grain: 39.9 } });
    expect(rivalBlock(r, id(r), 'scout')).toBe('Needs grain: 39 / 40');
    expect(scoutRival(r, id(r))).toBe(r);
    expect(rivalBlock(at(), 99, 'scout')).toBe('No such rival');
    expect(scoutRival(at(), 99)).toEqual(at());
  });
});

describe('tribute (design §23)', () => {
  const rich = (stance: 'hostile' | 'peace' = 'hostile') =>
    tweak(at(1, { stores: { ...at().stores, gold: 50 } }), 0, { stance });

  it('costs 30 gold and makes a hostile rival at peace', () => {
    const r = rich();
    const next = payTribute(r, id(r));
    expect(next.stores.gold).toBe(20);
    expect(next.rivals[0]!.stance).toBe('peace');
    expect(last(next)).toBe(`Paid 30 gold to ${r.rivals[0]!.name}: it is at peace.`);
  });

  it('is blocked at peace and without the gold', () => {
    const peace = rich('peace');
    expect(rivalBlock(peace, id(peace), 'tribute')).toBe('At peace');
    expect(payTribute(peace, id(peace))).toBe(peace);
    const poor = tweak(at(), 0, { stance: 'hostile' });
    expect(rivalBlock(poor, id(poor), 'tribute')).toBe('Needs gold: 0 / 30');
    expect(payTribute(poor, id(poor))).toBe(poor);
  });

  it('calls off an invasion the rival had announced, and none from another', () => {
    const r = rich();
    const name = r.rivals[0]!.name;
    const announced = { ...r, scouted: { slot: 5, units: units({ spearman: 3 }), from: name } };
    expect(payTribute(announced, id(r)).scouted).toBeNull();
    const bandits = { ...r, scouted: { slot: 5, units: units({ spearman: 3 }), from: null } };
    expect(payTribute(bandits, id(r)).scouted).not.toBeNull();
  });
});

describe('battle against a rival (design §23)', () => {
  it('uses your power against its true mix and its power against yours, behind its wall', () => {
    const r = tweak(legion(), 2, { army: units({ archer: 10 }), wall: 1 });
    const x = r.rivals[2]!;
    const chance = battleChance(r, x.army, x.wall);
    // Swordsmen beat archers (x1.5); archers defending fight at x1.25 and are beaten by swordsmen (x0.67).
    const mine = 200 * 3 * 1.5;
    const theirs = 10 * 2 * 1.25 * 0.67 * 1.2;
    expect(chance).toBeCloseTo(mine ** 2 / (mine ** 2 + theirs ** 2), 9);
    expect(battleChance(r, x.army, 3)).toBeLessThan(chance);
  });

  it('needs at least one soldier; recruits do not count', () => {
    const r = at(1, { training: [{ unit: 'spearman', left: 3 }] });
    for (const a of ['plunder', 'conquer'] as const)
      expect(rivalBlock(r, id(r), a)).toBe('No soldiers');
    expect(plunderRival(r, id(r))).toBe(r);
    expect(conquerRival(r, id(r))).toBe(r);
    expect(rivalBlock(at(1, { army: units({ spearman: 1 }) }), id(r), 'conquer')).toBeNull();
  });

  it('rolls each battle from its own number, so a run replays', () => {
    const r = at(1, { army: units({ spearman: 20 }), idle: 20 });
    const a = plunderRival(r, id(r));
    expect(plunderRival(r, id(r))).toEqual(a);
    expect(a.rivalBattles).toBe(1);
    expect(plunderRival(a, id(a, 1)).rivalBattles).toBe(2);
  });
});

describe('plunder (design §23)', () => {
  it('on a win takes up to 10 loot per surviving soldier in proportion, and the rival stays hostile', () => {
    const r = tweak(legion({ army: units({ swordsman: 40 }) }), 0, weak());
    const next = plunderRival(r, id(r));
    const chance = battleChance(r, r.rivals[0]!.army, 0);
    const lost = Math.ceil(40 * (0.05 + 0.15 * (1 - chance)) - 1e-9);
    expect(soldiers(next)).toBe(40 - lost);
    const most = 10 * (40 - lost);
    const have = 1000 + 600 + 200 + 300;
    const got = (k: Loot) => r.rivals[0]!.stores[k] - next.rivals[0]!.stores[k];
    expect(got('grain')).toBe(Math.floor((1000 * most) / have));
    expect(got('wood')).toBe(Math.floor((600 * most) / have));
    expect(got('ore')).toBe(Math.floor((200 * most) / have));
    expect(got('gold')).toBe(Math.floor((300 * most) / have));
    expect(next.stores.grain).toBe(r.stores.grain + got('grain'));
    expect(next.stores.gold).toBe(Math.min(storeCaps(r).gold, got('gold')));
    expect(next.rivals[0]!.stance).toBe('hostile');
    expect(next.rivals[0]!.plundered).toBe(r.time);
    expect(next.rivals).toHaveLength(3);
    expect(next.conquests).toBe(0);
    expect(last(next)).toMatch(
      /^Plundered \w+ \(win chance \d+%\): took .*grain.*; \d+ soldiers? fell, .* of theirs fell\.$/,
    );
  });

  it('takes only what it holds, and what a full store cannot hold is lost', () => {
    const small = { grain: 100, wood: 60, ore: 20, gold: 300 };
    const r = tweak(legion(), 0, { ...weak(), stores: small });
    const next = plunderRival(r, id(r));
    expect(next.rivals[0]!.stores).toEqual({ grain: 0, wood: 0, ore: 0, gold: 0 });
    expect(next.stores.gold).toBe(storeCaps(r).gold);
    expect(next.stores.wood).toBe(Math.min(storeCaps(r).wood, r.stores.wood + 60));
  });

  it('reports what the store kept, and says when a full store lost the rest', () => {
    const base = legion();
    const r = tweak({ ...base, stores: { ...base.stores, gold: storeCaps(base).gold } }, 0, weak());
    const line = last(plunderRival(r, id(r)));
    expect(line).toMatch(/took \d+ grain.*\(rest lost\); /);
    expect(line).not.toMatch(/gold/);
    // Room for part of it: the gain is the part that fits.
    const part = { ...base.stores, gold: storeCaps(base).gold - 7 };
    const some = plunderRival(tweak({ ...base, stores: part }, 0, weak()), 0);
    expect(last(some)).toMatch(/\b7 gold\b.*\(rest lost\)/);
    expect(some.stores.gold).toBe(storeCaps(base).gold);
    // Everything fits: nothing is said about loss.
    const empty = { grain: 0, wood: 0, ore: 0, gold: 0 };
    expect(
      last(
        plunderRival(
          tweak({ ...base, stores: { ...base.stores, ...empty } }, 0, {
            ...weak(),
            stores: { grain: 10, wood: 6, ore: 2, gold: 3 },
          }),
          0,
        ),
      ),
    ).not.toMatch(/rest lost/);
  });

  it('costs the rival a quarter of its army even when there was nothing to take', () => {
    const empty = { grain: 0, wood: 0, ore: 0, gold: 0 };
    const r = tweak(legion(), 0, { ...weak({ spearman: 6, archer: 2 }), stores: empty });
    const next = plunderRival(r, id(r));
    expect(total(next.rivals[0]!)).toBe(6);
    expect(last(next)).toMatch(/took nothing; .*2 of theirs fell\./);
  });

  it('costs the rival a quarter of its army, spread over its types', () => {
    const r = tweak(legion(), 0, weak({ spearman: 6, archer: 2 }));
    const next = plunderRival(r, id(r));
    expect(total(next.rivals[0]!)).toBe(8 - 2);
    // The share of each is 1.5 and 0.5: the tie in the remainders goes to the first in the table.
    expect(next.rivals[0]!.army.spearman).toBe(4);
    expect(next.rivals[0]!.army.archer).toBe(2);
  });

  it('takes half as much from the same rival within 20 years, and all again after', () => {
    const first = plunderRival(tweak(legion(), 0, weak()), 0);
    const again = (later: number) =>
      tweak({ ...first, time: first.time + later, army: units({ swordsman: 40 }) }, 0, {
        stores: { grain: 10000, wood: 6000, ore: 2000, gold: 3000 },
      });
    const took = (r: Realm) => {
      const n = plunderRival(r, 0);
      const s = (k: Loot) => r.rivals[0]!.stores[k] - n.rivals[0]!.stores[k];
      return s('grain') + s('wood') + s('ore') + s('gold');
    };
    const full = took(again(160));
    const half = took(again(159));
    expect(full).toBeGreaterThan(300);
    // Each good rounds down, so the sums differ by at most the four goods.
    expect(Math.abs(half - Math.floor(full / 2))).toBeLessThanOrEqual(4);
  });

  it('makes a rival at peace hostile', () => {
    const r = tweak(legion(), 0, { ...weak(), stance: 'peace' });
    expect(plunderRival(r, id(r)).rivals[0]!.stance).toBe('hostile');
  });
});

describe('conquest (design §23)', () => {
  it('annexes the rival: its people join as idle, +10 housing, its stores come in to the caps', () => {
    const r = tweak(legion({ army: units({ swordsman: 40 }) }), 0, weak({ spearman: 6 }));
    const next = conquerRival(r, id(r));
    const chance = battleChance(r, r.rivals[0]!.army, 0);
    const lost = Math.ceil(40 * (0.1 + 0.3 * (1 - chance)) - 1e-9);
    expect(soldiers(next)).toBe(40 - lost);
    expect(next.conquests).toBe(1);
    expect(next.idle).toBe(r.idle + 18);
    expect(housingCap(next)).toBe(housingCap(r) + PEOPLE.landHousing);
    expect(next.stores.gold).toBe(storeCaps(r).gold);
    expect(next.stores.grain).toBe(Math.min(storeCaps(r).grain, r.stores.grain + 1000));
    expect(next.rivals).toHaveLength(3);
    expect(next.rivals.some((x) => x.name === r.rivals[0]!.name)).toBe(false);
    expect(population(next)).toBe(population(r) - lost + 18);
    expect(last(next)).toMatch(
      /^Conquered \w+ \(win chance \d+%\): 18 people joined, \+10 housing, took /,
    );
  });

  it('reports what the stores kept, and says when the caps lost the rest', () => {
    const base = legion();
    const caps = storeCaps(base);
    const r = tweak(base, 0, weak());
    const next = conquerRival(r, id(r));
    const gain = next.stores.gold - r.stores.gold;
    expect(gain).toBeLessThan(300);
    expect(last(next)).toContain(`${gain} gold`);
    expect(last(next)).not.toContain('300 gold');
    expect(last(next)).toMatch(/\(rest lost\); /);
    const roomy = { ...base.stores, grain: 0, wood: 0, ore: 0, gold: 0 };
    const fits = tweak({ ...base, stores: roomy }, 0, {
      ...weak(),
      stores: { grain: 10, wood: 6, ore: 2, gold: 3 },
    });
    expect(caps.gold).toBeGreaterThan(3);
    expect(last(conquerRival(fits, 0))).toMatch(/took 10 grain, 6 wood, 2 ore, 3 gold; /);
  });

  it('puts a replacement in the same place, one step further out, from the table by conquests', () => {
    let r = legion({ army: units({ swordsman: 2000 }), idle: 0 });
    for (let c = 1; c <= 8; c++) {
      r = tweak(r, 1, weak());
      const before = r.rivals.map((x) => x.name);
      r = conquerRival(r, id(r, 1));
      expect(r.conquests).toBe(c);
      expect(r.rivals).toHaveLength(3);
      expect(r.rivals[0]!.name).toBe(before[0]);
      expect(r.rivals[2]!.name).toBe(before[2]);
      expect(r.rivals[1]!.name).not.toBe(before[1]);
      expect(r.rivals[1]!.id).toBe(c + 2);
      expect(new Set(r.rivals.map((x) => x.name)).size).toBe(3);
      const n = r.rivals[1]!;
      const base = c <= 1 ? 0 : c <= 3 ? 2 : 4;
      const levels = c <= 1 ? ['village', 'town'] : c <= 3 ? ['town', 'land'] : ['land', 'country'];
      expect(levels).toContain(n.level);
      expect(n.start).toBe(Math.round(RIVAL_INFO[n.level].start * 1.25 ** (c - base)));
      expect(n.ceiling).toBe(Math.round(RIVAL_INFO[n.level].ceiling * 1.25 ** (c - base)));
      expect(total(n)).toBe(n.start);
    }
  });

  it('keeps supplying rivals, further and stronger, with a bounded scale', () => {
    // Each conquest costs at least a tenth of the soldiers, so 70 of them need a huge army.
    let r = legion({ army: units({ swordsman: 1e7 }) });
    for (let c = 1; c <= 70; c++) {
      r = tweak(r, 0, weak());
      r = conquerRival(r, id(r, 0));
    }
    const n = r.rivals[0]!;
    expect(r.conquests).toBe(70);
    expect(n.ceiling).toBeLessThanOrEqual(250 * 1.25 ** 60 + 1);
    expect(n.ceiling).toBeGreaterThan(250);
  });

  it('calls off an invasion the conquered rival had announced', () => {
    const r = tweak(legion(), 0, weak());
    const name = r.rivals[0]!.name;
    const announced = { ...r, scouted: { slot: 3, units: units({ spearman: 2 }), from: name } };
    expect(conquerRival(announced, id(r)).scouted).toBeNull();
  });

  it('a lost attack turns a rival at peace hostile and costs half the soldiers', () => {
    const r = at(1, { army: units({ spearman: 5 }), idle: 20 });
    const x = tweak(r, 2, { army: units({ cavalry: 29 }), stance: 'peace' });
    const next = conquerRival(x, id(x, 2));
    expect(next.rivals[2]!.stance).toBe('hostile');
    expect(soldiers(next)).toBe(5 - 3);
    expect(next.conquests).toBe(0);
    expect(total(next.rivals[2]!)).toBe(30);
    expect(last(next)).toMatch(
      /^Attacked \w+ and lost \(win chance \d+%\): 3 soldiers fell\. It is hostile\.$/,
    );
  });

  it('a lost battle gives the rival 10% more army, within its ceiling', () => {
    const r = tweak(at(1, { army: units({ spearman: 1 }) }), 2, { army: units({ cavalry: 20 }) });
    expect(total(plunderRival(r, id(r, 2)).rivals[2]!)).toBe(22);
    const near = tweak(r, 2, { army: units({ cavalry: 29 }) });
    expect(total(plunderRival(near, id(near, 2)).rivals[2]!)).toBe(30);
    const top = tweak(r, 2, { army: units({ cavalry: 30 }) });
    expect(total(plunderRival(top, id(top, 2)).rivals[2]!)).toBe(30);
  });
});

describe('the win chance shown (design §23)', () => {
  it('is "?" until the rival is scouted, then worked out from the facts', () => {
    const r = at(1, { army: units({ spearman: 12 }) });
    expect(shownChance(r, r.rivals[0]!)).toBeNull();
    expect(rivalViews(r)[0]!.chance).toBe('Win chance ?');
    const s = scoutRival(r, id(r));
    const x = s.rivals[0]!;
    expect(shownChance(s, x)).toBe(battleChance(s, x.facts!.army, x.facts!.wall));
    expect(rivalViews(s)[0]!.chance).toBe(`Win chance ${Math.round(shownChance(s, x)! * 100)}%`);
    expect(rivalViews(s)[1]!.chance).toBe('Win chance ?');
  });

  it('is computed from the scouted facts, not the live rival, against your army now', () => {
    const s = scoutRival(at(1, { army: units({ spearman: 12 }) }), 0);
    const seen = shownChance(s, s.rivals[0]!)!;
    let later = s;
    for (let y = 0; y < 60; y++) later = growRivals(later);
    expect(shownChance(later, later.rivals[0]!)).toBe(seen);
    expect(battleChance(later, later.rivals[0]!.army, later.rivals[0]!.wall)).toBeLessThan(seen);
    const bigger = { ...s, army: units({ spearman: 60 }) };
    expect(shownChance(bigger, bigger.rivals[0]!)!).toBeGreaterThan(seen);
    expect(shownChance({ ...s, army: NO_UNITS }, s.rivals[0]!)).toBe(0);
  });

  it('shows each fact with its year or "?" and a button that says why it cannot be pressed', () => {
    const r = at(7, { stores: { ...at().stores, grain: 10 } });
    const v = rivalViews(r)[0]!;
    expect(v.army).toBe('Army ?');
    expect(v.defences).toBe('Wall ? · People ?');
    expect(v.stores).toBe('Stores ?');
    expect(v.title).toMatch(/^\w+ · Village$/);
    expect(v.stance).toBe('at peace');
    expect(v.actions.scout.block).toBe('Needs grain: 10 / 40');
    expect(v.actions.tribute.block).toBe('At peace');
    expect(v.actions.plunder.block).toBe('No soldiers');
    expect(Object.keys(v.actions)).toEqual([...RIVAL_ACTIONS]);
    const s = rivalViews(scoutRival(at(7), 0))[0]!;
    expect(s.army).toMatch(/^Army 6: .* \(year 7\)$/);
    expect(s.defences).toBe('Wall 0 · People 18 (year 7)');
    expect(s.stores).toBe('Stores 60 grain, 36 wood, 12 ore, 18 gold (year 7)');
  });
});

describe('hostile rivals invade (design §22, §23)', () => {
  /** Year 36, a Barracks standing, rival 2 hostile with 30 units. */
  const hostile = (over: Partial<Realm> = {}) => {
    const r = at(36, over);
    const b = { ...r, buildings: { ...r.buildings, barracks: 1 } };
    return tweak(b, 2, { stance: 'hostile', army: units({ spearman: 20, archer: 10 }) });
  };

  it('sends 40 to 80% of the army of a hostile rival instead of bandits, and names it', () => {
    const r = hostile({
      army: units({ spearman: 100 }),
      invasions: { repelled: 9, lost: 0, live: 9 },
    });
    const name = r.rivals[2]!.name;
    for (let slot = 1; slot < 40; slot++) {
      const f = foe(r, slot);
      expect(f.from).toBe(name);
      expect(f.units.spearman).toBeGreaterThanOrEqual(Math.floor(20 * 0.4));
      expect(f.units.spearman).toBeLessThanOrEqual(Math.floor(20 * 0.8));
      expect(f.units.archer).toBeGreaterThanOrEqual(Math.floor(10 * 0.4));
      expect(f.units.archer).toBeLessThanOrEqual(Math.floor(10 * 0.8));
    }
    const live = scoutReport(r, 2);
    expect(live.scouted!.from).toBe(name);
    expect(last(live)).toMatch(
      new RegExp(`^Scouts report ${name}'s army on the road: about \\d+, `),
    );
    expect(last(live).length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
    expect(invasionWarning(live)).toMatch(new RegExp(`^${name}'s army arrives in \\d+ s: about`));
  });

  it('is bandits when every rival is at peace, and picks among the hostile ones', () => {
    const peaceful = calm(hostile());
    expect(foe(peaceful, 3).from).toBeNull();
    expect(invasionWarning(scoutReport(peaceful, 3))).toMatch(/^Bandits arrive in/);
    const two = tweak(hostile(), 0, { stance: 'hostile' });
    const names = new Set<string | null>();
    for (let slot = 1; slot < 60; slot++) names.add(foe(two, slot).from);
    expect([...names].sort()).toEqual([two.rivals[0]!.name, two.rivals[2]!.name].sort());
    const empty = tweak(hostile(), 2, { army: NO_UNITS });
    expect(foe(empty, 3).from).toBeNull();
  });

  it('keeps the grace period and the early cap', () => {
    const grace = { ...hostile(), year: 14, time: 104 };
    expect(scoutReport(grace, 2)).toBe(grace);
    const r = hostile({ army: units({ spearman: 4 }) });
    const capped = unitTotal(foe(r, 2).units);
    const open = unitTotal(foe({ ...r, invasions: { repelled: 5, lost: 0, live: 5 } }, 2).units);
    expect(capped).toBeLessThan(open);
  });

  it('a repelled rival loses the invaders from its army, and a lost defence leaves it whole', () => {
    const r = hostile({ army: units({ swordsman: 400 }) });
    const name = r.rivals[2]!.name;
    const sent = units({ spearman: 6, archer: 3 });
    const won = fight(r, 4, sent, false, name);
    expect(won.invasions.repelled).toBe(1);
    expect(won.rivals[2]!.army.spearman).toBe(14);
    expect(won.rivals[2]!.army.archer).toBe(7);
    expect(last(won)).toMatch(
      new RegExp(`^${name}'s army \\(9: 6 spearmen, 3 archers\\) was driven off`),
    );
    const lost = fight({ ...r, army: NO_UNITS }, 4, sent, false, name);
    expect(lost.rivals[2]!.army).toEqual(r.rivals[2]!.army);
    expect(last(lost)).toMatch(
      new RegExp(`^${name}'s army \\(9: 6 spearmen, 3 archers\\) broke through: `),
    );
    expect(defeatInvaders(r, 'Nobody', sent)).toBe(r);
    expect(defeatInvaders(r, name, units({ spearman: 99 })).rivals[2]!.army.spearman).toBe(0);
  });

  it('arrives as announced, from the rival that was announced', () => {
    const r = scoutReport(hostile({ army: units({ swordsman: 400 }) }), 2);
    const fought = arrive({ ...r, time: 120 }, 2, null);
    expect(fought.scouted).toBeNull();
    expect(fought.invasions.live).toBe(r.invasions.live + 1);
    expect(last(fought)).toContain(`${r.rivals[2]!.name}'s army`);
  });

  it('is fought while away only at the hourly slots, with no soldier lost', () => {
    const r = hostile({ army: units({ swordsman: 50 }) });
    const gone = catchUp(r, 7200);
    const lines = armyLines(gone).filter((t) => /driven off|broke through/.test(t));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.every((t) => !/soldiers? fell/.test(t))).toBe(true);
    expect(soldiers(gone)).toBeGreaterThanOrEqual(soldiers(r));
  });
});

describe('time away (design §11, §23)', () => {
  it('takes no action and keeps no rival over its ceiling', () => {
    const r = at(1, { army: units({ spearman: 30 }), idle: 30 });
    const away = catchUp(r, 8 * 3600);
    expect(away.conquests).toBe(0);
    expect(away.rivalBattles).toBe(0);
    for (const x of away.rivals) {
      expect(total(x)).toBeLessThanOrEqual(x.ceiling);
      expect(x.facts).toBeNull();
      expect(x.plundered).toBeNull();
    }
    expect(armyLines(away).some((t) => /Scouted|Plundered|Conquered|Paid/.test(t))).toBe(false);
  });

  it('never makes a rival unbeatable: after 8 hours a Village tops out at 12 units, a Town at 30', () => {
    const away = catchUp(at(), 8 * 3600);
    expect(away.rivals.map(total)).toEqual([12, 12, 30]);
    const strong = at(1, { army: units({ swordsman: 40 }) });
    const x = away.rivals[0]!;
    expect(battleChance({ ...strong, rivals: away.rivals }, x.army, x.wall)).toBeGreaterThan(0.8);
  });
});

describe('the Chronicle (design §13, §23)', () => {
  it('writes every action as an Army line, plain ASCII under the text limit', () => {
    let r = tweak(legion({ stores: { ...legion().stores, gold: 60 } }), 0, {
      ...weak(),
      stance: 'hostile',
    });
    const name = r.rivals[0]!.name;
    r = scoutRival(r, id(r, 0));
    r = payTribute(r, id(r, 0));
    r = plunderRival(r, id(r, 0));
    r = conquerRival(r, id(r, 0));
    r = plunderRival({ ...r, army: units({ spearman: 1 }) }, id(r, 2));
    const lines = r.chronicle.filter((c) => c.kind === 'army');
    expect(lines.map((l) => l.text.split(' ')[0])).toEqual([
      'Scouted',
      'Paid',
      'Plundered',
      'Conquered',
      'Attacked',
    ]);
    for (const l of lines) {
      expect(l.text).toMatch(/^[\x20-\x7e]+$/);
      expect(l.text.length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
    }
    expect(lines[0]!.text).toContain(name);
  });

  it('keeps a scout line short enough for the save when the army is huge', () => {
    const big = Object.fromEntries(UNITS.map((u) => [u, 1e8])) as Units;
    const r = tweak(at(), 0, { army: big, ceiling: 1e9, start: 1e9 });
    expect(last(scoutRival(r, id(r))).length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
  });
});

describe('a fallen realm (design §4)', () => {
  it('cannot act on a rival', () => {
    const dead = at(1, {
      idle: 0,
      army: NO_UNITS,
      jobs: Object.fromEntries(JOBS.map((j) => [j, 0])) as Realm['jobs'],
    });
    expect(population(dead)).toBe(0);
    expect(rivalBlock(dead, id(dead), 'scout')).toBe('The realm has fallen');
    expect(scoutRival(dead, id(dead))).toBe(dead);
  });
});
