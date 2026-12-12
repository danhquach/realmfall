import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  BOX_CHARS,
  LOW_SECONDS,
  RESOURCES,
  YEAR_SECONDS,
  boxState,
  compact,
  createRealm,
  moodBox,
  moreCue,
  peopleBox,
  rateText,
  storeBoxes,
  storehouseLevel,
  type Realm,
} from './realm.ts';
import { POLICIES, decide } from './sim.ts';

/** Plays `years` years, once a second, handing every second's realm to `seen`. */
function play(years: number, policy: (typeof POLICIES)[number], seen: (r: Realm) => void): void {
  let realm = createRealm(1);
  for (let s = 0; s < years * YEAR_SECONDS; s++) {
    realm = advance(decide(realm, policy), 1).realm;
    seen(realm);
  }
}

describe('storeBoxes: a box for every good (§14)', () => {
  it('has one box per good in RESOURCES, in order, each with an amount, a cap and a rate', () => {
    const boxes = storeBoxes(createRealm(1));
    expect(boxes.map((b) => b.good)).toEqual([...RESOURCES]);
    for (const b of boxes) {
      expect(b.amount).toMatch(/^ *\d+[kMGT]? *\/\d+[kMGT]? *$/);
      expect(b.rate).toMatch(/[+−]\d/);
      expect(b.name).toBe(b.good.charAt(0).toUpperCase() + b.good.slice(1));
    }
  });

  it('shows hops once any are in store or a Hop farm stands', () => {
    const realm = createRealm(1);
    const shown = (r: typeof realm) => storeBoxes(r).find((b) => b.good === 'hops')!.shown;
    expect(shown(realm)).toBe(false);
    expect(shown({ ...realm, stores: { ...realm.stores, hops: 1 } })).toBe(true);
    expect(shown({ ...realm, buildings: { ...realm.buildings, hopFarm: 1 } })).toBe(true);
  });

  it('shows the core goods at once and gold and weapons only while they matter', () => {
    const fresh = storeBoxes(createRealm(1));
    expect(fresh.filter((b) => b.shown).map((b) => b.good)).toEqual([
      'grain',
      'flour',
      'bread',
      'wood',
      'ore',
      'stone',
      'tools',
    ]);
    const realm = createRealm(1);
    const withFletcher = storeBoxes({
      ...realm,
      buildings: { ...realm.buildings, fletcher: 1 },
      stores: { ...realm.stores, gold: 5 },
    });
    const shown = withFletcher.filter((b) => b.shown).map((b) => b.good);
    expect(shown).toEqual(expect.arrayContaining(['gold', 'bows', 'crossbows']));
    expect(shown).not.toContain('swords');
  });

  it('reads the realm: amount, cap and rate as text', () => {
    const realm = createRealm(1);
    const grain = storeBoxes({ ...realm, stores: { ...realm.stores, grain: 120 } })[0]!;
    expect(grain.amount).toBe('  120/300  ');
    expect(grain.rate).toMatch(/^ +[+−]\d+\.\d\/s {5}$|^ +[+−]\d+\.\d\/s \w+ *$/);
    expect(grain.label).toContain('Grain: 120 of 300');
  });
});

describe('box width stays the same as the numbers change (§14 A steady screen)', () => {
  // The boxes are fixed-width in CSS and their lines are padded text, so the width holds while
  // every line keeps its length. Checked every second of 100 years under every policy.
  for (const policy of POLICIES) {
    it(`every line keeps its length over 100 years (${policy})`, () => {
      const states = new Set<string>();
      let steps = 0;
      play(100, policy, (realm) => {
        steps++;
        for (const b of storeBoxes(realm)) {
          expect(b.amount).toHaveLength(BOX_CHARS.amount);
          expect(b.rate).toHaveLength(BOX_CHARS.line);
          states.add(b.state);
        }
        const people = peopleBox(realm);
        expect(people.value).toHaveLength(BOX_CHARS.amount);
        expect(people.note).toHaveLength(BOX_CHARS.line);
        expect(moodBox(realm).value).toHaveLength(7);
      });
      expect(steps).toBe(100 * YEAR_SECONDS);
      // The marks do occur in a long run, so the lengths above were checked on marked boxes too.
      expect(states.has('full')).toBe(true);
    });
  }

  it('keeps every line the same length at the largest Storehouse levels and amounts', () => {
    const base = createRealm(1);
    for (const level of [0, 3, 4, 10, 30, 100, 500]) {
      const caps = storehouseLevel(level).caps;
      for (const fill of [0, 0.5, 1]) {
        const stores = { ...base.stores };
        for (const k of RESOURCES) stores[k] = caps[k] * fill;
        for (const b of storeBoxes({ ...base, storehouse: level, stores })) {
          expect(b.amount).toHaveLength(BOX_CHARS.amount);
          expect(b.rate).toHaveLength(BOX_CHARS.line);
        }
      }
    }
  });
});

describe('compact and rateText', () => {
  it('keeps a number to at most 5 characters', () => {
    expect(compact(0)).toBe('0');
    expect(compact(9999.9)).toBe('9999');
    expect(compact(10_000)).toBe('10k');
    expect(compact(15_400)).toBe('15k');
    expect(compact(2_500_000)).toBe('2M');
    expect(compact(7e9)).toBe('7G');
    expect(compact(3e12)).toBe('3T');
    expect(compact(1.2e300)).toBe('1e300');
    for (const n of [NaN, Infinity, -Infinity, -5, 1e308])
      expect(compact(n).length).toBeLessThanOrEqual(5);
    expect(compact(NaN)).toBe('?');
  });

  it('writes a rate with its sign, never a minus for a drain too small to show', () => {
    expect(rateText(1.234)).toBe('+1.2/s');
    expect(rateText(-0.04)).toBe('+0.0/s');
    expect(rateText(-12)).toBe('−12.0/s');
    expect(rateText(1234)).toBe('+1234/s');
    expect(rateText(5e20).length).toBeLessThanOrEqual(BOX_CHARS.rate);
    expect(rateText(NaN)).toBe('+0.0/s');
  });
});

describe('a box at its cap or falling to 0 is marked (§14)', () => {
  it('marks Full at the cap, Out at 0 and falling, Low when it would empty within LOW_SECONDS', () => {
    expect(boxState(300, 300, 1)).toBe('full');
    expect(boxState(300, 300, -1)).toBe('full');
    expect(boxState(0, 300, -2)).toBe('out');
    expect(boxState(0.4, 300, -2)).toBe('out');
    expect(boxState(10, 300, -1)).toBe('low');
    expect(boxState(LOW_SECONDS, 300, -1)).toBe('low');
    expect(boxState(LOW_SECONDS + 1, 300, -1)).toBe('ok');
  });

  it('leaves a steady or rising good unmarked, and a drain too small to show', () => {
    expect(boxState(0, 300, 0)).toBe('ok');
    expect(boxState(0, 300, 1)).toBe('ok');
    expect(boxState(5, 300, -0.04)).toBe('ok');
    expect(boxState(100, 300, 2)).toBe('ok');
  });

  it('puts the cue word in the box text, not in colour alone', () => {
    const realm = createRealm(1);
    const caps = storehouseLevel(0).caps;
    const full = storeBoxes({ ...realm, stores: { ...realm.stores, wood: caps.wood } })[3]!;
    expect(full.state).toBe('full');
    expect(full.cue).toBe('Full');
    expect(full.rate.trimEnd().endsWith('Full')).toBe(true);
    expect(full.label).toContain('full');
    const empty = storeBoxes({
      ...realm,
      jobs: { ...realm.jobs, farmer: 0 },
      stores: { ...realm.stores, grain: 0, flour: 0 },
    })[0]!;
    expect(empty.state).toBe('out');
    expect(empty.rate.trimEnd().endsWith('Out')).toBe(true);
  });

  it('marks the people box Full when there is no room', () => {
    const realm = createRealm(1);
    const full = peopleBox({ ...realm, buildings: { ...realm.buildings, house: 0 } });
    expect(full.state).toBe('full');
    expect(full.note.trimEnd()).toBe('No room');
    expect(peopleBox(realm).note.trimEnd()).toMatch(/^Room \d+$/);
  });
});

describe('the realm boxes', () => {
  it('shows mood with its band word and its reasons', () => {
    const box = moodBox({ ...createRealm(1), mood: 46.7 });
    expect(box.name).toBe('Mood');
    expect(box.value).toBe(' 46/100');
    expect(box.note.startsWith('Unhappy')).toBe(true);
    expect(box.label).toMatch(/^Mood 46, Unhappy/);
  });
});

describe("the phone bar's toggle", () => {
  it('counts what is cut off, says Show less while open, and hides when there is nothing to show', () => {
    expect(moreCue(8, false)).toEqual({
      visible: true,
      text: '+8 more',
      label: 'Show 8 more goods',
    });
    expect(moreCue(1, false).label).toBe('Show 1 more good');
    expect(moreCue(0, false).visible).toBe(false);
    expect(moreCue(0, true)).toEqual({
      visible: true,
      text: 'Show less',
      label: 'Show fewer goods',
    });
  });

  it('names the worst hidden mark on the button and every hidden mark in its label', () => {
    expect(moreCue(8, false, { out: 1 })).toEqual({
      visible: true,
      text: '+8 · 1 Out',
      label: 'Show 8 more goods: 1 out',
    });
    const mixed = moreCue(5, false, { full: 2, low: 1 });
    expect(mixed.text).toBe('+5 · 1 Low');
    expect(mixed.label).toBe('Show 5 more goods: 1 low, 2 full');
    expect(moreCue(3, false, { full: 1 }).text).toBe('+3 · 1 Full');
    expect(moreCue(3, false, { out: 0 }).text).toBe('+3 more');
    // Open, the button no longer names marks: every box is in view.
    expect(moreCue(8, true, { out: 1 }).text).toBe('Show less');
  });
});
