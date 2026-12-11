import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  createRealm,
  housingCap,
  PEOPLE,
  population,
  rates,
  STOREHOUSE,
  type Realm,
} from './realm.ts';
import { SIM_LIMITS, STRATEGY, decide, formatTable, parseArgs, simulate } from './sim.ts';

describe('simulate', () => {
  it('plays 100 years in well under 5 s, one row per year', () => {
    const started = performance.now();
    const rows = simulate(100, 1);
    expect(performance.now() - started).toBeLessThan(5000);
    expect(rows.map((r) => r.year)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  });

  it('is reproducible from the seed, and seeds differ', () => {
    expect(simulate(30, 7)).toEqual(simulate(30, 7));
    expect(simulate(30, 7)).not.toEqual(simulate(30, 8));
  });

  it('keeps every number finite and non-negative over a long run', () => {
    for (const r of simulate(300, 3)) {
      for (const n of [...RESOURCES.map((k) => r.stores[k]), r.population])
        expect(n >= 0 && Number.isFinite(n)).toBe(true);
    }
  });

  it('grows the realm', () => {
    const last = simulate(100, 1).at(-1)!;
    expect(last.population).toBeGreaterThan(population(createRealm(1)));
  });

  it('returns no rows for zero years', () => {
    expect(simulate(0, 1)).toEqual([]);
  });
});

describe('decide', () => {
  it('puts every idle peasant to work, farms first while food is short', () => {
    const realm: Realm = {
      ...createRealm(1),
      idle: 6,
      jobs: { farmer: 0, woodcutter: 0, miner: 0, builder: 0 },
    };
    const next = decide(realm);
    expect(next.idle).toBe(0);
    expect(rates(next).grain).toBeGreaterThanOrEqual(STRATEGY.foodMargin);
  });

  it('orders a Hut when housing is one Hut from full and wood allows', () => {
    const base = createRealm(1);
    const realm: Realm = {
      ...base,
      idle: housingCap(base) - PEOPLE.hutHousing - population(base) + base.idle,
      stores: { ...base.stores, wood: 100 },
    };
    expect(decide(realm).queue.map((o) => o.building)).toEqual(['hut']);
    const roomy = { ...realm, idle: realm.idle - 1 };
    expect(decide(roomy).queue).toEqual([]);
  });

  it('orders the next Storehouse level when a store is nearly full', () => {
    const base = createRealm(1);
    const realm: Realm = {
      ...base,
      stores: { ...STOREHOUSE[0]!.caps }, // every store at its level-0 cap
    };
    expect(decide(realm).queue.map((o) => o.building)).toContain('storehouse');
  });

  it('never queues two orders of the same kind', () => {
    let realm: Realm = {
      ...createRealm(1),
      idle: 30,
      storehouse: 3,
      buildings: { ...createRealm(1).buildings, hut: STRATEGY.upgradeAfter },
    };
    realm = { ...realm, stores: { grain: 5000, flour: 0, wood: 6000, ore: 1200, tools: 0 } };
    realm = decide(decide(realm));
    const kinds = realm.queue.map((o) => o.building);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toEqual(expect.arrayContaining(['hutLevel', 'storehouse']));
  });

  it(`keeps one builder per ${STRATEGY.peoplePerBuilder} people while orders wait, one otherwise`, () => {
    const busy = { ...createRealm(1), idle: 30 };
    const want = Math.floor(population(busy) / STRATEGY.peoplePerBuilder);
    expect(decide(busy).queue.length).toBeGreaterThan(0);
    expect(decide(busy).jobs.builder).toBe(want);
    const quiet: Realm = {
      ...createRealm(1),
      stores: { grain: 80, flour: 0, wood: 0, ore: 0, tools: 0 },
      jobs: { farmer: 4, woodcutter: 2, miner: 0, builder: 5 },
    };
    const next = decide(quiet);
    expect(next.queue).toEqual([]);
    expect(next.jobs.builder).toBe(1);
  });

  describe('Huts level', () => {
    /** A rich realm with nobody idle, so decide() has no people to place. */
    const rich = (buildings: Partial<Realm['buildings']>): Realm => {
      const realm = createRealm(1);
      return {
        ...realm,
        idle: 0,
        storehouse: 3,
        buildings: { ...realm.buildings, ...buildings },
        stores: { grain: 5000, flour: 0, wood: 6000, ore: 1200, tools: 0 },
      };
    };
    const queued = (realm: Realm) => decide(realm).queue.map((o) => o.building);

    it(`orders the next Huts level once ${STRATEGY.upgradeAfter} stand`, () => {
      expect(queued(rich({ hut: STRATEGY.upgradeAfter - 1 }))).not.toContain('hutLevel');
      expect(queued(rich({ hut: STRATEGY.upgradeAfter }))).toContain('hutLevel');
    });

    it('never queues two orders of one level kind', () => {
      const realm = rich({ hut: STRATEGY.upgradeAfter });
      const kinds = decide(decide(realm)).queue.map((o) => o.building);
      expect(kinds.filter((k) => k === 'hutLevel')).toHaveLength(1);
    });
  });
});

describe('formatTable', () => {
  it('prints a header and one aligned line per row', () => {
    const lines = formatTable(simulate(12, 1)).split('\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]!.trim().split(/\s+/)).toEqual([
      'Year',
      'Grain',
      'Flour',
      'Wood',
      'Ore',
      'Tools',
      'Pop',
    ]);
    expect(new Set(lines.map((l) => l.length)).size).toBe(1);
    expect(lines[12]!.trim().startsWith('12 ')).toBe(true);
  });

  it('prints only the header for no rows', () => {
    expect(formatTable([]).split('\n')).toHaveLength(1);
  });
});

describe('parseArgs', () => {
  it('defaults to 100 years on seed 1', () => {
    expect(parseArgs([])).toEqual({ years: 100, seed: 1 });
  });

  it('reads --years and --seed in any order', () => {
    expect(parseArgs(['--seed', '42', '--years', '250'])).toEqual({ years: 250, seed: 42 });
    expect(parseArgs(['--years', String(SIM_LIMITS.maxYears)])).toEqual({
      years: SIM_LIMITS.maxYears,
      seed: 1,
    });
    expect(parseArgs(['--seed', '0', '--years', '1'])).toEqual({ years: 1, seed: 0 });
    expect(parseArgs(['--seed', '4294967295'])).toEqual({ years: 100, seed: 4294967295 });
  });

  it.each([
    [['--years']],
    [['--years', '']],
    [['--years', '0']],
    [['--years', '10001']],
    [['--years', '-5']],
    [['--years', '1.5']],
    [['--years', '1e3']],
    [['--years', '0x10']],
    [['--years', ' 10']],
    [['--years', '10\n']],
    [['--years', 'Infinity']],
    [['--years', 'NaN']],
    [['--years', '10\u200b']], // zero-width space
    [['--years', '\u202e01']], // bidi override
    [['--years', '１０']], // fullwidth digits
    [['--years', '٣']], // Arabic-Indic digit
    [['--years', '9'.repeat(100_000)]], // oversized
    [['--seed', '4294967296']],
    [['--seed', '-1']],
    [['--years=10']],
    [['--years', '3', '--years', '4']], // repeated flag
    [['--seed', '1', '--years', '3', '--seed', '2']],
    [['10']],
    [['--__proto__', '1']],
    [['--constructor', '1']],
  ])('rejects %j', (args) => {
    expect(parseArgs(args)).toHaveProperty('error');
  });
});
