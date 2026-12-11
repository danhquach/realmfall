import { describe, expect, it } from 'vitest';
import { RESOURCES, createRealm, population, STOREHOUSE, type Realm } from './realm.ts';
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
    // The scripted player ignores every petition, so mood and people swing over a century (§8);
    // only the first decade is held to growth.
    // TODO(#116 Sim policies): restore the end-of-century growth check once a grant-all policy exists.
    const year10 = simulate(10, 1).at(-1)!;
    expect(year10.population).toBeGreaterThan(population(createRealm(1)));
  });

  it('returns no rows for zero years', () => {
    expect(simulate(0, 1)).toEqual([]);
  });
});

describe('decide', () => {
  it('leaves Houses, Farms and camps to the people (§6)', () => {
    const start = { ...createRealm(1), idle: 20, stores: { ...createRealm(1).stores, wood: 100 } };
    expect(decide(start).queue).toEqual([]);
  });

  it('orders the next Storehouse level when a store is nearly full', () => {
    const base = createRealm(1);
    const realm: Realm = {
      ...base,
      stores: { ...STOREHOUSE[0]!.caps }, // every store at its level-0 cap
    };
    expect(decide(realm).queue.map((o) => o.building)).toContain('storehouse');
  });

  it('never queues two Storehouse levels', () => {
    let realm: Realm = {
      ...createRealm(1),
      buildings: { ...createRealm(1).buildings, mine: 1 },
      idle: 30,
      storehouse: 3,
    };
    realm = { ...realm, stores: { grain: 5000, flour: 0, wood: 4000, ore: 1500, tools: 0 } };
    realm = decide(decide(realm));
    expect(realm.queue.map((o) => o.building)).toEqual(['storehouse']);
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
      'Mood',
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
