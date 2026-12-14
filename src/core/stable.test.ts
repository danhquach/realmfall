import { describe, expect, it } from 'vitest';
import { train, trainBlock } from './army.ts';
import { buildingDetail } from './buildings.ts';
import { advance } from './loop.ts';
import { decide } from './sim.ts';
import { armyPower, beats } from './units.ts';
import {
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  PETITIONABLE,
  PLACES,
  canOrder,
  createRealm,
  order,
  orderBlock,
  orderCost,
  orderWork,
  places,
  tick,
  YEAR_SECONDS,
  type Realm,
} from './realm.ts';

/** A realm with the given buildings and stores added to a new one, and idle people to spare. */
function base(
  buildings: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
): Realm {
  const r = createRealm(1);
  return {
    ...r,
    idle: 10,
    buildings: { ...r.buildings, ...buildings },
    stores: { ...r.stores, grain: 1000, wood: 200, ...stores },
  };
}

describe('the Stable (§5)', () => {
  it('costs 70 wood and 50 work, is Military, employs no one and needs a Barracks', () => {
    const r = createRealm(1);
    const info = CONSTRUCTION_INFO.stable;
    expect(info.name).toBe('Stable');
    expect(info.category).toBe('military');
    expect(orderCost(r, 'stable')).toEqual({ wood: 70 });
    expect(orderWork(r, 'stable')).toBe(50);
    expect(info.needs).toEqual([{ building: 'barracks', level: 1 }]);
    expect(Object.keys(PLACES)).not.toContain('stable');
    expect(places(base({ stable: 3 }), 'fletcher')).toBe(0);
  });

  it('sits in the Military group, between the Armory and the Wall', () => {
    const military = CONSTRUCTIONS.filter((c) => CONSTRUCTION_INFO[c].category === 'military');
    expect(military).toEqual(['barracks', 'fletcher', 'armory', 'stable', 'wall']);
  });

  it('has a flat price: the second costs what the first did', () => {
    const two = base({ barracks: 1, stable: 2 });
    expect(orderCost(two, 'stable')).toEqual({ wood: 70 });
    expect(orderWork(two, 'stable')).toBe(50);
  });

  it('is a command only: nobody petitions for it', () => {
    expect(PETITIONABLE).not.toContain('stable');
  });

  it('needs a Barracks before it can be ordered', () => {
    const none = base();
    expect(canOrder(none, 'stable')).toBe(false);
    expect(orderBlock(none, 'stable', 1)).toMatch(/Barracks/);
    expect(order(none, 'stable')).toBe(none);
    const ok = base({ barracks: 1 });
    expect(canOrder(ok, 'stable')).toBe(true);
    expect(order(ok, 'stable').queue[0]).toMatchObject({ building: 'stable', by: 'command' });
  });

  it('is built like any building, and the Chronicle marks the first one', () => {
    let r = order(base({ barracks: 1, house: 3 }), 'stable');
    for (let i = 0; i < 300 && r.buildings.stable === 0; i++) r = tick(r, 1);
    expect(r.buildings.stable).toBe(1);
    const text =
      'The first Stable opens: the Barracks can now train cavalry from a horse and a sword.';
    expect(r.chronicle.map((c) => c.text)).toContain(text);
    expect(r.chronicle.map((c) => c.text)).not.toContain('Built a Stable.');
    r = order({ ...r, stores: { ...r.stores, wood: 200 } }, 'stable');
    for (let i = 0; i < 300 && r.buildings.stable === 1; i++) r = tick(r, 1);
    expect(r.buildings.stable).toBe(2);
    expect(r.chronicle.map((c) => c.text)).toContain('Built a Stable.');
    expect(r.chronicle.filter((c) => c.text.startsWith('The first Stable opens'))).toHaveLength(1);
  });

  it('shows what it does on its row of the Buildings tile', () => {
    expect(buildingDetail(base({ stable: 1 }), 'stable')).toBe('Trains cavalry');
  });
});

describe('training cavalry at the Stable (§21)', () => {
  const stocked = (b: Partial<Realm['buildings']>, s: Partial<Realm['stores']> = {}) =>
    base(b, { swords: 3, horses: 3, ...s });

  it('needs a Stable, a horse and a sword, each reported in turn', () => {
    expect(trainBlock(stocked({}), 'cavalry')).toBe('Needs a Barracks, a Stable');
    expect(trainBlock(stocked({ barracks: 1 }), 'cavalry')).toBe('Needs a Stable');
    expect(trainBlock(stocked({ stable: 1 }), 'cavalry')).toBe('Needs a Barracks');
    expect(trainBlock(stocked({ barracks: 1, stable: 1 }, { horses: 0 }), 'cavalry')).toBe(
      'Needs horses: 0 / 1',
    );
    expect(trainBlock(stocked({ barracks: 1, stable: 1 }, { swords: 0 }), 'cavalry')).toBe(
      'Needs swords: 0 / 1',
    );
    expect(trainBlock(stocked({ barracks: 1, stable: 1 }), 'cavalry')).toBeNull();
  });

  it('is turned away without a Stable and goes through with one', () => {
    const none = stocked({ barracks: 1 });
    expect(train(none, 'cavalry')).toBe(none);
    const ok = stocked({ barracks: 1, stable: 1 });
    const t = train(ok, 'cavalry');
    expect(t.training).toHaveLength(1);
    expect(t.stores.horses).toBe(2);
    expect(t.stores.swords).toBe(2);
  });

  it('does not change foot soldiers: they need no Stable', () => {
    expect(trainBlock(base({ barracks: 1 }, { spears: 1 }), 'spearman')).toBeNull();
  });

  it('turns a recruit into cavalry after the training time, counting in the army', () => {
    let r = train(stocked({ barracks: 1, stable: 1 }), 'cavalry');
    for (let i = 0; i < 10; i++) r = tick(r, 1);
    expect(r.army.cavalry).toBe(1);
    expect(r.training).toHaveLength(0);
  });
});

describe('cavalry counters hold in battle (§21 Counters)', () => {
  it('beats archers and crossbowmen, and is beaten by spearmen and halberdiers', () => {
    expect(['archer', 'crossbowman'].every((u) => beats('cavalry', u as 'archer'))).toBe(true);
    expect(beats('spearman', 'cavalry')).toBe(true);
    expect(beats('halberdier', 'cavalry')).toBe(true);
  });

  it('fights at x1.5 against what it beats, x0.67 against what beats it, base 4', () => {
    expect(armyPower({ cavalry: 1 }, { archer: 1 })).toBeCloseTo(4 * 1.5);
    expect(armyPower({ cavalry: 1 }, { crossbowman: 1 })).toBeCloseTo(4 * 1.5);
    expect(armyPower({ cavalry: 1 }, { spearman: 1 })).toBeCloseTo(4 * 0.67);
    expect(armyPower({ cavalry: 1 }, { halberdier: 1 })).toBeCloseTo(4 * 0.67);
    expect(armyPower({ cavalry: 1 }, { swordsman: 1 })).toBeCloseTo(4);
    expect(armyPower({ cavalry: 1 }, { cavalry: 1 })).toBeCloseTo(4);
  });

  it('out-fights the same number of spearmen against archers, and loses to them against spearmen', () => {
    expect(armyPower({ cavalry: 10 }, { archer: 10 })).toBeGreaterThan(
      armyPower({ spearman: 10 }, { archer: 10 }),
    );
    expect(armyPower({ cavalry: 10 }, { spearman: 10 })).toBeLessThan(
      armyPower({ spearman: 10 }, { spearman: 10 }) * 1.5,
    );
    expect(armyPower({ spearman: 10 }, { cavalry: 10 })).toBeGreaterThan(
      armyPower({ cavalry: 10 }, { spearman: 10 }),
    );
  });
});

describe('the defend and conquer policies use cavalry (§18)', () => {
  /** Plays `years` years of `policy` from a new realm on `seed`. */
  function play(seed: number, years: number, policy: 'defend' | 'conquer'): Realm {
    let r = createRealm(seed);
    for (let s = 0; s < years * YEAR_SECONDS; s++) r = advance(decide(r, policy), 1).realm;
    return r;
  }

  it.each([1, 2, 3, 4, 5])(
    'raises a Horse pasture and a Stable and trains cavalry by year 75 on seed %i (defend)',
    (seed) => {
      const r = play(seed, 75, 'defend');
      expect(r.buildings.horsePasture).toBeGreaterThanOrEqual(1);
      expect(r.buildings.stable).toBeGreaterThanOrEqual(1);
      expect(
        r.army.cavalry + r.training.filter((t) => t.unit === 'cavalry').length,
      ).toBeGreaterThan(0);
    },
  );

  it.each([1, 2, 3, 4, 5])(
    'raises a Horse pasture and a Stable and trains cavalry by year 75 on seed %i (conquer)',
    (seed) => {
      const r = play(seed, 75, 'conquer');
      expect(r.buildings.horsePasture).toBeGreaterThanOrEqual(1);
      expect(r.buildings.stable).toBeGreaterThanOrEqual(1);
      expect(
        r.army.cavalry + r.training.filter((t) => t.unit === 'cavalry').length,
      ).toBeGreaterThan(0);
    },
  );
});
