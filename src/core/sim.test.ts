import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  RIVAL_INFO,
  RESOURCES,
  STYLE_MIX,
  YEAR_SECONDS,
  apportion,
  battleChance,
  createRealm,
  openCard,
  population,
  type Realm,
} from './realm.ts';
import {
  POLICIES,
  SIM_LIMITS,
  conquestLine,
  decide,
  formatTable,
  invasionLine,
  parseArgs,
  simulate,
  stallYear,
  verdict,
  type YearRow,
} from './sim.ts';

describe('simulate', () => {
  it('plays 100 years in well under 5 s, one row per year', () => {
    const started = performance.now();
    const rows = simulate(100, 1, 'grant-affordable');
    expect(performance.now() - started).toBeLessThan(5000);
    expect(rows.map((r) => r.year)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  });

  it('is reproducible from the seed, and seeds differ', () => {
    expect(simulate(30, 7, 'grant-affordable')).toEqual(simulate(30, 7, 'grant-affordable'));
    expect(simulate(30, 7, 'grant-affordable')).not.toEqual(simulate(30, 8, 'grant-affordable'));
  });

  it('keeps every number finite and non-negative over a long run', () => {
    for (const r of simulate(300, 3, 'grant-affordable')) {
      for (const n of [...RESOURCES.map((k) => r.stores[k]), r.population])
        expect(n >= 0 && Number.isFinite(n)).toBe(true);
    }
  });

  it('grant when affordable never stalls over 100 years on the default seed (§16)', () => {
    const rows = simulate(100, SIM_LIMITS.defaultSeed, 'grant-affordable');
    expect(stallYear(rows)).toBeNull();
    expect(rows.at(-1)!.population).toBeGreaterThan(population(createRealm(1)) * 10);
    expect(verdict(rows)).toMatch(/^Never stalled: /);
  });

  it('never echoes a rejected --policy value', () => {
    for (const value of ['grunt', 'GRANT-ALL', '__proto__', 'x'.repeat(5000)])
      expect(JSON.stringify(parseArgs(['--policy', value]))).not.toContain(value);
  });

  it('refuse all ends with the realm fallen or stagnant (§7, §16)', () => {
    // A refusing realm sinks to Angry near 290 people (§7), about 280 years in; disasters (§12) end its growth sooner.
    const rows = simulate(400, SIM_LIMITS.defaultSeed, 'refuse-all');
    expect(stallYear(rows)).not.toBeNull();
    expect(verdict(rows)).toMatch(/^(Fallen|Stalled) /);
    // §7: it stops growing before it reaches 320 people, not early on.
    expect(stallYear(rows)!).toBeGreaterThan(80);
    expect(Math.max(...rows.map((r) => r.population))).toBeLessThan(320);
  });

  it('granting builds a bigger realm than refusing over the same century', () => {
    const at100 = (p: (typeof POLICIES)[number]) => simulate(100, 1, p).at(-1)!;
    expect(at100('grant-all').built).toBeGreaterThan(at100('refuse-all').built);
    expect(at100('grant-affordable').population).toBeGreaterThan(at100('refuse-all').population);
  });

  it('defend repels more invasions than it loses over 60 years on the default seed (§18, §22)', () => {
    const rows = simulate(60, SIM_LIMITS.defaultSeed, 'defend');
    const last = rows.at(-1)!;
    expect(last.repelled).toBeGreaterThan(last.lost);
    expect(stallYear(rows)).toBeNull();
    expect(invasionLine(rows)).toBe(`Invasions: ${last.repelled} repelled, ${last.lost} lost.`);
  });

  it('defend repels more than it loses over 100 years on seeds 1 to 5, and never stalls', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rows = simulate(100, seed, 'defend');
      const last = rows.at(-1)!;
      expect(last.repelled).toBeGreaterThan(last.lost);
      expect(stallYear(rows)).toBeNull();
    }
  });

  it('the policies that give no commands meet every invasion with no defence', () => {
    const last = simulate(100, 1, 'grant-affordable').at(-1)!;
    expect(last.repelled).toBe(0);
    expect(last.lost).toBeGreaterThan(0);
  });

  it('counts invasions per year, never going down', () => {
    const rows = simulate(100, 1, 'defend');
    rows.forEach((r, i) => {
      if (i === 0) return;
      expect(r.repelled).toBeGreaterThanOrEqual(rows[i - 1]!.repelled);
      expect(r.lost).toBeGreaterThanOrEqual(rows[i - 1]!.lost);
    });
  });

  it('accepts the defend and conquer policies on the command line', () => {
    expect(parseArgs(['--policy', 'defend'])).toMatchObject({ policy: 'defend' });
    expect(parseArgs(['--policy', 'conquer'])).toMatchObject({ policy: 'conquer' });
    expect(conquestLine([])).toBe('Conquests: none.');
    expect(invasionLine([])).toBe('Invasions: 0 repelled, 0 lost.');
  });

  it('returns no rows for zero years', () => {
    expect(simulate(0, 1, 'grant-affordable')).toEqual([]);
  });
});

describe('the conquer policy (design §18, §23)', () => {
  it('makes its first conquest on every seed 1 to 5 within 150 years, and the run stops that year', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rows = simulate(150, seed, 'conquer', true);
      const last = rows.at(-1)!;
      // The year of the first conquest can hold a second one: the run ends at the year's end.
      expect(last.conquests).toBeGreaterThanOrEqual(1);
      expect(last.conquests).toBeLessThanOrEqual(2);
      // Design §18 documents the first conquest in years 38 to 78.
      expect(last.year).toBeGreaterThanOrEqual(38);
      expect(last.year).toBeLessThanOrEqual(78);
      expect(last.year).toBeLessThan(150);
      expect(rows.slice(0, -1).every((r) => r.conquests === 0)).toBe(true);
      expect(conquestLine(rows)).toBe(
        `Conquests: ${last.conquests}, the first in year ${last.year}.`,
      );
    }
  });

  it('keeps a Land or Country out of reach until the first conquest, whatever its style', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let r = createRealm(seed);
      for (let s = 0; s < 150 * YEAR_SECONDS && r.conquests === 0; s++)
        r = advance(decide(r, 'conquer'), 1).realm;
      expect(r.conquests).toBe(1);
      for (const style of ['foot', 'archers', 'mixed', 'horse'] as const) {
        const land = apportion(RIVAL_INFO.land.start, STYLE_MIX[style]);
        const country = apportion(RIVAL_INFO.country.start, STYLE_MIX[style]);
        expect(battleChance(r, land, 1)).toBeLessThan(0.25);
        expect(battleChance(r, country, 2)).toBeLessThan(0.1);
      }
    }
  });

  it('conquers more rivals as the years go, and never stalls over 200 years on seed 1', () => {
    const rows = simulate(200, 1, 'conquer');
    expect(rows.at(-1)!.conquests).toBeGreaterThan(1);
    expect(stallYear(rows)).toBeNull();
    rows.forEach((r, i) => {
      if (i > 0) expect(r.conquests).toBeGreaterThanOrEqual(rows[i - 1]!.conquests);
    });
  });

  it('keeps defend repelling more than it loses while it also fights rivals', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const last = simulate(100, seed, 'conquer').at(-1)!;
      expect(last.repelled).toBeGreaterThan(last.lost);
    }
  });

  it('scouts a rival with no facts once the grain is there, and not twice in a row', () => {
    const rich = (r: Realm): Realm => ({ ...r, stores: { ...r.stores, grain: 300 } });
    const once = decide(rich(createRealm(1)), 'conquer');
    expect(once.rivals.filter((x) => x.facts !== null)).toHaveLength(1);
    expect(once.stores.grain).toBe(260);
    const poor = decide(createRealm(1), 'conquer');
    expect(poor.rivals.every((x) => x.facts === null)).toBe(true);
  });

  it('pays tribute to a hostile rival that is too strong when it has the gold', () => {
    const r = createRealm(1);
    const hostile = {
      ...r,
      stores: { ...r.stores, gold: 60, grain: 10 },
      rivals: r.rivals.map((x, i) => ({
        ...x,
        stance: 'hostile' as const,
        facts:
          i === 2 ? { year: 1, army: x.army, wall: x.wall, people: 30, stores: x.stores } : null,
      })),
    };
    const paid = decide(hostile, 'conquer');
    expect(paid.stores.gold).toBe(30);
    expect(paid.rivals[2]!.stance).toBe('peace');
  });

  it('attacks only what the scouted chance says is beatable (70%)', () => {
    const r = createRealm(1);
    const army = {
      spearman: 0,
      archer: 0,
      crossbowman: 0,
      halberdier: 0,
      swordsman: 300,
      cavalry: 0,
    };
    const seen = (x: (typeof r.rivals)[number]) => ({
      year: 1,
      army: x.army,
      wall: x.wall,
      people: 30,
      stores: x.stores,
    });
    const strong = {
      ...r,
      army,
      idle: 50,
      stores: { ...r.stores, grain: 10 },
      rivals: r.rivals.map((x) => ({ ...x, stance: 'peace' as const, facts: seen(x) })),
    };
    const done = decide(strong, 'conquer');
    // No gold, none plundered yet: the first attack is a plunder.
    expect(done.rivalBattles).toBe(1);
    expect(done.rivals[0]!.plundered).not.toBeNull();
    const none = decide({ ...strong, army: { ...army, swordsman: 0 } }, 'conquer');
    expect(none.rivalBattles).toBe(0);
  });
});

describe('decide', () => {
  /** A realm with an open Mill petition, 20 people and enough wood to pay for it. */
  const asking = (wood: number): Realm => {
    const r = createRealm(1);
    return {
      ...r,
      idle: r.idle + 10,
      stores: { ...r.stores, wood },
      petitions: [{ building: 'mill', backers: 3, timer: 0 }],
    };
  };
  const queuedMill = (r: Realm) =>
    r.queue.some((o) => o.building === 'mill' && o.by === 'petition');

  it('grant-all grants an open petition, paid or not', () => {
    const r = decide(asking(0), 'grant-all');
    expect(r.petitions).toEqual([]);
    expect(queuedMill(r)).toBe(true);
  });

  it('grant-affordable grants only once the stores hold the cost', () => {
    const broke = decide(asking(0), 'grant-affordable');
    expect(broke.petitions).toHaveLength(1);
    expect(queuedMill(broke)).toBe(false);
    const rich = decide(asking(500), 'grant-affordable');
    expect(rich.petitions).toEqual([]);
    expect(queuedMill(rich)).toBe(true);
  });

  it('refuse-all refuses every open petition', () => {
    const r = decide(asking(500), 'refuse-all');
    expect(r.petitions).toEqual([]);
    expect(queuedMill(r)).toBe(false);
    expect(r.chronicle.at(-1)).toMatchObject({
      kind: 'petitions',
      text: 'Refused the Mill petition.',
    });
  });

  it('gives no commands, and does nothing with no petition open', () => {
    for (const p of POLICIES) expect(decide(createRealm(1), p)).toEqual(createRealm(1));
  });
});

describe('event cards in the sim (design §12, §18)', () => {
  const festival = () => openCard(createRealm(1), 'festival');

  it('pays for the first option when the stores hold its cost, under every policy', () => {
    for (const policy of POLICIES) {
      const after = decide(festival(), policy);
      expect(after.cards).toEqual([]);
      expect(after.stores.grain).toBe(60);
    }
  });

  it('leaves a card it cannot pay for to its default', () => {
    const poor = { ...festival(), stores: { ...createRealm(1).stores, grain: 39 } };
    for (const policy of POLICIES) expect(decide(poor, policy).cards).toHaveLength(1);
  });

  it('never stalls over 100 years with cards, on seeds 1 to 5, under every policy but refuse-all', () => {
    for (const policy of ['grant-affordable', 'grant-all', 'defend', 'conquer'] as const)
      for (const seed of [1, 2, 3, 4, 5]) {
        const rows = simulate(100, seed, policy);
        expect(stallYear(rows), `${policy} seed ${seed}`).toBeNull();
        expect(rows.at(-1)!.population).toBeGreaterThan(0);
      }
  });
});

describe('stallYear', () => {
  const r = (year: number, population: number, built: number): YearRow => ({
    year,
    population,
    built,
    repelled: 0,
    lost: 0,
    conquests: 0,
    mood: 50,
    stores: {
      grain: 0,
      flour: 0,
      bread: 0,
      wood: 0,
      ore: 0,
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
  });

  it('is null while something keeps growing', () => {
    const rows = Array.from({ length: 50 }, (_, i) => r(i + 1, 10 + (i % 2 ? i : 0), 5));
    expect(stallYear(rows)).toBeNull();
  });

  it('is the year that ends 20 years with no new peak', () => {
    const rows = Array.from({ length: 30 }, (_, i) => r(i + 1, 10, 5));
    expect(stallYear(rows)).toBe(SIM_LIMITS.stallYears + 1);
  });

  it('is the year the realm falls', () => {
    expect(stallYear([r(1, 10, 5), r(2, 0, 5)])).toBe(2);
    expect(verdict([r(1, 10, 5), r(2, 0, 5)])).toBe('Fallen in year 2.');
  });

  it('has a verdict for no rows', () => {
    expect(verdict([])).toBe('No years played.');
  });
});

describe('formatTable', () => {
  it('prints a header and one aligned line per row', () => {
    const lines = formatTable(simulate(12, 1, 'grant-affordable')).split('\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]!.trim().split(/\s+/)).toEqual([
      'Year',
      'Grain',
      'Flour',
      'Bread',
      'Wood',
      'Ore',
      'Tools',
      'Pop',
      'Mood',
      'Built',
    ]);
    expect(new Set(lines.map((l) => l.length)).size).toBe(1);
    expect(lines[12]!.trim().startsWith('12 ')).toBe(true);
  });

  it('prints only the header for no rows', () => {
    expect(formatTable([]).split('\n')).toHaveLength(1);
  });
});

describe('parseArgs', () => {
  it('defaults to 100 years on seed 1, granting when affordable', () => {
    expect(parseArgs([])).toEqual({ years: 100, seed: 1, policy: 'grant-affordable' });
  });

  it.each(POLICIES)('reads --policy %s', (policy) => {
    expect(parseArgs(['--policy', policy])).toEqual({ years: 100, seed: 1, policy });
  });

  it('reads --years, --seed and --policy in any order', () => {
    const policy = 'grant-affordable';
    expect(parseArgs(['--seed', '42', '--years', '250'])).toEqual({ years: 250, seed: 42, policy });
    expect(parseArgs(['--years', String(SIM_LIMITS.maxYears)])).toEqual({
      years: SIM_LIMITS.maxYears,
      seed: 1,
      policy,
    });
    expect(parseArgs(['--policy', 'refuse-all', '--seed', '0', '--years', '1'])).toEqual({
      years: 1,
      seed: 0,
      policy: 'refuse-all',
    });
    expect(parseArgs(['--seed', '4294967295'])).toEqual({ years: 100, seed: 4294967295, policy });
  });

  it.each([
    [['--policy']],
    [['--policy', '']],
    [['--policy', 'grant']],
    [['--policy', 'GRANT-ALL']],
    [['--policy', ' grant-all']],
    [['--policy', 'grant-all\u200b']],
    [['--policy', '\u202egrant-all']],
    [['--policy', '__proto__']],
    [['--policy', 'constructor']],
    [['--policy', 'toString']],
    [['--policy', 'g'.repeat(100_000)]],
    [['--policy', 'grant-all', '--policy', 'refuse-all']],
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
