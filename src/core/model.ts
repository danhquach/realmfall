/** The realm's shape: its stores, jobs, buildings and Chronicle, as plain data (docs/design.md). */
/** The goods (docs/design.md §3). */
export const RESOURCES = ['grain', 'flour', 'wood', 'ore', 'tools'] as const;

export type Resource = (typeof RESOURCES)[number];

/** Peasant jobs (docs/design.md §4); builders do the construction work of §5. */
export const JOBS = ['farmer', 'woodcutter', 'miner', 'builder'] as const;

export type Job = (typeof JOBS)[number];

/** docs/design.md §5. Huts have a level shared by all of them (from 1); hut counts how many are built. */
export const BUILDINGS = ['hut', 'hutLevel'] as const;

export type Building = (typeof BUILDINGS)[number];

/** The kind-wide level of Huts, from 1 (§5). */
export const UPGRADES = ['hutLevel'] as const;

/** What can be ordered: every building, and the next Storehouse level (§5). */
export const CONSTRUCTIONS = [...BUILDINGS, 'storehouse'] as const;

export type Construction = (typeof CONSTRUCTIONS)[number];

/** One order in the construction queue: its cost and build work are fixed when ordered (§5). */
export interface Order {
  building: Construction;
  /** How many it builds: 1 to BUILD_MAX for Huts, 1 for anything else. */
  count: number;
  /** What was paid, refunded in full on cancel. */
  cost: Cost;
  /** Build work needed, in builder-seconds. */
  work: number;
  /** Build work done so far. */
  done: number;
}

/** One-off goals, each reached once (docs/design.md §10). */
export const MILESTONES = ['people', 'storehouse'] as const;

export type Milestone = (typeof MILESTONES)[number];

/** What a Chronicle line is about; the panel filters by it (docs/design.md §12). */
export const CHRONICLE_KINDS = ['events', 'buildings', 'away', 'realm'] as const;

export type ChronicleKind = (typeof CHRONICLE_KINDS)[number];

/** One Chronicle line, tagged with the year it happened and its kind (docs/design.md §12). */
export interface ChronicleEntry {
  year: number;
  kind: ChronicleKind;
  text: string;
}

export interface Realm {
  /** The run's seed: every random roll in the run derives from it. */
  seed: number;
  /** The player's realm, shown in the header. */
  name: string;
  /** Game seconds elapsed since the run began. */
  time: number;
  year: number;
  stores: Record<Resource, number>;
  idle: number;
  jobs: Record<Job, number>;
  /** Seconds banked toward the next peasant (docs/design.md §4). */
  growth: number;
  /** Hunger built up while grain and flour are at 0; each 4 points, one person leaves (docs/design.md §4). */
  hunger: number;
  buildings: Record<Building, number>;
  /** Storehouse level, from 0 (docs/design.md §5). */
  storehouse: number;
  /** Construction orders, the first one being built (§5). */
  queue: Order[];
  /** Milestones already reached. */
  milestones: Milestone[];
  chronicle: ChronicleEntry[];
}

/** Game seconds per year (docs/design.md §10). */
export const YEAR_SECONDS = 8;

/** An amount of each store; resources left out cost nothing. */
export type Cost = Partial<Record<Resource, number>>;
