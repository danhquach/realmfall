import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  STOREHOUSE,
  STOREHOUSE_GROWTH,
  STOREHOUSE_MAX,
  YEAR_SECONDS,
  construct,
  createRealm,
  order,
  orderBlock,
  orderCost,
  orderWork,
  petitionView,
  petitionsEverySecond,
  storeCaps,
  storehouseLevel,
  unmetNeeds,
  withinCaps,
  type Realm,
} from './realm.ts';

/** The caps and cost of design §5's Storehouse table, levels 0 to 3, written out by hand. */
const TABLE = [
  { caps: [300, 150, 150, 200, 100, 150, 30], cost: [0, 0] },
  { caps: [800, 400, 400, 500, 250, 400, 75], cost: [120, 0] },
  { caps: [2000, 1000, 1000, 1500, 600, 1000, 180], cost: [360, 40] },
  { caps: [5000, 2500, 2500, 4000, 1500, 2500, 450], cost: [1080, 120] },
].map((row) => ({
  ...row,
  // Gold, hops, ale, apples, horses and each of the seven weapon goods cap at Ore's cap (§5).
  caps: [...row.caps, ...Array(12).fill(row.caps[4])],
}));

const at = (level: number): Realm => ({ ...createRealm(1), storehouse: level });
const capsOf = (level: number) => RESOURCES.map((k) => storehouseLevel(level).caps[k]);

describe('Storehouse levels (§5)', () => {
  it.each([0, 1, 2, 3])('level %i has the caps and cost of the design table', (level) => {
    const row = TABLE[level]!;
    expect(capsOf(level)).toEqual(row.caps);
    expect(storehouseLevel(level).cost.wood ?? 0).toBe(row.cost[0]);
    expect(storehouseLevel(level).cost.ore ?? 0).toBe(row.cost[1]);
    expect(RESOURCES.map((k) => storeCaps(at(level))[k])).toEqual(row.caps);
    expect(STOREHOUSE).toHaveLength(4);
  });

  it.each([4, 5, 6, 10])('level %i is 3 times the level before, caps and cost', (level) => {
    const below = storehouseLevel(level - 1);
    const now = storehouseLevel(level);
    expect(STOREHOUSE_GROWTH).toBe(3);
    for (const k of RESOURCES) expect(now.caps[k]).toBe(below.caps[k] * 3);
    expect(now.cost.wood).toBe(below.cost.wood! * 3);
    expect(now.cost.ore).toBe(below.cost.ore! * 3);
  });

  it('spells out levels 4 and 5 from level 3', () => {
    expect(capsOf(4)).toEqual([
      15000,
      7500,
      7500,
      12000,
      4500,
      7500,
      1350,
      ...Array(12).fill(4500),
    ]);
    expect(storehouseLevel(4).cost).toEqual({ wood: 3240, ore: 360 });
    expect(capsOf(5)).toEqual([
      45000,
      22500,
      22500,
      36000,
      13500,
      22500,
      4050,
      ...Array(12).fill(13500),
    ]);
    expect(storehouseLevel(5).cost).toEqual({ wood: 9720, ore: 1080 });
  });

  it('each level raises every cap', () => {
    for (let level = 1; level <= 40; level++)
      for (const k of RESOURCES)
        expect(storehouseLevel(level).caps[k]).toBeGreaterThan(storehouseLevel(level - 1).caps[k]);
  });

  it('each level costs more than the one before: wood every level, ore from level 2', () => {
    for (let level = 2; level <= 40; level++) {
      const now = storehouseLevel(level).cost;
      const below = storehouseLevel(level - 1).cost;
      expect(now.wood!).toBeGreaterThan(below.wood!);
      expect(now.ore!).toBeGreaterThan(below.ore ?? 0);
    }
    expect(storehouseLevel(1).cost).toEqual({ wood: 120 });
  });

  it('a level always costs no more than the caps of the level below, so it can be saved for', () => {
    for (let level = 1; level <= 100; level++) {
      const caps = storehouseLevel(level - 1).caps;
      const cost = storehouseLevel(level).cost;
      for (const k of RESOURCES) expect(cost[k] ?? 0).toBeLessThanOrEqual(caps[k]);
      expect(withinCaps(at(level - 1), cost)).toBe(true);
    }
  });

  it('keeps every cap finite up to the top level', () => {
    for (const k of RESOURCES)
      expect(Number.isFinite(storehouseLevel(STOREHOUSE_MAX).caps[k])).toBe(true);
  });

  it('costs the table price and 30 × 2ⁿ⁻¹ build work for the next level', () => {
    for (let level = 0; level <= 5; level++) {
      const r = at(level);
      expect(orderCost(r, 'storehouse')).toEqual(storehouseLevel(level + 1).cost);
      expect(orderWork(r, 'storehouse')).toBe(30 * 2 ** level);
    }
  });

  it('needs nothing for level 1, and a Mine from level 2 (§5)', () => {
    expect(unmetNeeds(at(0), 'storehouse')).toEqual([]);
    for (const level of [1, 2, 5])
      expect(unmetNeeds(at(level), 'storehouse')).toEqual([{ building: 'mine', level: 1 }]);
    const mined = { ...at(1), buildings: { ...at(1).buildings, mine: 1 } };
    expect(unmetNeeds(mined, 'storehouse')).toEqual([]);
    expect(orderBlock(at(1), 'storehouse')).toBe('Needs: Mine');
  });

  it('applies the new caps when the level is built, not before', () => {
    const rich: Realm = {
      ...at(0),
      stores: {
        grain: 100,
        flour: 0,
        bread: 0,
        wood: 150,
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
    const queued = order(rich, 'storehouse');
    expect(queued.queue).toHaveLength(1);
    expect(storeCaps(queued).wood).toBe(200);
    const partway = construct(queued, 29);
    expect(partway.queue).toHaveLength(1);
    expect(storeCaps(partway).wood).toBe(200);
    const done = construct(queued, 30);
    expect(done.storehouse).toBe(1);
    expect(storeCaps(done).wood).toBe(500);
    // The cost was taken when work started.
    expect(done.stores.wood).toBe(30);
  });
});

describe('the Storehouse petition (§8)', () => {
  const capped = (level: number, store: 'wood' | 'ore', fields: Partial<Realm> = {}): Realm => {
    const r = at(level);
    return {
      ...r,
      idle: 20,
      mood: 60,
      stores: { ...r.stores, [store]: storeCaps(r)[store] },
      atCap: { ...r.atCap, [store]: YEAR_SECONDS },
      ...fields,
    };
  };

  it('asks for the next level, and says the caps it gives', () => {
    const r = petitionsEverySecond(capped(0, 'wood'));
    const view = petitionView(r).find((p) => p.building === 'storehouse')!;
    expect(view.label).toBe('Storehouse level 1');
    expect(view.cost).toEqual({ wood: 120 });
    expect(view.gives).toBe("Raises every store's cap (wood to 500, ore to 250)");
  });

  it('needs a Mine for level 2: no petition without one, one with a Mine', () => {
    const noMine = capped(1, 'wood');
    expect(petitionsEverySecond(noMine).petitions.map((p) => p.building)).not.toContain(
      'storehouse',
    );
    const mined = capped(1, 'wood', { buildings: { ...noMine.buildings, mine: 1 } });
    const r = petitionsEverySecond(mined);
    expect(r.petitions.map((p) => p.building)).toContain('storehouse');
    expect(petitionView(r).find((p) => p.building === 'storehouse')!.label).toBe(
      'Storehouse level 2',
    );
  });

  it('opens for ore at its cap as for wood, and for neither short of a whole year', () => {
    expect(petitionsEverySecond(capped(0, 'ore')).petitions.map((p) => p.building)).toContain(
      'storehouse',
    );
    const short = capped(0, 'wood', { atCap: { ...at(0).atCap, wood: YEAR_SECONDS - 2 } });
    expect(petitionsEverySecond(short).petitions.map((p) => p.building)).not.toContain(
      'storehouse',
    );
  });

  it('ignores grain, flour and tools at their cap', () => {
    const r: Realm = { ...at(0), idle: 20, mood: 60 };
    const caps = storeCaps(r);
    const full = {
      ...r,
      stores: { ...r.stores, grain: caps.grain, flour: caps.flour, tools: caps.tools },
      atCap: { ...r.atCap, grain: YEAR_SECONDS, flour: YEAR_SECONDS, tools: YEAR_SECONDS },
    };
    expect(petitionsEverySecond(full).petitions.map((p) => p.building)).not.toContain('storehouse');
  });
});
