import { describe, expect, it } from 'vitest';
import { advance } from './loop.ts';
import {
  BAND_INFO,
  SORT_HOLD,
  YEAR_SECONDS,
  createRealm,
  everySecond,
  heldBand,
  moodBand,
  population,
  shortfall,
  sortJobs,
  type Realm,
} from './realm.ts';
import { decide } from './sim.ts';

const NOBODY = Object.fromEntries(Object.keys(createRealm(1).jobs).map((k) => [k, 0]));
const NO_BUILDINGS = Object.fromEntries(Object.keys(createRealm(1).buildings).map((k) => [k, 0]));

/** A village of `people` on a Mill, 2 Bakery places and plenty of farm places, no wood so nothing is built. */
function village(people: number, fields: Partial<Realm> = {}): Realm {
  const base = createRealm(1);
  return everySecond({
    ...base,
    idle: people,
    jobs: NOBODY as Realm['jobs'],
    mood: 60,
    stores: { ...base.stores, grain: 100, wood: 0 },
    buildings: {
      ...NO_BUILDINGS,
      house: Math.floor(people / 5),
      wheatFarm: 20,
      mill: 1,
      bakery: 2,
    } as Realm['buildings'],
    ...fields,
  });
}

const crew = (r: Realm) => [r.jobs.farmer, r.jobs.miller, r.jobs.baker].join('/');

describe('the job sort holds its band (§4 Jobs)', () => {
  it('goes down at once and up only 1 point past the edge', () => {
    expect(SORT_HOLD).toBe(1);
    expect(heldBand('content', 79.9)).toBe('content');
    expect(heldBand('content', 80.9)).toBe('content');
    expect(heldBand('content', 81)).toBe('joyful');
    expect(heldBand('joyful', 80.1)).toBe('joyful');
    expect(heldBand('joyful', 80)).toBe('joyful');
    expect(heldBand('joyful', 79.9)).toBe('content');
    expect(heldBand('content', 49.9)).toBe('unhappy');
    expect(heldBand('unhappy', 50.1)).toBe('unhappy');
    expect(heldBand('unhappy', 50.9)).toBe('unhappy');
    expect(heldBand('unhappy', 51)).toBe('content');
    expect(heldBand('unhappy', 24.9)).toBe('angry');
    expect(heldBand('angry', 25.9)).toBe('angry');
    expect(heldBand('angry', 26)).toBe('unhappy');
    expect(heldBand('angry', 0)).toBe('angry');
    expect(heldBand('joyful', 100)).toBe('joyful');
  });

  it('is never faster than the band the mood is in, which keeps food covered', () => {
    for (let mood = 0; mood <= 100; mood += 0.25)
      for (const band of ['joyful', 'content', 'unhappy', 'angry'] as const)
        expect(BAND_INFO[heldBand(band, mood)].work).toBeLessThanOrEqual(
          BAND_INFO[moodBand(mood)].work,
        );
  });

  it('jumps straight to the band of a mood far from the held one', () => {
    expect(heldBand('joyful', 10)).toBe('angry');
    expect(heldBand('angry', 95)).toBe('joyful');
    expect(heldBand('content', 10)).toBe('angry');
    expect(heldBand('angry', 60)).toBe('content');
  });

  it('is the same for the same inputs', () => {
    expect(heldBand('content', 79.9)).toBe(heldBand('content', 79.9));
  });

  it('gives different crews at the two sides of an edge when sized from the band alone', () => {
    // The reproducer: 11 people eat 5.5 food. A Joyful baker bakes 1.1 bread (5.5 food), a Content one 1 bread.
    const base = village(11);
    const joyful = sortJobs({ ...base, sortBand: 'joyful', mood: 80.1 }, false);
    const content = sortJobs({ ...base, sortBand: 'content', mood: 80.1 }, false);
    expect(crew(joyful)).toBe('9/1/1');
    expect(crew(content)).toBe('8/1/2');
  });

  it.each([80, 50, 25])(
    'keeps every crew the same while the mood alternates across the edge at %d',
    (edge) => {
      let r = village(11, { mood: edge + 0.1 });
      const seen = new Set<string>();
      for (let s = 0; s < 40; s++) {
        r = everySecond({ ...r, mood: edge + (s % 2 === 0 ? -0.1 : 0.1) });
        seen.add(crew(r));
      }
      expect(seen.size).toBe(1);
    },
  );

  it('keeps every crew the same while the mood wobbles under a point around an edge, at any size', () => {
    for (let people = 6; people <= 60; people++) {
      let r = village(people, { mood: 80.1 });
      const seen = new Set<string>();
      for (let s = 0; s < 20; s++) {
        r = everySecond({ ...r, mood: [79.1, 80.9, 79.5, 80.5][s % 4]! });
        seen.add(crew(r));
      }
      expect(seen.size).toBe(1);
    }
  });

  it('follows a real change of band: up 1 point past the edge, down at once', () => {
    let r = village(11, { mood: 79.9 });
    expect(r.sortBand).toBe('content');
    r = everySecond({ ...r, mood: 80.5 });
    expect(r.sortBand).toBe('content');
    r = everySecond({ ...r, mood: 82 });
    expect(r.sortBand).toBe('joyful');
    expect(crew(r)).toBe('9/1/1');
    r = everySecond({ ...r, mood: 80.2 });
    expect(r.sortBand).toBe('joyful');
    r = everySecond({ ...r, mood: 79.9 });
    expect(r.sortBand).toBe('content');
    expect(crew(r)).toBe('8/1/2');
  });

  it('starts a new realm in the band of its mood', () => {
    expect(createRealm(1).sortBand).toBe(moodBand(createRealm(1).mood));
  });

  it('never leaves the realm short of food: a mood just under an edge is sized at the slower speed at once', () => {
    // A realm last held at Content whose mood is 48.5 (really Unhappy, 15% slower) is sized at the slower speed at once.
    let r = village(36, { mood: 48.5, sortBand: 'content' });
    for (let s = 0; s < 60; s++) {
      r = advance({ ...r, mood: 48.5 }, 1).realm;
      expect(shortfall(r)).toBe(0);
    }
    expect(population(r)).toBeGreaterThanOrEqual(36);
  });

  // The build-suggested run: how many times a job's count turns round within 5 s while no building, queue, population
  // or whole tool in store changes (the ticket's measure). Two more inputs are held constant because each really moves the
  // crews: a drought or plague starting or ending (it changes farm output) and a building site starting or stopping being
  // worked (builders are taken from the people before the spare farmers). The sort's own band is NOT held: a changed
  // held band is the thing under test. The one reversal left under this measure (seed 3, below) is a real change of band, not an edge flap.
  const turns = (seed: number): Record<'farmer' | 'miller' | 'baker', number> => {
    let r = createRealm(seed);
    const state = {
      farmer: { last: 0, lastAt: -99, before: 0, lastSig: '' },
      miller: { last: 0, lastAt: -99, before: 0, lastSig: '' },
      baker: { last: 0, lastAt: -99, before: 0, lastSig: '' },
    };
    const turned = { farmer: 0, miller: 0, baker: 0 };
    for (let s = 0; s < 150 * YEAR_SECONDS; s++) {
      r = advance(decide(r, 'build-suggested'), 1).realm;
      const people = r.idle + Object.values(r.jobs).reduce((a, b) => a + b, 0);
      const sig = `${JSON.stringify(r.buildings)}${r.queue.length}:${people}:${Math.floor(r.stores.tools)}:${JSON.stringify(r.timed)}:${r.jobs.builder > 0}`;
      for (const job of ['farmer', 'miller', 'baker'] as const) {
        const z = state[job];
        const dir = Math.sign(r.jobs[job] - z.before);
        z.before = r.jobs[job];
        if (dir === 0) continue;
        if (z.last !== 0 && dir === -z.last && s - z.lastAt <= 5 && sig === z.lastSig)
          turned[job]++;
        z.last = dir;
        z.lastAt = s;
        z.lastSig = sig;
      }
    }
    return turned;
  };

  // One seed has turn-rounds left, each a real change of band at an edge (not a flap: the edge-alternation tests above
  // guard against a flap). Seed 2: at second 103 the mood climbs from 50.50 to 51.00, past the held band's rising edge
  // (1 point over 50), and the sort goes back to the Content speed (a miller gained); at second 410 the mood falls from
  // 80.13 to 79.63, Joyful to Content, and the sort drops to the Content speed at once (a farmer gained back). The
  // lord now orders every House, Wheat farm and camp (§6), so the runs differ from when people built them, and the real
  // band changes of the other seeds fall on other seconds with a building or a worker change beside them, which the
  // measure holds constant. Without holding drought, plague and site status the same run also turns on more seeds.
  const left: Record<number, Partial<Record<'farmer' | 'miller' | 'baker', number>>> = {
    2: { farmer: 1, miller: 1 },
  };

  it.each([1, 2, 3, 4, 5])(
    'turns no job round on seed %d beyond the pinned real band change',
    (seed) => {
      expect(turns(seed)).toEqual({ farmer: 0, miller: 0, baker: 0, ...left[seed] });
    },
  );
});
