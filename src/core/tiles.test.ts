import { describe, expect, it } from 'vitest';
import {
  CONSTRUCTIONS,
  JOB_ROW_NAMES,
  buildingDetail,
  createRealm,
  jobRows,
  type Realm,
} from './realm.ts';

describe('the People tile (§14)', () => {
  it('has a row for every job and the idle, zeros included, in a fixed order', () => {
    const realm = createRealm(1);
    expect(jobRows(realm)).toEqual([
      { name: 'Farmers', count: 6 },
      { name: 'Millers', count: 0 },
      { name: 'Bakers', count: 0 },
      { name: 'Woodcutters', count: 2 },
      { name: 'Miners', count: 0 },
      { name: 'Quarrymen', count: 0 },
      { name: 'Hoppers', count: 0 },
      { name: 'Brewers', count: 0 },
      { name: 'Orchardists', count: 0 },
      { name: 'Herders', count: 0 },
      { name: 'Smiths', count: 0 },
      { name: 'Tavern keepers', count: 0 },
      { name: 'Builders', count: 0 },
      { name: 'Fletchers', count: 0 },
      { name: 'Armourers', count: 0 },
      { name: 'Soldiers', count: 0 },
      { name: 'Recruits', count: 0 },
      { name: 'Idle', count: 2 },
      { name: 'Sick', count: 0 },
    ]);
    expect(jobRows(realm).map((r) => r.name)).toEqual(JOB_ROW_NAMES);
  });
});

describe('the Buildings tile (§14)', () => {
  it('says what each building gives or employs', () => {
    const realm = createRealm(1);
    expect(buildingDetail(realm, 'house')).toBe('Room for 15 people');
    expect(buildingDetail(realm, 'wheatFarm')).toBe('6 of 6 farmers');
    expect(buildingDetail(realm, 'camp')).toBe('2 of 2 woodcutters');
    expect(buildingDetail(realm, 'mill')).toBe('0 of 0 millers');
    expect(buildingDetail(realm, 'tavern')).toBe('0 of 0 Tavern keepers');
    expect(buildingDetail(realm, 'storehouse')).toBe("Raises every store's cap");
  });

  it('follows the realm as it grows', () => {
    const base = createRealm(1);
    const grown: Realm = {
      ...base,
      buildings: { ...base.buildings, house: 5, mine: 2 },
      jobs: { ...base.jobs, miner: 4 },
    };
    expect(buildingDetail(grown, 'house')).toBe('Room for 25 people');
    expect(buildingDetail(grown, 'mine')).toBe('4 of 6 miners');
    // One place reads in the singular.
    const smithy: Realm = { ...base, buildings: { ...base.buildings, blacksmith: 1 } };
    expect(buildingDetail(smithy, 'blacksmith')).toBe('0 of 1 smith');
  });

  it('has a line for every building', () => {
    const realm = createRealm(3);
    for (const c of CONSTRUCTIONS)
      expect(buildingDetail(realm, c)).toMatch(
        /^(Room for|Raises|Fire toll|No Well|Mood for|\+\d+% defence|\+\d+ gold\/s|Trains cavalry|\d+ of \d+ )/,
      );
  });
});
