import { describe, expect, it } from 'vitest';
import {
  MARKET,
  UNIT_INFO,
  buildingDetail,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  PETITION_RULES,
  YEAR_SECONDS,
  canOrder,
  createRealm,
  everySecond,
  moreCue,
  order,
  orderCost,
  orderWork,
  rates,
  shownArms,
  soldiers,
  storeBoxes,
  storeCaps,
  tick,
  upkeepCharged,
  upkeepOwed,
  type Realm,
} from './realm.ts';
import { advance } from './loop.ts';
import { decide, simulate, stallYear } from './sim.ts';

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

/** A fed village of `people` with the given buildings, stores and soldiers, and nothing to build. */
function village(
  people: number,
  built: Partial<Realm['buildings']> = {},
  stores: Partial<Realm['stores']> = {},
  spearmen = 0,
): Realm {
  const base = createRealm(1);
  return everySecond({
    ...base,
    idle: people,
    jobs: NOBODY,
    mood: 60,
    army: { ...base.army, spearman: spearmen },
    stores: { ...base.stores, grain: 250, wood: 0, ...stores },
    buildings: {
      ...Object.fromEntries(Object.keys(base.buildings).map((k) => [k, 0])),
      house: Math.floor((people + spearmen) / 5) + 1,
      wheatFarm: 8,
      ...built,
    } as Realm['buildings'],
  });
}

/** Whole seconds of live play. */
const run = (r: Realm, seconds: number): Realm => {
  for (let t = 0; t < seconds * 4; t++) r = tick(r, 0.25);
  return r;
};

const deserters = (r: Realm) => r.chronicle.filter((c) => c.text.includes('deserted')).length;

describe('the Market in the building table (design §5)', () => {
  it('is a Civil building, 100 wood and 60 work, with no workers and no needs', () => {
    expect(CONSTRUCTION_INFO.market).toMatchObject({
      name: 'Market',
      category: 'civil',
      cost: { wood: 100 },
      work: 60,
      levelled: false,
      max: Infinity,
      needs: [],
    });
    expect(CONSTRUCTIONS).toContain('market');
  });

  it('costs the same for every Market, however many stand', () => {
    const r = village(20, { market: 4 });
    expect(orderCost(r, 'market', 2)).toEqual({ wood: 200 });
    expect(orderWork(r, 'market')).toBe(60);
  });

  it('is a command, not a petition and not something people plan for themselves', () => {
    expect(PETITION_RULES.market).toBeUndefined();
    const r = village(20, {}, { wood: 500 });
    expect(r.queue.map((o) => o.building)).not.toContain('market');
    expect(canOrder(r, 'market')).toBe(true);
    expect(order(r, 'market').queue[0]).toMatchObject({ building: 'market', by: 'command' });
  });

  const buildOne = (r: Realm): Realm => {
    let next = order(r, 'market');
    for (let i = 0; i < 400 && next.queue.length > 0; i++) next = tick(next, 1);
    return next;
  };
  const lines = (r: Realm) => r.chronicle.filter((c) => c.kind === 'buildings').map((c) => c.text);

  it('is built like any building, and the first one has its own Chronicle line', () => {
    const r = buildOne(village(10, {}, { wood: 300 }));
    expect(r.buildings.market).toBe(1);
    expect(lines(r)).toContain(
      'The first Market opens: traders pay a tax in gold, and the soldiers must now be paid.',
    );
  });

  it('writes the plain line for a second Market, and the first line only once', () => {
    const second = buildOne(village(10, { market: 1 }, { wood: 300 }));
    expect(second.buildings.market).toBe(2);
    expect(lines(second)).toContain('Built a Market.');
    expect(lines(second).some((t) => t.startsWith('The first Market'))).toBe(false);
  });

  it('shows its gold a second in the Buildings tile', () => {
    expect(buildingDetail(village(10), 'market')).toBe('+0 gold/s');
    expect(buildingDetail(village(10, { market: 3 }), 'market')).toBe('+3 gold/s');
  });
});

describe('gold from the Markets (design §3, §5)', () => {
  it('brings in 1 gold a second for each Market, 8 a year', () => {
    expect(MARKET.gold).toBe(1);
    expect(rates(village(10), 1).gold).toBe(0);
    expect(rates(village(10, { market: 1 }), 1).gold).toBe(1);
    expect(rates(village(10, { market: 5 }), 1).gold).toBe(5);
    expect(YEAR_SECONDS * MARKET.gold).toBe(8);
  });

  it('fills the gold store over time, however the time is split', () => {
    const r = village(10, { market: 2 });
    expect(r.stores.gold).toBe(0);
    expect(run(r, 10).stores.gold).toBeCloseTo(20, 9);
    let split = r;
    for (let i = 0; i < 10; i++) split = tick(split, 1);
    expect(split.stores.gold).toBeCloseTo(20, 9);
  });

  it('brings none without a Market, and none from an empty realm of Markets that fell', () => {
    expect(run(village(10), 30).stores.gold).toBe(0);
  });

  it('stops at the gold cap and loses the rest', () => {
    const cap = storeCaps(createRealm(1)).gold;
    expect(cap).toBe(100);
    const r = village(10, { market: 3 }, { gold: 95 });
    const full = run(r, 10);
    expect(full.stores.gold).toBe(cap);
    expect(run(full, 60).stores.gold).toBe(cap);
    // A bigger Storehouse lets it climb again, to the new cap.
    const bigger = run({ ...full, storehouse: 1 }, 100);
    expect(bigger.stores.gold).toBe(storeCaps({ ...full, storehouse: 1 }).gold);
    expect(bigger.stores.gold).toBeGreaterThan(cap);
  });

  it('is shown as a box once a Market stands, marked Full at the cap', () => {
    expect(shownArms(village(10))).toEqual([]);
    expect(shownArms(village(10, { market: 1 }))).toEqual(['gold']);
    const box = (r: Realm) => storeBoxes(r).find((b) => b.good === 'gold')!;
    expect(box(village(10, { market: 1 })).shown).toBe(true);
    expect(box(village(10)).shown).toBe(false);
    const full = village(10, { market: 1 }, { gold: 100 });
    expect(box(full)).toMatchObject({ state: 'full', shown: true });
    expect(moreCue(0, false).visible).toBe(false);
  });

  it('keeps coming while away, the economy replayed in full (§11)', () => {
    const r = village(10, { market: 2 });
    expect(tick(r, 30, { since: 0 }).stores.gold).toBeCloseTo(60, 9);
  });
});

describe('upkeep and desertion run once a Market stands (design §21)', () => {
  it('is charged only while a Market stands', () => {
    expect(upkeepCharged(village(10, {}, {}, 10))).toBe(false);
    expect(upkeepCharged(village(10, { market: 1 }, {}, 10))).toBe(true);
    expect(upkeepCharged(village(10, { market: 3 }))).toBe(true);
  });

  it('draws nothing and sends no one home without a Market', () => {
    const r = run(village(10, {}, { gold: 0 }, 10), 30);
    expect(soldiers(r)).toBe(10);
    expect(r.stores.gold).toBe(0);
    expect(deserters(r)).toBe(0);
  });

  it('pays the soldiers out of the Market gold, and none desert while it covers them', () => {
    // 10 spearmen draw 1 gold/s; one Market brings 1 gold/s: the store stays where it was.
    expect(upkeepOwed(village(10, {}, {}, 10))).toBeCloseTo(10 * UNIT_INFO.spearman.upkeep, 12);
    const r = run(village(10, { market: 2 }, { gold: 20 }, 10), 60);
    expect(soldiers(r)).toBe(10);
    expect(deserters(r)).toBe(0);
    // 2 gold/s in, 1 gold/s out: 20 + 60 = 80.
    expect(r.stores.gold).toBeCloseTo(80, 6);
  });

  it('sends soldiers home when the Markets bring less than the soldiers draw', () => {
    // 40 spearmen draw 4 gold/s and one Market brings 1: the 20 gold is gone in under 7 s, then one leaves every 2 s.
    const start = village(10, { market: 1 }, { gold: 20 }, 40);
    const r = run(start, 60);
    expect(soldiers(r)).toBeLessThan(40);
    expect(deserters(r)).toBe(40 - soldiers(r));
    expect(r.chronicle.some((c) => c.text === 'A Spearman deserted: no gold for upkeep.')).toBe(
      true,
    );
    // They settle where the Markets pay them: 1 gold/s covers 10 spearmen. The one or two that go after that leave
    // with the village's mood, which the desertions pulled down, not for gold: the draw is paid and nothing is unpaid.
    const later = run(r, 200);
    expect(soldiers(later)).toBeLessThanOrEqual(10);
    expect(soldiers(later)).toBeGreaterThanOrEqual(8);
    expect(run(later, 100).stores.gold).toBeGreaterThanOrEqual(0);
    expect(deserters(run(later, 100))).toBe(deserters(later));
  });

  it.each([0.25, 1 / 3, 1, 0.1, 0.7])(
    'loses no one when the income exactly matches the draw, in steps of %d s (§21)',
    (dt) => {
      // 2 Spearmen, 7 Archers and 1 Crossbowman draw 0.1 gold/s each: summed in that order it is 1.0000000000000002,
      // and one Market brings exactly 1. A rounding error is not a shortfall.
      let r = village(10, { market: 1 }, { gold: 0 });
      r = { ...r, army: { ...r.army, spearman: 2, archer: 7, crossbowman: 1 } };
      expect(upkeepOwed(r)).toBeGreaterThan(MARKET.gold);
      expect(upkeepOwed(r)).toBeCloseTo(MARKET.gold, 12);
      for (let t = 0; t < 60 / dt; t++) {
        r = tick(r, dt);
        expect(r.unpaid).toBe(0);
      }
      expect(soldiers(r)).toBe(10);
      expect(deserters(r)).toBe(0);
      expect(r.stores.gold).toBeCloseTo(0, 6);
    },
  );

  it('still sends one home when the draw is a whole soldier over the income', () => {
    let r = village(10, { market: 1 }, { gold: 0 }, 11);
    for (let t = 0; t < 12; t++) r = tick(r, 0.25);
    expect(deserters(r)).toBe(1);
    for (let t = 0; t < 40; t++) r = tick(r, 0.25);
    expect(soldiers(r)).toBe(10);
    expect(deserters(r)).toBe(1);
  });

  it('pays the gold but sends no one home while away (§11)', () => {
    const r = village(10, {}, { gold: 5 }, 10);
    const away = tick({ ...r, buildings: { ...r.buildings, market: 1 } }, 100, { since: 0 });
    expect(soldiers(away)).toBe(10);
    expect(deserters(away)).toBe(0);
    expect(away.unpaid).toBe(0);
  });

  it('is live across a long advance: the same realm, played in one go or in steps', () => {
    const r = village(10, { market: 1 }, { gold: 20 }, 40);
    expect(advance(r, 90).realm).toEqual(advance(advance(r, 45).realm, 45).realm);
  });
});

describe('the defend policy keeps its soldiers paid (design §18)', () => {
  it('orders a Market once a Barracks stands, and another as the soldiers outgrow the gold', () => {
    const base = village(30, { barracks: 1 }, { wood: 500 });
    const ordered = decide(base, 'defend');
    expect(ordered.queue.map((q) => q.building)).toContain('market');
    const paid = village(30, { barracks: 1, market: 1 }, { wood: 500 }, 5);
    expect(decide(paid, 'defend').queue.map((q) => q.building)).not.toContain('market');
    const short = village(30, { barracks: 1, market: 1 }, { wood: 500 }, 15);
    expect(decide(short, 'defend').queue.map((q) => q.building)).toContain('market');
    // No Barracks, no army, so no Market for it.
    const none = village(30, {}, { wood: 500 });
    expect(decide(none, 'defend').queue.map((q) => q.building)).not.toContain('market');
  });

  it.each([1, 2, 3, 4, 5])('never stalls over 100 years on seed %i, soldiers paid', (seed) => {
    const rows = simulate(100, seed, 'defend');
    expect(stallYear(rows)).toBeNull();
    let r = createRealm(seed);
    let deserted = false;
    for (let s = 0; s < 100 * YEAR_SECONDS; s++) {
      r = advance(decide(r, 'defend'), 1).realm;
      // The Chronicle keeps only the latest lines, so look every second rather than at the end.
      deserted ||= deserters(r) > 0 || r.unpaid > 0;
    }
    expect(r.buildings.market).toBeGreaterThan(0);
    expect(deserted).toBe(false);
  });
});
