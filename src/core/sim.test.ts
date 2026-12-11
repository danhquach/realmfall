import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  createRealm,
  housingCap,
  PEOPLE,
  population,
  sortJobs,
  STOREHOUSE,
  type Realm,
} from './realm.ts';
import { SIM_LIMITS, decide, formatTable, parseArgs, simulate } from './sim.ts';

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
  /** `people` sorted into 4 Farms and 4 camps (room to spare), with wood for anything. */
  const roomy = (people: number): Realm =>
    sortJobs(
      {
        ...createRealm(1),
        idle: people,
        jobs: { farmer: 0, woodcutter: 0, miner: 0, builder: 0 },
        buildings: { house: 3, farm: 4, camp: 4 },
        stores: { ...createRealm(1).stores, wood: 100 },
      },
      false,
    );

  it('orders a House when housing is one House from full and wood allows', () => {
    expect(population(roomy(10)) + PEOPLE.houseHousing).toBe(housingCap(roomy(10)));
    expect(decide(roomy(10)).queue.map((o) => o.building)).toEqual(['house']);
    expect(decide(roomy(9)).queue).toEqual([]);
  });

  it('orders a Farm when every farm place is filled, and a camp when every camp place is', () => {
    const start = { ...createRealm(1), stores: { ...createRealm(1).stores, wood: 100 } };
    expect(decide(start).queue.map((o) => o.building)).toEqual(['farm', 'house', 'camp']);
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
    let realm: Realm = { ...createRealm(1), idle: 30, storehouse: 3 };
    realm = { ...realm, stores: { grain: 5000, flour: 0, wood: 4000, ore: 1500, tools: 0 } };
    realm = decide(decide(realm));
    const kinds = realm.queue.map((o) => o.building);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toEqual(expect.arrayContaining(['farm', 'camp', 'house', 'storehouse']));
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
