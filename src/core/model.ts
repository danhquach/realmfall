import type { MoodBand } from './mood.ts';

/** The realm's shape: its stores, jobs, buildings and Chronicle, as plain data (docs/design.md). */
/** The goods (docs/design.md §3). */
export const CORE_GOODS = ['grain', 'flour', 'bread', 'wood', 'ore', 'stone', 'tools'] as const;

/** Gold, hops, ale, apples, horses and the weapon goods made by fletchers and armourers (docs/design.md §3, §21). */
export const ARMS = [
  'spears',
  'bows',
  'crossbows',
  'halberds',
  'swords',
  'shields',
  'armour',
] as const;

export const RESOURCES = [
  ...CORE_GOODS,
  'gold',
  'hops',
  'ale',
  'apples',
  'horses',
  ...ARMS,
] as const;

export type Resource = (typeof RESOURCES)[number];

/** The two lines of the stores bar (docs/design.md §14): the kingdom's goods, and the military's. */
export const HEADER_LINES = ['kingdom', 'military'] as const;
export type HeaderLine = (typeof HEADER_LINES)[number];

/**
 * Which line of the stores bar each good is on (§14): the one table the bar reads. It is a Record over
 * every good, so a new good in RESOURCES does not compile until it is placed here, and it is on exactly one line.
 */
export const GOOD_LINES: Record<Resource, HeaderLine> = {
  grain: 'kingdom',
  flour: 'kingdom',
  bread: 'kingdom',
  wood: 'kingdom',
  ore: 'kingdom',
  stone: 'kingdom',
  tools: 'kingdom',
  gold: 'kingdom',
  hops: 'kingdom',
  ale: 'kingdom',
  apples: 'kingdom',
  horses: 'military',
  spears: 'military',
  bows: 'military',
  crossbows: 'military',
  halberds: 'military',
  swords: 'military',
  shields: 'military',
  armour: 'military',
};

/** The goods fletchers and armourers make (§21 Making). */
export type Arms = (typeof ARMS)[number];

/** The unit types (docs/design.md §21 Units), in table order. */
export const UNITS = [
  'spearman',
  'archer',
  'crossbowman',
  'halberdier',
  'swordsman',
  'cavalry',
] as const;

export type Unit = (typeof UNITS)[number];

/**
 * Jobs people choose for themselves (docs/design.md §4); builders do the construction work of §6,
 * and a Tavern's keeper (§5) fills its Tavern's place.
 */
export const JOBS = [
  'farmer',
  'miller',
  'baker',
  'woodcutter',
  'miner',
  'quarryman',
  'hopper',
  'brewer',
  'orchardist',
  'herder',
  'smith',
  'keeper',
  'builder',
  'fletcher',
  'armourer',
] as const;

export type Job = (typeof JOBS)[number];

/**
 * Buildings and how many of each stand (docs/design.md §5): House, Wheat farm, Apple orchard, Hop farm, Horse pasture, Woodcutter's camp, Mill, Bakery, Mine,
 * Blacksmith, Quarry, Brewery, Tavern, Chapel, Market, Well, Barracks, Fletcher, Armory and Stable.
 */
export const BUILDINGS = [
  'house',
  'wheatFarm',
  'orchard',
  'hopFarm',
  'horsePasture',
  'camp',
  'mill',
  'bakery',
  'mine',
  'blacksmith',
  'quarry',
  'brewery',
  'tavern',
  'chapel',
  'market',
  'well',
  'barracks',
  'fletcher',
  'armory',
  'stable',
] as const;

export type Building = (typeof BUILDINGS)[number];

/** The building categories (§5), in the order lists show them. */
export const CATEGORIES = ['civil', 'industrial', 'agriculture', 'military'] as const;

export type Category = (typeof CATEGORIES)[number];

/** What can be ordered: every building, the next Storehouse level and the next Wall level (§5). */
export const CONSTRUCTIONS = [...BUILDINGS, 'storehouse', 'wall'] as const;

export type Construction = (typeof CONSTRUCTIONS)[number];

/** Who can ask for a building site (§6); the queue places each kind in its own part. */
export const REQUESTERS = ['command', 'petition', 'people'] as const;

export type Requester = (typeof REQUESTERS)[number];

/**
 * One building site in the queue (§6): its cost and build work are fixed when
 * queued; the cost is taken when work starts.
 */
export interface Order {
  building: Construction;
  /** Who asked for the site (§6): the lord's command, a granted petition (§8) or the people themselves. */
  by: Requester;
  /** For a granted petition: its backer share when granted, so a cancel can refuse it by the same share (§6); 0 otherwise. */
  share: number;
  /** For a granted petition: the mood the grant lifted, taken back if the site is cancelled (§6); 0 otherwise. */
  lift: number;
  /** How many it builds: 1 to BUILD_MAX of a building, 1 for a Storehouse level. */
  count: number;
  /** What it costs, taken when work starts and refunded (up to the caps) on cancel. */
  cost: Cost;
  /** True once work has started and the cost is taken (§6). */
  started: boolean;
  /** True once the Chronicle has said it waits for its cost, so it says so once (§6). */
  waiting: boolean;
  /** Build work needed, in builder-seconds. */
  work: number;
  /** Build work done so far. */
  done: number;
}

/**
 * One open petition (§8): people asking the lord for a building. At most one
 * per building.
 */
export interface Petition {
  building: Construction;
  /** People who ask for it, 1 up to the population. */
  backers: number;
  /** Seconds banked toward the next backer gained or lost (§8); under 4. */
  timer: number;
  /** Whole seconds it has waited unanswered, counted while you play, never while away; the count starts over when it reaches a strike (§8). */
  waited: number;
}

/** The factions the people split into (§8): a petition belongs to one. */
export const FACTIONS = ['farmers', 'craftsmen', 'faithful'] as const;

export type Faction = (typeof FACTIONS)[number];

/** One faction's mood toward the lord (§8). */
export interface FactionState {
  /** How much it asks of the lord, 0 to 3: each petition granted adds 1, each refusal and each calm stretch takes 1 off. */
  demand: number;
  /** Whole seconds since its demand last rose or fell, up to 10 years; at 10 years demand falls by 1 (§8). */
  calm: number;
  /** Seconds of strike left, 0 when it works (§8). */
  strike: number;
}

/** The goals, in order, each reached once (docs/design.md §10). */
export const GOALS = [
  'people20',
  'mill',
  'storehouse1',
  'mine',
  'tools10',
  'tavern',
  'people50',
  'storehouse2',
  'joyful',
  'people100',
] as const;

export type Goal = (typeof GOALS)[number];

/** What a Chronicle line is about; the panel filters by it (docs/design.md §13). */
export const CHRONICLE_KINDS = [
  'petitions',
  'commands',
  'events',
  'buildings',
  'army',
  'away',
  'realm',
] as const;

export type ChronicleKind = (typeof CHRONICLE_KINDS)[number];

/** One Chronicle line, tagged with the year it happened and its kind (docs/design.md §12). */
export interface ChronicleEntry {
  year: number;
  kind: ChronicleKind;
  text: string;
}

/** The event cards (docs/design.md §12), in table order; the last five are the disasters. */
export const CARD_IDS = [
  'travellers',
  'festival',
  'merchant',
  'fire',
  'flood',
  'drought',
  'plague',
  'collapse',
] as const;

export type CardId = (typeof CARD_IDS)[number];

/** An event card waiting for the lord's answer (§12). */
export interface OpenCard {
  id: CardId;
  /** Seconds of play left before its default happens; held while away (§11). */
  left: number;
}

/** The effects that last a while (§12 Disasters): a drought and a plague. */
export const TIMED_KINDS = ['drought', 'plague'] as const;

export type TimedKind = (typeof TIMED_KINDS)[number];

/** A disaster still running (§12): at most one of each kind. */
export interface TimedEffect {
  kind: TimedKind;
  /** Seconds of game time left, counted also while away; the effect ends at 0. */
  left: number;
  /** A drought: the percent farms lose. A plague: the people sick, who are in the population but do not work (§4). */
  amount: number;
}

/** A recruit in training (§21): a person who becomes a soldier when `left` runs out. */
export interface Recruit {
  unit: Unit;
  /** Seconds of training left, 0 up to the full training time; counts down only while a Barracks is free for it. */
  left: number;
}

/** An invasion announced by a scout report and not yet arrived (§22): its number and the units it holds. */
export interface Scouted {
  /** Invasion n arrives at n × 60 s. */
  slot: number;
  units: Record<Unit, number>;
  /** The name of the hostile rival sending it (§23); null for bandits. */
  from: string | null;
}

/** The rivals' levels, larger and stronger in order (docs/design.md §23). */
export const RIVAL_LEVELS = ['village', 'town', 'land', 'country'] as const;

export type RivalLevel = (typeof RIVAL_LEVELS)[number];

/** A rival is hostile or at peace (§23). */
export const STANCES = ['hostile', 'peace'] as const;

export type Stance = (typeof STANCES)[number];

/** The mix a rival's army leans to (§23). */
export const STYLES = ['foot', 'archers', 'mixed', 'horse'] as const;

export type Style = (typeof STYLES)[number];

/** The goods a rival holds (§23): the ones worth plundering. */
export const LOOT_GOODS = ['grain', 'wood', 'ore', 'gold'] as const;

export type LootGood = (typeof LOOT_GOODS)[number];

/** What a scout learned about a rival, as of `year` (§23). */
export interface Facts {
  year: number;
  army: Record<Unit, number>;
  wall: number;
  people: number;
  stores: Record<LootGood, number>;
}

/** A neighbouring realm (§23). */
export interface Rival {
  /** Its number: 0, 1, 2 for the first three, then one more for each replacement. */
  id: number;
  /** A generated place name. */
  name: string;
  level: RivalLevel;
  stance: Stance;
  style: Style;
  /** Units at the start, scaled for a replacement: its growth is a share of this a year. */
  start: number;
  /** The most units its army ever holds (§23 Growth and ceiling). */
  ceiling: number;
  army: Record<Unit, number>;
  /** Growth banked toward the next whole unit, under 1. */
  growth: number;
  wall: number;
  stores: Record<LootGood, number>;
  /** Game time of the last plunder, or null (§23). */
  plundered: number | null;
  /** What has been scouted, or null (§23). */
  facts: Facts | null;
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
  /** Hunger built up while grain and bread are at 0; each 4 points, one person leaves (docs/design.md §4). */
  hunger: number;
  buildings: Record<Building, number>;
  /** Storehouse level, from 0 (docs/design.md §5). */
  storehouse: number;
  /** Wall level, from 0 (§5, §22). */
  wall: number;
  /** Building sites, at most one being worked at a time (§6). */
  queue: Order[];
  /** Realm-wide mood, 0 to 100 (docs/design.md §7). */
  mood: number;
  /** Seconds banked toward the next person leaving while Angry (§7); 0 in any other band. */
  unrest: number;
  /** The band the job sort sizes its work from (§4): it follows the mood's band down at once and up only once the mood is 1 point past an edge. */
  sortBand: MoodBand;
  /** Grain plus bread at the last once-a-second check, to tell whether food fell (§6). */
  foodBefore: number;
  /** Open petitions, in the order opened (§8). */
  petitions: Petition[];
  /** Open event cards, in the order opened, at most 2 (§12). */
  cards: OpenCard[];
  /** Disasters still running (§12), at most one of each kind. */
  timed: TimedEffect[];
  /** Game time until which each building's refused petition can't return (§8); 0 or past for none. */
  refusedUntil: Record<Construction, number>;
  /** Whole seconds each store has sat at its cap, up to a year, 0 below it (§8). */
  atCap: Record<Resource, number>;
  /** Taverns supplied with flour and with grain for this second, and the supplied Taverns that also serve ale, decided once a second (§7); at most the Taverns with a keeper. */
  tavernSupply: { flour: number; grain: number; ale: number };
  /** Whole seconds mood has been under 50, up to a year, 0 at 50 or more; it waits while away (§8, §11). */
  lowMood: number;
  /** Each faction's demand and strike (§8). */
  factions: Record<Faction, FactionState>;
  /** Goals already reached, in the order reached (§10). */
  goals: Goal[];
  chronicle: ChronicleEntry[];
  /** Soldiers of each unit type (§21). They are not in `jobs`, but they are in the population. */
  army: Record<Unit, number>;
  /** The shared training queue (§21), at most 10 recruits, in the order ordered. */
  training: Recruit[];
  /** Seconds banked toward the next desertion while gold is out and upkeep is owed, under 2 (§21). */
  unpaid: number;
  /** Invasions fought so far, repelled and lost (§22); skipped ones are in neither. `live` is how many of them were fought in live play, not away: only those count toward the early cap. */
  invasions: { repelled: number; lost: number; live: number };
  /** The announced invasion, if any (§22). */
  scouted: Scouted | null;
  /** The three listed rivals (§23). */
  rivals: Rival[];
  /** Rivals conquered so far (§23): each adds housing and moves the next rivals further out. */
  conquests: number;
  /** Battles fought against rivals, so each rolls from its own number (§23). */
  rivalBattles: number;
}

/** Game seconds per year (docs/design.md §10). */
export const YEAR_SECONDS = 8;

/** An amount of each store; resources left out cost nothing. */
export type Cost = Partial<Record<Resource, number>>;
