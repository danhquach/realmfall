/** Tools: who holds them and how much faster they work (docs/design.md §5 Tools). Pure helpers over plain numbers. */
import { type Job, JOBS, YEAR_SECONDS } from './model.ts';

/** The numbers of docs/design.md §3 and §5. */
export const TOOLS = {
  /** A worker with a tool works this much faster: +50% (§5). */
  boost: 0.5,
  /** A tool in use wears out after this many seconds: 10 years (§5). */
  wearSeconds: 10 * YEAR_SECONDS,
  /** A smith makes one tool in this many seconds (§3). */
  smithSeconds: 5,
  /** Ore and wood one tool takes (§3). */
  smithOre: 1,
  smithWood: 1,
  /** The Blacksmith petition needs at least this many workers without a tool (§8)... */
  petitionToolless: 10,
  /** ...and fewer than this many tools in store (§8). */
  petitionStoreUnder: 5,
} as const;

/**
 * The order tools are handed out in (§5): the sort order of §4 Jobs, millers, bakers and farmers first;
 * idle people get none. Orchardists come after farmers, then builders, woodcutters, then smiths, miners, quarrymen, hoppers, brewers, herders, fletchers and armourers.
 * Tavern keepers are not among the jobs a tool speeds up (§5), so they hold none and are left out.
 */
export const EQUIP_ORDER: readonly Job[] = [
  'miller',
  'baker',
  'farmer',
  'orchardist',
  'builder',
  'woodcutter',
  'smith',
  'miner',
  'quarryman',
  'hopper',
  'brewer',
  'herder',
  'fletcher',
  'armourer',
];

/** How many workers of each job hold a tool when `tools` whole tools are handed out in EQUIP_ORDER. */
export function equip(tools: number, jobs: Record<Job, number>): Record<Job, number> {
  let left = Math.max(0, Math.floor(tools));
  const out = Object.fromEntries(JOBS.map((j) => [j, 0])) as Record<Job, number>;
  for (const job of EQUIP_ORDER) {
    const got = Math.min(left, jobs[job]);
    out[job] = got;
    left -= got;
  }
  return out;
}

/** How many workers of `job` hold a tool: what equip() gives it, without building the whole record (the hot path of every step). */
export function equippedFor(tools: number, jobs: Record<Job, number>, job: Job): number {
  let left = Math.max(0, Math.floor(tools));
  for (const j of EQUIP_ORDER) {
    if (j === job) return Math.min(left, jobs[j]);
    left -= Math.min(left, jobs[j]);
  }
  return 0;
}

/** Work done by `workers` of whom `equipped` hold a tool, in worker-equivalents: each tool adds 50%. */
export function strength(workers: number, equipped: number): number {
  return workers + TOOLS.boost * Math.min(workers, equipped);
}

/**
 * The fewest workers who make `output` a second when each does `each` a second and the first
 * `tools` of them hold a tool. The epsilon keeps float noise from asking for one more worker.
 */
export function crewFor(output: number, each: number, tools: number): number {
  const units = output / each - 1e-9;
  const fast = 1 + TOOLS.boost;
  const t = Math.max(0, Math.floor(tools));
  if (units <= fast * t) return Math.max(0, Math.ceil(units / fast));
  return t + Math.ceil(units - fast * t);
}
