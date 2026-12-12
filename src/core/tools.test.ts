import { describe, expect, it } from 'vitest';
import { JOBS, type Job } from './model.ts';
import { equip, equippedFor } from './tools.ts';

describe('equippedFor (design §5 Tools)', () => {
  it('gives every job exactly what equip() gives it, for any tools and crews', () => {
    const crews = [0, 1, 2, 5, 13];
    for (const tools of [-3, 0, 0.9, 1, 4.5, 7, 20, 1e9, Infinity]) {
      for (let k = 0; k < 40; k++) {
        const jobs = Object.fromEntries(
          JOBS.map((j, i) => [j, crews[(k * 7 + i * 3) % crews.length]]),
        ) as Record<Job, number>;
        const all = equip(tools, jobs);
        for (const job of JOBS) expect(equippedFor(tools, jobs, job)).toBe(all[job]);
      }
    }
  });
});
