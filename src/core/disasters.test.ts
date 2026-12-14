import { describe, expect, it } from 'vitest';
import { catchUp, MAX_CATCHUP } from './loop.ts';
import {
  answerByDefault,
  answerCard,
  applyEvent,
  awayDisaster,
  CARD_IDS,
  CARDS,
  cardViews,
  CHRONICLE_TEXT_MAX,
  createRealm,
  DISASTER,
  DISASTER_IDS,
  disasterPossible,
  droughtPercent,
  farmerOutput,
  fireToll,
  FIREABLE,
  isFallen,
  loseOne,
  openCard,
  optionBlock,
  optionText,
  order,
  population,
  possibleEvents,
  rates,
  sickCount,
  tick,
  YEAR_SECONDS,
  type Realm,
} from './realm.ts';
import { simulate, stallYear } from './sim.ts';
import { parse, serialize } from './save.ts';

const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

/** 10 people (6 farmers, 2 woodcutters, 2 idle), 3 Houses, 2 Wheat farms, a camp, 100 grain and 60 wood. */
const base = (): Realm => createRealm(5);
const withBuildings = (r: Realm, b: Partial<Realm['buildings']>): Realm => ({
  ...r,
  buildings: { ...r.buildings, ...b },
});
const withStores = (r: Realm, s: Partial<Realm['stores']>): Realm => ({
  ...r,
  stores: { ...r.stores, ...s },
});
const noJobs = (): Realm['jobs'] =>
  Object.fromEntries(Object.keys(base().jobs).map((k) => [k, 0])) as Realm['jobs'];
const last = (r: Realm) => r.chronicle.at(-1)!;
const events = (r: Realm) => r.chronicle.filter((c) => c.kind === 'events');
/** Everything a disaster needs to be able to happen: 12 Houses, a Mine, grain and wood. */
const stage = (): Realm =>
  withStores(withBuildings(base(), { house: 12, mine: 1 }), { grain: 200, wood: 200 });
/** Card `id` opened, then answered with option `i`. */
const answered = (r: Realm, id: (typeof CARD_IDS)[number], i: 0 | 1) =>
  answerCard(openCard(r, id), id, i);
/** Ticks `seconds` with no card ever open, so only the disaster's own effect runs. */
function run(r: Realm, seconds: number): Realm {
  let x = r;
  for (let i = 0; i < seconds * 4; i++) x = tick({ ...x, cards: [] }, 0.25);
  return x;
}

describe('disasters (design §12)', () => {
  it('has at least 4 disasters: fire, flood, drought, plague and a mine collapse', () => {
    expect([...DISASTER_IDS]).toEqual(['fire', 'flood', 'drought', 'plague', 'collapse']);
    for (const id of DISASTER_IDS) {
      expect(design).toContain(CARDS[id].title);
      // The default is free: what the lord can pay for is the better answer.
      expect(CARDS[id].options[CARDS[id].default].cost).toEqual({});
    }
  });

  describe('fire', () => {
    it('burns 1 building, and 1 more for each 5 Houses, at most 4', () => {
      const toll = (houses: number) => fireToll(withBuildings(base(), { house: houses }));
      expect([3, 4, 5, 9, 10, 14, 15, 19, 20, 40].map(toll)).toEqual([
        1, 1, 2, 2, 3, 3, 4, 4, 4, 4,
      ]);
      expect(DISASTER.fire.maxToll).toBe(4);
    });

    it('is worse with many wooden Houses: letting it burn takes the toll, mostly Houses', () => {
      const few = answered(withBuildings(stage(), { house: 3 }), 'fire', 1);
      const many = answered(stage(), 'fire', 1);
      expect(few.buildings.house).toBe(2);
      expect(many.buildings.house).toBe(9);
      expect(last(many).text).toBe('Fire: let it burn (-3 Houses).');
      // A tie goes to the first of the table: House before camp.
      const tied = answered(withBuildings(base(), { house: 1, camp: 1 }), 'fire', 1);
      expect(tied.buildings).toMatchObject({ house: 0, camp: 1 });
    });

    it('can be fought: 30 wood saves two buildings of the toll', () => {
      const open = openCard(stage(), 'fire');
      expect(optionBlock(withStores(open, { wood: 29 }), 'fire', 0)).toBe('needs 30 wood');
      const fought = answerCard(open, 'fire', 0);
      const burned = answerCard(open, 'fire', 1);
      expect(fought.stores.wood).toBe(170);
      expect(fought.buildings.house).toBe(11);
      expect(burned.buildings.house).toBe(9);
      expect(last(fought).text).toBe('Fire: fought the fire (-30 wood, -1 House).');
    });

    it('spares farms, Mills and Bakeries, and does not open with nothing wooden to burn', () => {
      const bare = withBuildings(base(), { house: 0, camp: 0, tavern: 0, fletcher: 0, mill: 1 });
      expect(CARDS.fire.when(bare)).toBe(false);
      expect(openCard(bare, 'fire')).toBe(bare);
      expect([...FIREABLE]).toEqual(['house', 'camp', 'tavern', 'fletcher']);
    });

    it('is prepared for with Wells: each takes a building off the toll, and enough stop it', () => {
      const wells = (n: number) => withBuildings(stage(), { well: n });
      expect(fireToll(wells(0))).toBe(3);
      expect(fireToll(wells(1))).toBe(2);
      expect(fireToll(wells(3))).toBe(0);
      const burnedWith = (n: number) => 12 - answered(wells(n), 'fire', 1).buildings.house;
      expect([0, 1, 2].map(burnedWith)).toEqual([3, 2, 1]);
      // Stopped outright: no card opens, one Chronicle line, nothing burns.
      const stopped = openCard(wells(3), 'fire');
      expect(stopped.cards).toEqual([]);
      expect(stopped.buildings.house).toBe(12);
      expect(last(stopped).text).toBe(
        'Fire: a spark flares and the Well puts it out; nothing burns.',
      );
    });

    it('leaves buildings that can be built again', () => {
      let r = answered(stage(), 'fire', 1);
      expect(r.buildings.house).toBe(9);
      r = order(r, 'house', 3);
      for (let i = 0; i < 200 && r.buildings.house < 12; i++) r = tick({ ...r, cards: [] }, 1);
      expect(r.buildings.house).toBeGreaterThanOrEqual(12);
    });
  });

  describe('flood', () => {
    it('ruins half the grain, or a fifth with sandbags for 30 wood', () => {
      const open = openCard(stage(), 'flood');
      expect(answerCard(open, 'flood', 1).stores.grain).toBe(100);
      const bagged = answerCard(open, 'flood', 0);
      expect(bagged.stores.grain).toBe(160);
      expect(bagged.stores.wood).toBe(170);
      expect(last(bagged).text).toBe('Flood: raised sandbags (-30 wood, -40 grain).');
    });

    it('is halved by a Storehouse, and needs grain to ruin', () => {
      const dry = { ...stage(), storehouse: 1 };
      expect(answered(dry, 'flood', 1).stores.grain).toBe(150);
      expect(answered(dry, 'flood', 0).stores.grain).toBe(180);
      const bare = withStores(stage(), { grain: 19 });
      expect(openCard(bare, 'flood')).toBe(bare);
    });
  });

  describe('drought', () => {
    it('cuts farm output for a year: 60% waiting, 25% with channels for 30 wood', () => {
      const open = openCard(stage(), 'drought');
      const waited = answerCard(open, 'drought', 1);
      const dug = answerCard(open, 'drought', 0);
      expect(droughtPercent(waited)).toBe(60);
      expect(droughtPercent(dug)).toBe(25);
      expect(dug.stores.wood).toBe(170);
      expect(waited.timed).toEqual([{ kind: 'drought', left: YEAR_SECONDS, amount: 60 }]);
      expect(farmerOutput(waited)).toBeCloseTo(farmerOutput(open) * 0.4);
      expect(last(waited).text).toBe('Drought: waited for rain (farms -60% for a year).');
    });

    it('measurably lowers the grain grown, and channels lower the loss', () => {
      const open = openCard(stage(), 'drought');
      // Stores sit under their caps all year, so the change in grain is what the farms made less the eating.
      const grown = (r: Realm) => run(r, YEAR_SECONDS).stores.grain - r.stores.grain;
      const dry = grown(answerCard(open, 'drought', 1));
      const channelled = grown(answerCard(open, 'drought', 0));
      const normal = grown({ ...open, cards: [] });
      expect(dry).toBeLessThan(channelled);
      expect(channelled).toBeLessThan(normal);
    });

    it('is halved by a Well, ends after a year with a Chronicle line, and cannot stack', () => {
      const well = withBuildings(stage(), { well: 1 });
      expect(droughtPercent(answered(well, 'drought', 1))).toBe(30);
      expect(droughtPercent(answered(well, 'drought', 0))).toBe(12);
      const r = answered(stage(), 'drought', 1);
      expect(CARDS.drought.when(r)).toBe(false);
      expect(openCard(r, 'drought').cards).toEqual(r.cards);
      const after = run(r, YEAR_SECONDS + 1);
      expect(after.timed).toEqual([]);
      expect(events(after).some((c) => c.text === 'The drought ends: the farms recover.')).toBe(
        true,
      );
    });

    it('needs a Wheat farm', () => {
      const none = withBuildings(base(), { wheatFarm: 0 });
      expect(openCard(none, 'drought')).toBe(none);
    });
  });

  describe('plague', () => {
    it('makes a share of the people sick: in the population but out of work', () => {
      const open = openCard(base(), 'plague');
      const run = answerCard(open, 'plague', 1);
      // 30% of 10 civilians is 3 sick; one of them dies.
      expect(sickCount(run)).toBe(2);
      expect(population(run)).toBe(9);
      expect(run.timed).toEqual([{ kind: 'plague', left: 6 * YEAR_SECONDS, amount: 2 }]);
      expect(last(run).text).toBe('Plague: let the plague run (3 fall sick for 6 years, 1 dies).');
      const tended = answerCard(open, 'plague', 0);
      expect(sickCount(tended)).toBe(2);
      expect(population(tended)).toBe(10);
      expect(tended.stores.grain).toBe(60);
      expect(tended.timed[0]!.left).toBe(3 * YEAR_SECONDS);
      expect(last(tended).text).toBe(
        'Plague: tended the sick (-40 grain, 2 fall sick for 3 years).',
      );
    });

    it('takes the sick off the jobs, so less work gets done, and puts them back when it ends', () => {
      // 8 people, no one idle: the sick come off the jobs, and with no site to work the food needs fewer farmers (§4).
      const busy = { ...base(), idle: 0 };
      const healthy = tick(busy, 1);
      const sick = tick(answerCard(openCard(busy, 'plague'), 'plague', 0), 1);
      const workers = (r: Realm) => Object.values(r.jobs).reduce((a, b) => a + b, 0);
      expect(workers(sick) + sick.idle + sickCount(sick)).toBe(population(sick));
      expect(workers(sick)).toBeLessThan(workers(healthy));
      expect(rates(sick).grain).toBeLessThan(rates(healthy).grain);
      // The sick still eat: everyone is still in the population.
      expect(population(sick)).toBe(population(healthy));
      const well = run(sick, 3 * YEAR_SECONDS + 1);
      expect(well.timed).toEqual([]);
      expect(events(well).some((c) => c.text === 'The plague ends: 2 recover.')).toBe(true);
      expect(workers(well) + well.idle).toBe(population(well));
    });

    it('is tended for fewer sick and a shorter plague, and halved by a Well', () => {
      const sickOf = (r: Realm, i: 0 | 1) => sickCount(answered(r, 'plague', i));
      const big = { ...base(), idle: 42 };
      expect(sickOf(big, 0)).toBe(8);
      // 15 fall sick, and one of them dies.
      expect(sickOf(big, 1)).toBe(14);
      const wells = withBuildings(big, { well: 1 });
      expect(sickOf(wells, 0)).toBe(4);
      expect(sickOf(wells, 1)).toBe(7);
    });

    it('is halved by a Chapel like a Well, and the two do not stack; a Chapel does not touch fire or drought', () => {
      const sickOf = (r: Realm, i: 0 | 1) => sickCount(answered(r, 'plague', i));
      const big = { ...base(), idle: 42 };
      const chapel = withBuildings(big, { chapel: 1 });
      expect(sickOf(chapel, 0)).toBe(4);
      expect(sickOf(chapel, 1)).toBe(7);
      expect(sickOf(withBuildings(big, { chapel: 1, well: 1 }), 0)).toBe(4);
      expect(sickOf(withBuildings(big, { chapel: 3 }), 0)).toBe(4);
      expect(fireToll(chapel)).toBe(fireToll(big));
      expect(droughtPercent(answered(chapel, 'drought', 1))).toBe(60);
      expect(droughtPercent(answered(chapel, 'drought', 0))).toBe(25);
    });

    it('cannot run twice at once, and needs 7 people', () => {
      const r = answered(base(), 'plague', 0);
      expect(CARDS.plague.when(r)).toBe(false);
      const small = { ...base(), idle: 0, jobs: { ...base().jobs, farmer: 4, woodcutter: 2 } };
      expect(openCard(small, 'plague')).toBe(small);
    });

    it('lets the sick go first when someone leaves', () => {
      const r = answered(base(), 'plague', 0);
      const after = loseOne(r);
      expect(sickCount(after)).toBe(1);
      expect(after.idle).toBe(r.idle);
      expect(loseOne(after).timed).toEqual([]);
    });
  });

  describe('mine collapse', () => {
    it('destroys the Mine and a miner if left, or is shored up for 40 wood and 15 ore', () => {
      const r = withStores(withBuildings({ ...base(), idle: 12 }, { mine: 1 }), {
        ore: 50,
        stone: 0,
        hops: 0,
        ale: 0,
        apples: 0,
        horses: 0,
        wood: 100,
      });
      const left = answered(r, 'collapse', 1);
      expect(left.buildings.mine).toBe(0);
      expect(population(left)).toBe(population(r) - 1);
      expect(last(left).text).toBe('Mine collapse: abandoned the shaft (-1 person, -1 Mine).');
      const shored = answered(r, 'collapse', 0);
      expect(shored.buildings.mine).toBe(1);
      expect(shored.stores).toMatchObject({ wood: 60, ore: 35 });
      expect(population(shored)).toBe(population(r));
    });

    it('is stopped by a Blacksmith: the props hold, no card opens', () => {
      const smith = withBuildings(base(), { mine: 1, blacksmith: 1 });
      const after = openCard(smith, 'collapse');
      expect(after.cards).toEqual([]);
      expect(after.buildings.mine).toBe(1);
      expect(last(after).text).toBe(
        "Mine collapse: the Blacksmith's iron props hold the roof; no one is hurt.",
      );
    });

    it('needs a Mine, and the Mine can be built again', () => {
      expect(CARDS.collapse.when(base())).toBe(false);
      const r = answered(
        withStores(withBuildings(base(), { mine: 1 }), { wood: 300 }),
        'collapse',
        1,
      );
      expect(r.buildings.mine).toBe(0);
      let built = order(r, 'mine', 1);
      for (let i = 0; i < 200 && built.buildings.mine === 0; i++)
        built = tick({ ...built, cards: [] }, 1);
      expect(built.buildings.mine).toBe(1);
    });
  });

  describe('the fallen-realm floor', () => {
    it('never takes the last person, whatever the card', () => {
      for (const id of ['plague', 'collapse'] as const) {
        const lone: Realm = {
          ...withBuildings(base(), { mine: 1 }),
          idle: 1,
          jobs: noJobs(),
          cards: [{ id, left: 100 }],
        };
        expect(population(lone)).toBe(1);
        const after = answerByDefault(lone, id);
        expect(population(after)).toBe(1);
        expect(isFallen(after)).toBe(false);
        expect(isFallen(tick(after, 1))).toBe(false);
      }
    });
  });

  describe('away (§11)', () => {
    it('answers a disaster with its default at once, in one Chronicle line, opening no card', () => {
      const r = stage();
      const after = awayDisaster(r, 'fire');
      expect(after.cards).toEqual([]);
      expect(after.buildings.house).toBe(9);
      expect(events(after)).toHaveLength(1);
      expect(last(after).text).toBe(
        'Fire: Fire breaks out in the village. Away, so the default stands: let it burn (-3 Houses).',
      );
      // The same result as the card left to its default.
      expect(after.buildings).toEqual(answerByDefault(openCard(r, 'fire'), 'fire').buildings);
      expect(disasterPossible(r, 'travellers')).toBe(false);
      expect(awayDisaster(r, 'travellers')).toBe(r);
    });

    it('answerByDefault takes the default at no cost, and says why', () => {
      const open = openCard(stage(), 'flood');
      const by = answerByDefault(open, 'flood');
      expect(by.stores.wood).toBe(200);
      expect(by.stores.grain).toBe(100);
      expect(last(by).text).toBe(
        'Flood: no answer in 15 years, so the default stands: let the water rise (-100 grain).',
      );
      expect(answerByDefault(stage(), 'flood')).toEqual(stage());
      expect(last(answerByDefault(open, 'flood', true)).text).toContain('away, so the default');
    });

    it('lets a disaster happen with two cards already open', () => {
      const full = openCard(openCard(stage(), 'festival'), 'merchant');
      expect(possibleEvents(full)).not.toContain('fire');
      expect(possibleEvents(full, true)).toEqual([
        'harvest',
        'vein',
        'fire',
        'flood',
        'drought',
        'plague',
        'collapse',
      ]);
      const after = applyEvent(full, 'fire', true);
      expect(after.buildings.house).toBe(9);
      expect(after.cards).toEqual(full.cards);
    });

    it('keeps every line short plain ASCII, and the realm savable', () => {
      const away = catchUp(stage(), MAX_CATCHUP);
      expect(
        events(away).filter((c) => /so the default stands/.test(c.text)).length,
      ).toBeGreaterThan(0);
      for (const c of events(away)) {
        expect(c.text.length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
        expect(c.text).toMatch(/^[\x20-\x7e]+$/);
      }
      expect(parse(serialize(away))).toEqual(away);
    });

    // One test per seed: five 8-hour replays in one test ran near CI's 20 s limit (#149).
    it.each([1, 2, 3, 4, 5])(
      'never ends fallen on seed %i over 8 hours, even from a single person',
      (seed) => {
        const lone: Realm = { ...stage(), seed, idle: 1, jobs: noJobs() };
        expect(isFallen(catchUp(lone, MAX_CATCHUP))).toBe(false);
      },
    );
  });

  describe('the card as the player sees it', () => {
    it('shows what each option would do now, and updates as the realm changes', () => {
      const open = openCard(stage(), 'fire');
      const [view] = cardViews(open);
      expect(view!.options[0].effect).toBe('-30 wood, -1 House');
      expect(view!.options[1].effect).toBe('-3 Houses');
      expect(view!.options[1].isDefault).toBe(true);
      const grown = withBuildings(open, { house: 40 });
      expect(cardViews(grown)[0]!.options[1].effect).toBe('-4 Houses');
      expect(optionText(CARDS.fire.options[1])).toBe('no effect');
    });
  });

  describe('the save (§12)', () => {
    const plagued = () => answered(base(), 'plague', 0);
    const saved = (r: Realm) => JSON.parse(serialize(r)) as { realm: Record<string, unknown> };
    const withTimed = (timed: unknown) => {
      const s = saved(plagued());
      s.realm.timed = timed;
      return JSON.stringify(s);
    };

    it('comes back as it went, with a plague and a drought running', () => {
      const r = answered(plagued(), 'drought', 1);
      expect(r.timed).toHaveLength(2);
      expect(parse(serialize(r))).toEqual(r);
      expect(parse(serialize(base()))).toEqual(base());
    });

    it('rejects a save with no timed list', () => {
      const s = saved(plagued());
      delete s.realm.timed;
      expect(parse(JSON.stringify(s))).toBeNull();
    });

    const ok = { kind: 'plague', left: 10, amount: 2 };
    it.each([
      ['an unknown kind', [{ ...ok, kind: 'flood' }]],
      ['a prototype key as the kind', [{ ...ok, kind: '__proto__' }]],
      ['an inherited name as the kind', [{ ...ok, kind: 'toString' }]],
      ['a kind twice', [ok, ok]],
      ['three effects', [ok, { ...ok, kind: 'drought', amount: 10 }, ok]],
      ['an oversized list', Array.from({ length: 100_000 }, () => ok)],
      ['no time left', [{ ...ok, left: 0 }]],
      ['negative time', [{ ...ok, left: -1 }]],
      ['NaN time (saved as null)', [{ ...ok, left: null }]],
      ['a string time', [{ ...ok, left: '10' }]],
      ['a plague longer than its longest', [{ ...ok, left: 6 * YEAR_SECONDS + 1 }]],
      ['a drought longer than a year', [{ kind: 'drought', left: YEAR_SECONDS + 1, amount: 30 }]],
      ['zero sick', [{ ...ok, amount: 0 }]],
      ['a fractional amount', [{ ...ok, amount: 1.5 }]],
      ['a negative amount', [{ ...ok, amount: -3 }]],
      ['NaN sick (saved as null)', [{ ...ok, amount: null }]],
      ['a string amount', [{ ...ok, amount: '2' }]],
      ['more sick than the limit', [{ ...ok, amount: 1e301 }]],
      ['a drought over its worst', [{ kind: 'drought', left: 4, amount: 61 }]],
      ['a drought of nothing', [{ kind: 'drought', left: 4, amount: 0 }]],
      ['a list that is an object', { 0: ok, length: 1 }],
      ['null', null],
      ['a string', 'plague'],
      ['an entry that is a string', ['plague']],
      ['an entry that is null', [null]],
    ])('rejects %s', (_, timed) => {
      expect(parse(withTimed(timed))).toBeNull();
    });

    it('never copies a polluting key from a timed entry', () => {
      const text = serialize(plagued()).replace(
        '"kind":"plague"',
        '"__proto__":{"polluted":true},"constructor":{"x":1},"kind":"plague"',
      );
      const loaded = parse(text);
      expect(loaded).not.toBeNull();
      expect(Object.keys(loaded!.timed[0]!).sort()).toEqual(['amount', 'kind', 'left']);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(Object.getPrototypeOf(loaded!.timed[0]!)).toBe(Object.prototype);
    });

    it('rejects a Chronicle line with hidden characters, as one from a disaster would carry', () => {
      for (const bad of ['\u{202e}', '\u{200b}', '\u{430}']) {
        const s = saved(answered(stage(), 'fire', 1));
        const chronicle = s.realm.chronicle as { text: string }[];
        chronicle[chronicle.length - 1]!.text = `Fire: let it burn (-3 Houses).${bad}`;
        expect(parse(JSON.stringify(s))).toBeNull();
      }
    });

    it('rejects a card id that is not in the list, and a card twice', () => {
      const s = saved(openCard(stage(), 'fire'));
      s.realm.cards = [{ id: 'earthquake', left: 10 }];
      expect(parse(JSON.stringify(s))).toBeNull();
      s.realm.cards = [
        { id: 'fire', left: 10 },
        { id: 'fire', left: 10 },
      ];
      expect(parse(JSON.stringify(s))).toBeNull();
      s.realm.cards = [{ id: 'fire', left: 10 }];
      expect(parse(JSON.stringify(s))).not.toBeNull();
    });
  });

  describe('balance (§12, §16)', () => {
    it('a realm that builds what is suggested when it can never stalls over 100 years on seeds 1 to 5, disasters included', () => {
      for (const seed of [1, 2, 3, 4, 5]) {
        expect(stallYear(simulate(100, seed, 'build-suggested'))).toBeNull();
      }
    });
  });
});
