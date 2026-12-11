import { describe, expect, it } from 'vitest';
import { createRealm, order, type Realm } from '../core/realm.ts';
import { parse, serialize } from '../core/save.ts';
import { BANNER, BANNER_HEIGHT, BANNER_WIDTH, banner, bannerScale } from './village.ts';

const start = (): Realm => createRealm(7);
const at = (b: ReturnType<typeof banner>, sprite: string) =>
  b.sprites.filter((s) => s.sprite === sprite);
const builds = (b: ReturnType<typeof banner>) =>
  b.sprites.filter((s) => s.sprite !== 'tree' && s.sprite !== 'villager');

describe('village banner (design §15)', () => {
  it('is 20 × 5 tiles, 320 × 80 px', () => {
    expect([BANNER_WIDTH, BANNER_HEIGHT]).toEqual([320, 80]);
  });

  it('draws one sprite per building in list order, left to right, row by row', () => {
    const b = banner(start());
    expect(builds(b)).toEqual([
      { x: 0, y: 0, sprite: 'house' },
      { x: 1, y: 0, sprite: 'house' },
      { x: 2, y: 0, sprite: 'house' },
      { x: 3, y: 0, sprite: 'farm' },
      { x: 4, y: 0, sprite: 'farm' },
      { x: 5, y: 0, sprite: 'camp' },
      { x: 6, y: 0, sprite: 'storehouse' },
    ]);
    const big = banner({ ...start(), buildings: { ...start().buildings, house: 25, tavern: 1 } });
    expect(builds(big).at(-2)).toEqual({ x: 8, y: 1, sprite: 'tavern' });
    expect(builds(big).at(-1)).toEqual({ x: 9, y: 1, sprite: 'storehouse' });
  });

  it('adds a building site at the next spot while one is being worked', () => {
    const realm = order(start(), 'house');
    const b = banner(realm);
    expect(at(b, 'site')).toEqual([{ x: 7, y: 0, sprite: 'site' }]);
    expect(b.description).toContain('a site going up');
    // A site that can't start (its cost isn't in store) isn't being worked.
    const waiting = order({ ...start(), stores: { ...start().stores, wood: 300 } }, 'mine');
    const poor = { ...waiting, stores: { ...waiting.stores, wood: 0 } };
    expect(at(banner(poor), 'site')).toEqual([]);
  });

  it('shows "+N more" on the last tile when the buildings outgrow 80 tiles', () => {
    const crowded = { ...start(), buildings: { ...start().buildings, house: 90 } };
    const b = banner(crowded);
    // 94 buildings: 79 drawn, the last tile says +15.
    expect(builds(b)).toHaveLength(79);
    expect(b.more).toEqual({ x: 19, y: 3, n: 94 - 79 });
    const withSite = banner(
      order({ ...crowded, stores: { ...crowded.stores, wood: 100 } }, 'farm'),
    );
    expect(at(withSite, 'site')).toEqual([{ x: 18, y: 3, sprite: 'site' }]);
    expect(withSite.more).toEqual({ x: 19, y: 3, n: 94 - 78 });
    // Exactly 80 fit with no "+N more".
    const full = { ...start(), buildings: { ...start().buildings, house: 76 } };
    expect(banner(full).more).toBeNull();
    expect(builds(banner(full))).toHaveLength(80);
  });

  it('never draws a tree on a building, a site or the "+N more" tile', () => {
    for (const seed of [1, 2, 3, 99, 0xffffffff]) {
      const realm = order(
        { ...createRealm(seed), buildings: { ...start().buildings, house: 90 } },
        'house',
      );
      const b = banner({ ...realm, stores: { ...realm.stores, wood: 100 } });
      const taken = new Set(builds(b).map((s) => `${s.x},${s.y}`));
      if (b.more) taken.add(`${b.more.x},${b.more.y}`);
      for (const t of at(b, 'tree')) expect(taken.has(`${t.x},${t.y}`)).toBe(false);
    }
  });

  it('places trees from the seed, on the building rows only, and keeps them as the village grows', () => {
    const a = at(banner(createRealm(1)), 'tree');
    const b = at(banner(createRealm(2)), 'tree');
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    for (const t of a) expect(t.y).toBeLessThan(BANNER.buildingRows);
    // A new House takes one spot; every other tree stays put.
    const grown = { ...createRealm(1), buildings: { ...createRealm(1).buildings, house: 4 } };
    const after = at(banner(grown), 'tree').map((t) => `${t.x},${t.y}`);
    const lost = a.filter((t) => !after.includes(`${t.x},${t.y}`));
    expect(lost.length).toBeLessThanOrEqual(1);
  });

  it('puts one villager per 10 people on the road, at most 20', () => {
    const road = (idle: number) =>
      at(
        banner({
          ...start(),
          idle,
          jobs: {
            ...start().jobs,
            farmer: 0,
            woodcutter: 0,
            miller: 0,
            miner: 0,
            smith: 0,
            keeper: 0,
            builder: 0,
          },
        }),
        'villager',
      );
    expect(road(10)).toEqual([{ x: 0, y: 4, sprite: 'villager' }]);
    expect(road(11)).toHaveLength(2);
    expect(road(0)).toHaveLength(0);
    expect(road(1)).toHaveLength(1);
    expect(road(500).map((v) => v.x)).toEqual([...Array(20).keys()]);
  });

  it('gives the same banner for the same realm', () => {
    const realm = order(createRealm(42), 'house');
    expect(banner(realm)).toEqual(banner(structuredClone(realm)));
  });

  it('describes the picture in words', () => {
    expect(banner(start()).description).toBe(
      "Hearthmoor: 3 Houses, 2 Farms, 1 Woodcutter's camp, 10 people",
    );
    const r = {
      ...start(),
      storehouse: 2,
      idle: 0,
      jobs: {
        ...start().jobs,
        farmer: 1,
        woodcutter: 0,
        miller: 0,
        miner: 0,
        smith: 0,
        keeper: 0,
        builder: 0,
      },
      buildings: { ...start().buildings, house: 1, mill: 1 },
    };
    expect(banner(r).description).toBe(
      "Hearthmoor: 1 House, 2 Farms, 1 Woodcutter's camp, 1 Mill, Storehouse level 2, 1 person",
    );
  });

  it('scales by the largest whole number that fits, at least × 1', () => {
    expect(bannerScale(320)).toBe(1);
    expect(bannerScale(639)).toBe(1);
    expect(bannerScale(640)).toBe(2);
    expect(bannerScale(752)).toBe(2);
    expect(bannerScale(200)).toBe(1);
    expect(bannerScale(0)).toBe(1);
  });

  it.each([1e300, 1e8, 2 ** 53])('stays cheap with a saved count of %d Houses', (houses) => {
    const json = JSON.parse(serialize(start()));
    json.realm.buildings.house = houses;
    const realm = parse(JSON.stringify(json));
    // The save accepts it, so this is the real path from a loaded save.
    expect(realm).not.toBeNull();
    const t = performance.now();
    const b = banner(realm!);
    expect(performance.now() - t).toBeLessThan(50);
    expect(builds(b)).toHaveLength(79);
    expect(Number.isFinite(b.more!.n)).toBe(true);
    expect(b.more!.n).toBe(houses + 4 - 79);
    expect(b.description).toMatch(/^Hearthmoor: \S+ Houses, 2 Farms, /);
  });
});
