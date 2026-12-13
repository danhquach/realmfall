import { describe, expect, it } from 'vitest';
import {
  IDLE_HINT_SHARE,
  createRealm,
  idleHint,
  idleReason,
  places,
  population,
  sortJobs,
  type Realm,
} from './realm.ts';

const NOBODY = Object.fromEntries(
  Object.keys(createRealm(1).jobs).map((k) => [k, 0]),
) as Realm['jobs'];

/** `people` civilians sorted onto a few farm places only, so most are idle. */
function crowded(people: number, building: boolean): Realm {
  const base = createRealm(1);
  const realm = {
    ...base,
    idle: people,
    buildings: { ...base.buildings, wheatFarm: 1, camp: 0, house: 99 },
  } as Realm;
  return sortJobs(realm, building);
}

describe('idle people (§4, §14)', () => {
  it('says there are no free work places when people are idle', () => {
    const r = crowded(60, true);
    expect(r.idle).toBeGreaterThan(0);
    expect(idleReason(r)).toBe('No free work places.');
  });

  it('names builders waiting for a site when no site is worked', () => {
    const r = crowded(60, false);
    expect(idleReason(r)).toBe(
      'No free work places. Builders are taken on when a building site is worked.',
    );
  });

  it('names the food when mill places stand empty while people are idle', () => {
    const base = createRealm(1);
    const realm = sortJobs(
      {
        ...base,
        idle: 60,
        buildings: {
          ...base.buildings,
          wheatFarm: 1,
          mill: 3,
          orchard: 5,
          bakery: 2,
          camp: 0,
          house: 99,
        },
      } as Realm,
      true,
    );
    expect(realm.idle).toBeGreaterThan(0);
    const sized = (['miller', 'baker', 'orchardist'] as const).some(
      (j) => realm.jobs[j] < places(realm, j),
    );
    expect(sized).toBe(true);
    const food =
      'Mills, Bakeries and orchards take only as many as the food needs. More Wheat farms give them work.';
    expect(idleReason(realm)).toBe(food);
    expect(idleHint(realm)).toBe(
      `${realm.idle} idle: Mills, Bakeries and orchards wait on food. Build more Wheat farms.`,
    );
    expect(idleReason(sortJobs(realm, false))).toBe(
      `${food} Builders are taken on when a building site is worked.`,
    );
  });

  it('has no reason when no one is idle', () => {
    expect(idleReason({ ...crowded(60, true), idle: 0 })).toBeNull();
  });

  it('shows the hint only over 10% of the people', () => {
    const r = createRealm(1);
    // 100 people in all: the rest farm.
    const at = (idle: number): Realm => ({ ...r, idle, jobs: { ...NOBODY, farmer: 100 - idle } });
    expect(population(at(10))).toBe(100);
    expect(IDLE_HINT_SHARE).toBe(0.1);
    expect(idleHint(at(10))).toBeNull();
    expect(idleHint(at(11))).toBe('11 idle: no free work places. Build more.');
    expect(idleHint(at(0))).toBeNull();
  });

  it('writes the reported case in one line', () => {
    const r = crowded(60, true);
    const hint = idleHint({ ...r, idle: 229 });
    expect(hint).toBe('229 idle: no free work places. Build more.');
    expect(hint).not.toContain('\n');
  });
});
