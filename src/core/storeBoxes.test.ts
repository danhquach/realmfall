import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  ARMS,
  BOX_CHARS,
  GOOD_LINES,
  HEADER_LINES,
  LOW_SECONDS,
  RESOURCES,
  YEAR_SECONDS,
  armyBox,
  boxState,
  compact,
  militaryLineShown,
  createRealm,
  moodBox,
  moodTerms,
  MOOD_NOTE,
  PETITIONABLE,
  moreCue,
  peopleBox,
  freeHomes,
  PEOPLE_NOTE_MAX,
  moodTarget,
  rateText,
  rates,
  FLOUR_STOCK,
  FLOUR_WAIT,
  smithing,
  toolsInUse,
  TOOLS,
  storeBoxes,
  storehouseLevel,
  type Realm,
  allMoodReasons,
  BAND_INFO,
  MOOD_BANDS,
  bandAnnouncement,
  bandEffect,
  wrappedLines,
} from './realm.ts';
import { POLICIES, decide } from './sim.ts';

/** The longest the mood cell's value can be: 3 digits, " · ", "Unhappy" and " ▲". */
const MOOD_VALUE_MAX = 3 + 3 + 7 + 2;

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

describe('rate cues say what happens to the good (§14)', () => {
  const base = createRealm(1);
  const caps = storehouseLevel(0).caps;
  const box = (realm: Realm, good: (typeof RESOURCES)[number]) =>
    storeBoxes(realm).find((b) => b.good === good)!;

  it('shows what is stored at a cap, and the surplus lost in the tooltip', () => {
    const realm: Realm = {
      ...base,
      jobs: { ...base.jobs, woodcutter: 5 },
      stores: { ...base.stores, wood: caps.wood },
    };
    expect(rates(realm).wood).toBeGreaterThan(0);
    const wood = box(realm, 'wood');
    expect(wood.state).toBe('full');
    expect(wood.rate).toBe(' +0.0/s Full');
    expect(wood.label).toBe(
      `Wood: ${caps.wood} of ${caps.wood}, +0.0/s, full, ${rateText(rates(realm).wood).slice(1)} lost`,
    );
  });

  it('keeps a real drain at a cap and says nothing is lost', () => {
    const realm: Realm = {
      ...base,
      jobs: { ...base.jobs, farmer: 0 },
      stores: { ...base.stores, grain: caps.grain },
    };
    expect(rates(realm).grain).toBeLessThan(0);
    const grain = box(realm, 'grain');
    expect(grain.state).toBe('full');
    expect(grain.rate).toMatch(/^ *−\d+\.\d\/s Full$/);
    expect(grain.label).not.toContain('lost');
  });

  it('says flour held at its no-Bakery stock waits for a Bakery', () => {
    const realm: Realm = {
      ...base,
      buildings: { ...base.buildings, mill: 1, bakery: 0 },
      jobs: { ...base.jobs, miller: 1 },
      stores: { ...base.stores, flour: FLOUR_STOCK },
    };
    const flour = box(realm, 'flour');
    expect(flour.rate).toBe(FLOUR_WAIT);
    expect(flour.rate).toHaveLength(BOX_CHARS.line);
    expect(flour.label).toContain('waits for a Bakery');
    expect(
      box({ ...realm, stores: { ...realm.stores, flour: FLOUR_STOCK - 1 } }, 'flour').rate,
    ).not.toBe(FLOUR_WAIT);
    const baked = { ...realm, buildings: { ...realm.buildings, bakery: 1 } };
    expect(box(baked, 'flour').rate).not.toBe(FLOUR_WAIT);
    expect(box(baked, 'flour').label).not.toContain('Bakery');
  });

  it('splits the tools rate into made and worn out, so a net 0 is explained', () => {
    const realm: Realm = {
      ...base,
      buildings: { ...base.buildings, blacksmith: 1 },
      jobs: { ...base.jobs, smith: 1, farmer: 20, woodcutter: 3, miner: 3 },
      stores: { ...base.stores, tools: 5, wood: 100, ore: 100 },
    };
    const tools = box(realm, 'tools');
    const made = smithing(realm);
    const worn = toolsInUse(realm) / TOOLS.wearSeconds;
    expect(tools.label).toContain(
      `made ${rateText(made).slice(1)}, worn out ${rateText(worn).slice(1)}, net ${rateText(made - worn)}`,
    );
    expect(box(realm, 'grain').label).not.toContain('worn out');
  });
});

describe('the stores bar has two lines (§14)', () => {
  const kingdom = [
    'grain',
    'flour',
    'bread',
    'wood',
    'ore',
    'stone',
    'tools',
    'gold',
    'hops',
    'ale',
    'apples',
  ];

  it('puts every good on exactly one line, set by the one table', () => {
    expect(Object.keys(GOOD_LINES).sort()).toEqual([...RESOURCES].sort());
    for (const good of RESOURCES) {
      expect(HEADER_LINES.filter((l) => GOOD_LINES[good] === l)).toHaveLength(1);
    }
    const boxes = storeBoxes(createRealm(1));
    for (const b of boxes) expect(b.line).toBe(GOOD_LINES[b.good]);
  });

  it('puts the kingdom goods on line 1 and horses and the weapon goods on line 2', () => {
    expect(RESOURCES.filter((g) => GOOD_LINES[g] === 'kingdom')).toEqual(kingdom);
    expect(RESOURCES.filter((g) => GOOD_LINES[g] === 'military')).toEqual(['horses', ...ARMS]);
  });

  it('drops line 2 until a military good matters or a soldier stands', () => {
    const realm = createRealm(1);
    expect(militaryLineShown(realm)).toBe(false);
    // Kingdom goods never open it, shown or not.
    expect(
      militaryLineShown({
        ...realm,
        buildings: { ...realm.buildings, market: 1, hopFarm: 1, brewery: 1, orchard: 1 },
        stores: { ...realm.stores, gold: 5, hops: 5, ale: 5, apples: 5 },
      }),
    ).toBe(false);
    expect(militaryLineShown({ ...realm, stores: { ...realm.stores, spears: 1 } })).toBe(true);
    expect(militaryLineShown({ ...realm, buildings: { ...realm.buildings, fletcher: 1 } })).toBe(
      true,
    );
    expect(
      militaryLineShown({ ...realm, buildings: { ...realm.buildings, horsePasture: 1 } }),
    ).toBe(true);
    expect(militaryLineShown({ ...realm, army: { ...realm.army, spearman: 1 } })).toBe(true);
  });

  it('reads the army box: soldiers and armour, in the fixed lengths', () => {
    const realm = createRealm(1);
    const none = armyBox(realm);
    expect(none.name).toBe('Soldiers');
    expect(none.value.trim()).toBe('0');
    const some = armyBox({
      ...realm,
      army: { ...realm.army, spearman: 7, archer: 5 },
      stores: { ...realm.stores, armour: 4.9 },
    });
    expect(some.value.trim()).toBe('12');
    expect(some.note.trim()).toBe('Armour 4');
    expect(some.label).toBe('Soldiers: 12 standing, 4 armoured');
  });

  it('keeps the army box the same length whatever the numbers', () => {
    const realm = createRealm(1);
    for (const n of [0, 1, 9999, 10_000, 2.5e6, 1e300, Number.MAX_VALUE, NaN, Infinity]) {
      const box = armyBox({
        ...realm,
        army: { ...realm.army, spearman: n },
        stores: { ...realm.stores, armour: n },
      });
      expect(box.value).toHaveLength(BOX_CHARS.amount);
      expect(box.note).toHaveLength(BOX_CHARS.line);
      expect(box.label.length).toBeLessThanOrEqual(
        'Soldiers: 99999 standing, 99999 armoured'.length,
      );
      expect(box.label).not.toContain('NaN');
    }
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
        // The note and the mood's value are not padded: the cluster's cells have a fixed width in the page,
        // and these are the longest they can be (a free-homes count is at most 5 characters).
        expect(people.note.length).toBeLessThanOrEqual(PEOPLE_NOTE_MAX);
        expect(moodBox(realm).value.length).toBeLessThanOrEqual(MOOD_VALUE_MAX);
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

  it('marks the people cell Full when no home is free, and says how many are free otherwise', () => {
    const realm = createRealm(1);
    const full = peopleBox({ ...realm, buildings: { ...realm.buildings, house: 0 } });
    expect(full.state).toBe('full');
    expect(full.note).toBe('No homes free');
    const open = peopleBox(realm);
    expect(open.state).toBe('ok');
    expect(open.note).toMatch(/^\d+ free homes$/);
    expect(open.note).not.toMatch(/room/i);
    expect(open.note.length).toBeLessThanOrEqual(PEOPLE_NOTE_MAX);
  });

  it('says "1 free home" for one, and compacts a big count', () => {
    const free = freeHomes;
    expect(free(1)).toBe('1 free home');
    expect(free(2)).toBe('2 free homes');
    expect(free(15_000)).toBe('15k free homes');
    expect(free(0)).toBe('No homes free');
    expect(free(-4)).toBe('No homes free');
    expect(free(Number.NaN)).toBe('No homes free');
    expect(`${free(99_999_999_999_999)} `.length).toBeLessThanOrEqual(PEOPLE_NOTE_MAX + 1);
  });
});

describe('the realm boxes', () => {
  it('shows mood with its band word and its reasons', () => {
    const box = moodBox({ ...createRealm(1), mood: 46.7 });
    expect(box.name).toBe('Mood');
    expect(box.value.startsWith('46 · Unhappy')).toBe(true);
    expect(box.note.split('\n')[0]).toBe('growth ×0.5, work ×0.85');
    expect(box.label).toMatch(/^Mood 46, Unhappy/);
    // The bands that cost nothing keep the band and its reasons.
    expect(moodBox({ ...createRealm(1), mood: 60 }).note.startsWith('Content')).toBe(true);
  });

  it('marks Angry like Out and Unhappy like Low, with the effect in words (§14)', () => {
    const at = (mood: number) => moodBox({ ...createRealm(1), mood });
    const angry = at(7);
    expect(angry.state).toBe('out');
    expect(angry.value).toContain('Angry');
    expect(angry.note.split('\n')[0]).toBe('1 leaves every 8 s, work ×0.7');
    expect(angry.label).toContain('1 leaves every 8 s, work ×0.7');
    expect(at(24.9).state).toBe('out');
    expect(at(25).state).toBe('low');
    expect(at(49.9).state).toBe('low');
    expect(at(50).state).toBe('ok');
    expect(at(90).state).toBe('ok');
    expect(at(90).note.startsWith('Joyful')).toBe(true);
    expect(at(50).label).not.toContain('leaves');
  });

  it('names the effect from the band numbers, and says a change of band once', () => {
    expect(bandEffect('angry')).toBe('1 leaves every 8 s, work ×0.7');
    expect(bandEffect('unhappy')).toBe('growth ×0.5, work ×0.85');
    expect(bandEffect('content')).toBe('');
    expect(bandEffect('joyful')).toBe('');
    expect(bandAnnouncement('unhappy', 'angry')).toBe(
      'Mood falls to Angry. 1 leaves every 8 s, work ×0.7.',
    );
    expect(bandAnnouncement('angry', 'unhappy')).toBe(
      'Mood rises to Unhappy. growth ×0.5, work ×0.85.',
    );
    expect(bandAnnouncement('unhappy', 'content')).toBe('Mood rises to Content.');
  });

  it('marks the drift toward the target: ▲ rising, ▼ falling, nothing when steady', () => {
    const base = createRealm(1);
    const target = moodTarget(base);
    const at = (mood: number) => moodBox({ ...base, mood });
    const up = at(Math.max(0, target - 10));
    const down = at(Math.min(100, target + 10));
    const flat = at(target);
    if (target >= 10) {
      expect(up.trend).toBe('rising');
      expect(up.value.endsWith(' ▲')).toBe(true);
      expect(up.label).toMatch(/\(rising\)$/);
    }
    if (target <= 90) {
      expect(down.trend).toBe('falling');
      expect(down.value.endsWith(' ▼')).toBe(true);
      expect(down.label).toMatch(/\(falling\)$/);
    }
    expect(flat.trend).toBe('steady');
    expect(flat.value).toMatch(/^\d+ · [A-Za-z]+$/);
    expect(flat.label).not.toMatch(/rising|falling/);
    // Under half a point from the target is steady: it arrives within the second.
    expect(at(target + 0.4).trend).toBe('steady');
    expect(at(target - 0.4).trend).toBe('steady');
  });

  it('names every band and keeps the value inside the cell over every mood', () => {
    for (let mood = 0; mood <= 100; mood += 0.5) {
      const { value } = moodBox({ ...createRealm(1), mood });
      expect(value.length).toBeLessThanOrEqual(MOOD_VALUE_MAX);
      expect(
        MOOD_BANDS.some((b) => value.includes(BAND_INFO[b].name)),
        value,
      ).toBe(true);
    }
  });
});

describe('the mood line is shown in full (§14)', () => {
  const reasons = [...allMoodReasons()].sort((a, b) => b.length - a.length);
  const [first, second] = reasons;

  it('finds its reasons in the core: the fixed ones, a petition per building and a demand per faction', () => {
    expect(reasons).toContain('crowded');
    expect(reasons.some((r) => r.endsWith(' petition waiting'))).toBe(true);
    expect(reasons.some((r) => r.endsWith(' demand more'))).toBe(true);
    expect(new Set(reasons).size).toBe(reasons.length);
  });

  it('fits the longest line of every band with the two longest reasons on the lines the box has', () => {
    for (const band of MOOD_BANDS) {
      const line = `${BAND_INFO[band].name}: ${first}, ${second}`;
      expect(wrappedLines(line, MOOD_NOTE.chars), line).toBeLessThanOrEqual(MOOD_NOTE.lines);
    }
  });

  it('fits the effect line and any one reason on the note of a marked band', () => {
    for (const band of MOOD_BANDS) {
      const effect = bandEffect(band);
      if (!effect) continue;
      expect(effect.length).toBeLessThanOrEqual(MOOD_NOTE.chars);
      for (const reason of reasons)
        expect(wrappedLines(`${effect}\n${reason}`, MOOD_NOTE.chars), reason).toBe(2);
    }
  });

  it('counts a line break as a new line', () => {
    expect(wrappedLines('aaaa\nbbbb', 20)).toBe(2);
    expect(wrappedLines('aaaa bbbb\ncccc', 20)).toBe(2);
  });

  it('fits every band with every pair of reasons', () => {
    for (const band of MOOD_BANDS)
      for (const a of reasons)
        for (const b of reasons)
          if (a !== b)
            expect(
              wrappedLines(`${BAND_INFO[band].name}: ${a}, ${b}`, MOOD_NOTE.chars),
            ).toBeLessThanOrEqual(MOOD_NOTE.lines);
  });

  it('lists every reason a realm can give, so no inline reason escapes the fit tests', () => {
    const base = createRealm(1);
    const realm: Realm = {
      ...base,
      petitions: PETITIONABLE.map((building) => ({ building, backers: 1, timer: 0, waited: 0 })),
      factions: {
        farmers: { ...base.factions.farmers, demand: 3 },
        craftsmen: { ...base.factions.craftsmen, demand: 3 },
        faithful: { ...base.factions.faithful, demand: 3 },
      },
    };
    const terms = moodTerms(realm);
    const known = new Set(allMoodReasons());
    expect(terms.length).toBeGreaterThan(PETITIONABLE.length);
    for (const term of terms) expect(known.has(term.reason), term.reason).toBe(true);
    // The realms of a long run too: every reason ever shown is a known one.
    play(20, 'grant-all', (r) => {
      for (const term of moodTerms(r)) expect(known.has(term.reason), term.reason).toBe(true);
    });
  });

  it('counts wrapped lines at spaces, splitting a word longer than a line', () => {
    expect(wrappedLines('', 10)).toBe(1);
    expect(wrappedLines('aaaa bbbb', 9)).toBe(1);
    expect(wrappedLines('aaaa bbbb', 8)).toBe(2);
    expect(wrappedLines('abcdefghijklmnop', 5)).toBe(4);
    expect(wrappedLines('ab abcdefghij', 5)).toBe(3);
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
