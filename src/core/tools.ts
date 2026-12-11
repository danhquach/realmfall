/** Tools: who holds them and how much faster they work (docs/design.md §5 Tools). Pure helpers over plain numbers. */
import { type Job, YEAR_SECONDS } from './model.ts';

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
 * The order tools are handed out in (§5): the sort order of §4 Jobs, millers and farmers first;
 * idle people get none. Builders come after farmers, then woodcutters, then smiths and miners.
 *
 * TODO(#110 Storehouse and Tavern): Tavern keepers sit between woodcutters and smiths in the sort
 * order; they are not among the jobs a tool speeds up (§5), so decide there whether they hold one.
 */
export const EQUIP_ORDER: readonly Job[] = [
  'miller',
  'farmer',
  'builder',
  'woodcutter',
  'smith',
  'miner',
];

/** How many workers of each job hold a tool when `tools` whole tools are handed out in EQUIP_ORDER. */
export function equip(tools: number, jobs: Record<Job, number>): Record<Job, number> {
  let left = Math.max(0, Math.floor(tools));
  const out = { farmer: 0, miller: 0, woodcutter: 0, miner: 0, smith: 0, builder: 0 };
  for (const job of EQUIP_ORDER) {
    const got = Math.min(left, jobs[job]);
    out[job] = got;
    left -= got;
  }
  return out;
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
