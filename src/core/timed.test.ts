import { describe, expect, it } from 'vitest';
import { buildingDetail } from './buildings.ts';
import { createRealm } from './realm.ts';
import { YEAR_SECONDS, type Realm } from './model.ts';
import { PLAGUE_HELP, plagueLine } from './timed.ts';

const sick = (r: Realm, amount: number, left: number): Realm => ({
  ...r,
  timed: [{ kind: 'plague', left, amount }],
});

describe('plague line (§14)', () => {
  it('says it is quiet and what helps with no plague', () => {
    expect(plagueLine(createRealm(1))).toBe('No plague.');
  });

  it('names the sick, the whole years left and what helps while one runs', () => {
    const r = createRealm(1);
    expect(plagueLine(sick(r, 113, 4 * YEAR_SECONDS))).toBe('Plague: 113 sick, 4 years left.');
    expect(plagueLine(sick(r, 2, 3.2 * YEAR_SECONDS))).toContain('4 years left');
    expect(plagueLine(sick(r, 1, 0.1))).toBe('Plague: 1 sick, 1 year left.');
  });

  it('ignores a drought', () => {
    const r = { ...createRealm(1), timed: [{ kind: 'drought' as const, left: 5, amount: 30 }] };
    expect(plagueLine(r)).toBe('No plague.');
  });
});

describe("the Well's line (§14)", () => {
  it('gives its numbers from §12', () => {
    const r = createRealm(1);
    const wells = (n: number): Realm => ({ ...r, buildings: { ...r.buildings, well: n } });
    expect(buildingDetail(wells(1), 'well')).toBe('Fire toll -1, halves plague and drought');
    expect(buildingDetail(wells(3), 'well')).toBe('Fire toll -3, halves plague and drought');
    expect(buildingDetail(wells(0), 'well')).toBe('Fire toll -0, halves plague and drought');
  });
});

describe('plague help', () => {
  it('names what helps', () => {
    expect(PLAGUE_HELP).toMatch(/Well/);
    expect(PLAGUE_HELP).toMatch(/Chapel/);
    expect(PLAGUE_HELP).toMatch(/halves/);
  });
});
