/** Buildings, upgrades and the construction queue (docs/design.md §5). */
import { amount, chronicle } from './chronicle.ts';
import {
  CATEGORIES,
  type Category,
  CONSTRUCTIONS,
  type ChronicleKind,
  type Construction,
  type Cost,
  type Job,
  type Order,
  type Realm,
  RESOURCES,
  type Requester,
} from './model.ts';
import { isFallen } from './fallen.ts';
import { workSpeed } from './mood.ts';
import {
  CHAPEL,
  JOB_WORDS,
  MARKET,
  PEOPLE,
  places,
  population,
  shortfall,
  sortJobs,
} from './people.ts';
import { equippedFor, strength } from './tools.ts';
import { WALL, wallPercent } from './wall.ts';
import { conflictsWith } from './factions.ts';
import { acceptPetition, backerShare, refuseCost } from './refusal.ts';
import {
  addStore,
  canAfford,
  pay,
  storeCaps,
  STOREHOUSE_MAX,
  storehouseLevel,
  withinCaps,
} from './stores.ts';

/** A requirement (§5): a whole population, or a finished building at a level. */
export type Need = { people: number } | { building: Construction; level: number };

interface ConstructionInfo {
  name: string;
  /** The one group it is listed under (§5). */
  category: Category;
  /** Cost and build work of one, each × its growthⁿ for a level (§5). */
  cost: Cost;
  costGrowth: number;
  work: number;
  workGrowth: number;
  /** Most that can be built, or the top level. */
  max: number;
  /** Built once and then upgraded level by level. */
  levelled: boolean;
  needs: Need[];
  /** Needs a level of a levelled building adds from that level on (§5: the Storehouse needs a Mine from level 2). */
  laterNeeds?: { from: number; needs: Need[] };
}

/**
 * The building table of docs/design.md §5. The Storehouse's cost comes from its
 * level table instead (storehouseLevel()).
 */
export const CONSTRUCTION_INFO: Record<Construction, ConstructionInfo> = {
  house: {
    name: 'House',
    category: 'civil',
    cost: { wood: 25 },
    costGrowth: 1,
    work: 20,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  wheatFarm: {
    name: 'Wheat farm',
    category: 'agriculture',
    cost: { wood: 30 },
    costGrowth: 1,
    work: 20,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  orchard: {
    name: 'Apple orchard',
    category: 'agriculture',
    cost: { wood: 30 },
    costGrowth: 1,
    work: 20,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  hopFarm: {
    name: 'Hop farm',
    category: 'agriculture',
    cost: { wood: 30 },
    costGrowth: 1,
    work: 20,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  horsePasture: {
    name: 'Horse pasture',
    category: 'agriculture',
    cost: { wood: 30 },
    costGrowth: 1,
    work: 20,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  camp: {
    name: "Woodcutter's camp",
    category: 'industrial',
    cost: { wood: 20 },
    costGrowth: 1,
    work: 15,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  mill: {
    name: 'Mill',
    category: 'industrial',
    cost: { wood: 60 },
    costGrowth: 1,
    work: 40,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  bakery: {
    name: 'Bakery',
    category: 'industrial',
    cost: { wood: 60 },
    costGrowth: 1,
    work: 40,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'mill', level: 1 }],
  },
  mine: {
    name: 'Mine',
    category: 'industrial',
    cost: { wood: 80 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  quarry: {
    name: 'Quarry',
    category: 'industrial',
    cost: { wood: 60 },
    costGrowth: 1,
    work: 50,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  brewery: {
    name: 'Brewery',
    category: 'industrial',
    cost: { wood: 60 },
    costGrowth: 1,
    work: 40,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'hopFarm', level: 1 }],
  },
  blacksmith: {
    name: 'Blacksmith',
    category: 'industrial',
    cost: { wood: 60, ore: 20 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'mine', level: 1 }],
  },
  tavern: {
    name: 'Tavern',
    category: 'civil',
    cost: { wood: 70 },
    costGrowth: 1,
    work: 50,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  chapel: {
    name: 'Chapel',
    category: 'civil',
    cost: { wood: 80 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  market: {
    name: 'Market',
    category: 'civil',
    cost: { wood: 100 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  well: {
    name: 'Well',
    category: 'civil',
    cost: { wood: 50 },
    costGrowth: 1,
    work: 30,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  barracks: {
    name: 'Barracks',
    category: 'military',
    cost: { wood: 80, ore: 20 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'mine', level: 1 }],
  },
  fletcher: {
    name: 'Fletcher',
    category: 'military',
    cost: { wood: 60 },
    costGrowth: 1,
    work: 40,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [],
  },
  armory: {
    name: 'Armory',
    category: 'military',
    cost: { wood: 80, ore: 30 },
    costGrowth: 1,
    work: 60,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'blacksmith', level: 1 }],
  },
  stable: {
    name: 'Stable',
    category: 'military',
    cost: { wood: 70 },
    costGrowth: 1,
    work: 50,
    workGrowth: 1,
    max: Infinity,
    levelled: false,
    needs: [{ building: 'barracks', level: 1 }],
  },
  storehouse: {
    name: 'Storehouse',
    category: 'civil',
    cost: {},
    costGrowth: 1,
    work: 30,
    workGrowth: 2,
    max: STOREHOUSE_MAX,
    levelled: true,
    needs: [],
    laterNeeds: { from: 2, needs: [{ building: 'mine', level: 1 }] },
  },
  wall: {
    name: 'Wall',
    category: 'military',
    cost: { wood: 50, stone: 30 },
    costGrowth: 2,
    work: 50,
    workGrowth: 2,
    max: WALL.max,
    levelled: true,
    needs: [
      { building: 'barracks', level: 1 },
      { building: 'quarry', level: 1 },
    ],
  },
};

/** The category headings (§5), in the order every list shows them. */
export const CATEGORY_NAMES: Record<Category, string> = {
  civil: 'Civil',
  industrial: 'Industrial',
  agriculture: 'Agriculture',
  military: 'Military',
};

/**
 * Every construction grouped by category, in the order Civil, Industrial, Agriculture, Military
 * (§5); within a category, in the order of the building list. Every list of buildings follows it.
 */
export const GROUPED: readonly Construction[] = CATEGORIES.flatMap((cat) =>
  CONSTRUCTIONS.filter((c) => CONSTRUCTION_INFO[c].category === cat),
);

/** Sites the queue holds at most (§6). */
export const QUEUE_MAX = 5;

/** Most buildings one order builds (§5). */
export const BUILD_MAX = 10;

/** How many of `c` are built, or its level. */
export function built(realm: Realm, c: Construction): number {
  return c === 'storehouse' ? realm.storehouse : c === 'wall' ? realm.wall : realm.buildings[c];
}

/** How many of `c` the queue will build: the sum of its orders' counts. */
export function queued(realm: Realm, c: Construction): number {
  return realm.queue.reduce((sum, o) => (o.building === c ? sum + o.count : sum), 0);
}

/**
 * n for the next order of `c` (§5): built plus already queued. For a building
 * with levels that is the level being ordered, minus 1.
 */
function nextN(realm: Realm, c: Construction): number {
  return built(realm, c) + queued(realm, c);
}

/**
 * How many the next order of `c` builds when `count` are asked for: 1 for a
 * level, else `count` kept to BUILD_MAX; either way no more than is left below
 * its max. 0 when `count` is not a whole number of at least 1, or at the max.
 */
function orderCount(realm: Realm, c: Construction, count: number): number {
  if (!Number.isInteger(count) || count < 1) return 0;
  const { levelled, max } = CONSTRUCTION_INFO[c];
  const room = max - nextN(realm, c);
  return Math.max(0, Math.min(levelled ? 1 : count, BUILD_MAX, room));
}

/**
 * What the next order of `count` × `c` costs (§5): a level costs base × growthⁿ,
 * rounded up (the Storehouse by its table); anything else base × count.
 */
export function orderCost(realm: Realm, c: Construction, count = 1): Cost {
  const n = nextN(realm, c);
  if (c === 'storehouse') return storehouseLevel(n + 1).cost;
  const { cost: base, costGrowth } = CONSTRUCTION_INFO[c];
  const times = Math.max(1, orderCount(realm, c, count));
  const cost: Cost = {};
  for (const k of RESOURCES)
    if (base[k] !== undefined) cost[k] = Math.ceil(base[k] * costGrowth ** n) * times;
  return cost;
}

/** The build work of the next order of `count` × `c`, like orderCost() (§5). */
export function orderWork(realm: Realm, c: Construction, count = 1): number {
  const { work, workGrowth } = CONSTRUCTION_INFO[c];
  const times = Math.max(1, orderCount(realm, c, count));
  return Math.ceil(work * workGrowth ** nextN(realm, c)) * times;
}

/** True when `need` is met; buildings count only once finished (§5). */
function needMet(realm: Realm, need: Need): boolean {
  return 'people' in need
    ? population(realm) >= need.people
    : built(realm, need.building) >= need.level;
}

/** "15 people", "Wheat farm" or "Storehouse level 1", for "Needs: …" (§5). */
export function needText(need: Need): string {
  if ('people' in need) return `${need.people} people`;
  const { name, levelled } = CONSTRUCTION_INFO[need.building];
  return levelled ? `${name} level ${need.level}` : name;
}

/**
 * The requirements of `c` not yet met, empty once it is unlocked. For a levelled building they are
 * those of the next level, counting the levels already queued (§5: Storehouse level 2 and up need a Mine).
 */
export function unmetNeeds(realm: Realm, c: Construction): Need[] {
  const { needs, laterNeeds, levelled } = CONSTRUCTION_INFO[c];
  const later =
    levelled && laterNeeds && nextN(realm, c) + 1 >= laterNeeds.from ? laterNeeds.needs : [];
  return [...needs, ...later].filter((n) => !needMet(realm, n));
}

/** True once `c` is built (or queued) as many times, or to as high a level, as it can be. */
export function atMax(realm: Realm, c: Construction): boolean {
  return nextN(realm, c) >= CONSTRUCTION_INFO[c].max;
}

/**
 * "a House", "an Armory", "3 Houses" or "Storehouse level 2": an order of `count` × `c`, or the one
 * that raises `c` to level `n`.
 */
function orderLabel(c: Construction, n: number, count = 1, article = 'a '): string {
  const { name, levelled } = CONSTRUCTION_INFO[c];
  if (levelled) return `${name} level ${n}`;
  // "an Armory", "an Apple orchard": the default article agrees with a vowel.
  const word = article === 'a ' && /^[AEIOU]/.test(name) ? 'an ' : article;
  return count > 1 ? `${count} ${name}s` : `${word}${name}`;
}

/**
 * Why an order of `count` × `c` can't be taken now, for the greyed command (§9); null when it
 * can: the realm stands, there is room below its max for all of them, it is unlocked, the queue
 * has room and its cost is no store's cap below (it is paid when work starts, §6).
 */
export function orderBlock(realm: Realm, c: Construction, count = 1): string | null {
  if (isFallen(realm)) return 'The realm has fallen';
  if (atMax(realm, c)) return 'Already at its top level';
  const needs = unmetNeeds(realm, c);
  if (needs.length > 0) return `Needs: ${needs.map(needText).join(', ')}`;
  if (realm.queue.length >= QUEUE_MAX) return 'Queue full';
  const n = orderCount(realm, c, count);
  if (n < 1) return 'Not a whole number to build';
  if (!CONSTRUCTION_INFO[c].levelled && n !== count) return `Only ${n} more can be built`;
  if (!withinCaps(realm, orderCost(realm, c, n))) return 'Costs more than a cap';
  return null;
}

/** True when an order of `count` × `c` would be taken now (orderBlock() gives no reason). */
export function canOrder(realm: Realm, c: Construction, count = 1): boolean {
  return orderBlock(realm, c, count) === null;
}

/** "Storehouse level 2" or "House": what the next single order of `c` builds, without an article. */
export function nextLabel(realm: Realm, c: Construction): string {
  return orderLabel(c, nextN(realm, c) + 1, 1, '');
}

/**
 * Where a granted petition's site goes (§6): behind the last command and the
 * petitions granted before it, ahead of the people's own sites, and never in
 * front of a site already started.
 */
export function petitionSlot(realm: Realm): number {
  const lastAsked = realm.queue.findLastIndex((o) => o.by !== 'people');
  const started = realm.queue.findIndex((o) => o.started);
  return Math.max(lastAsked, started) + 1;
}

/**
 * Where a command's site goes (§6, §9): the very front, so the newest command comes first, but
 * behind a site already started, and for a level behind every lower level of it still queued
 * (a level can't be built before the one below it, and its cost and label count the levels ahead).
 */
export function commandSlot(realm: Realm, c: Construction): number {
  const started = realm.queue.findIndex((o) => o.started);
  const lower = CONSTRUCTION_INFO[c].levelled
    ? realm.queue.findLastIndex((o) => o.building === c)
    : -1;
  return Math.max(started, lower) + 1;
}

/** Who asked for a site, and for a granted petition what its grant did to mood (§6, §8). */
export type Asked = Pick<Order, 'by' | 'share' | 'lift'>;

/** The `by` of a site the lord orders, or the people start: no petition behind it. */
const NO_PETITION = { share: 0, lift: 0 } as const;

/**
 * Adds a site of `count` × `c` to the queue at index `at` (the back by default), cost and
 * work fixed, nothing paid yet (§6). `say` gives its Chronicle kind and line from the site's label.
 */
export function addSite(
  realm: Realm,
  c: Construction,
  count: number,
  asked: Asked,
  say: (label: string) => { kind: ChronicleKind; text: string },
  at = realm.queue.length,
): Realm {
  const cost = orderCost(realm, c, count);
  const label = orderLabel(c, nextN(realm, c) + 1, count);
  const work = orderWork(realm, c, count);
  const site: Order = {
    building: c,
    count,
    cost,
    work,
    done: 0,
    started: false,
    waiting: false,
    ...asked,
  };
  const queue = [...realm.queue.slice(0, at), site, ...realm.queue.slice(at)];
  const { kind, text } = say(label);
  return chronicle({ ...realm, queue }, kind, text);
}

/**
 * Refuses every open petition that conflicts with `c`'s (§8): each closes, its backers' mood drops
 * and its faction asks for less, with a Chronicle line that says why. Used whenever `c`'s petition is
 * granted, by a grant or by an order.
 */
export function refuseConflicting(realm: Realm, c: Construction): Realm {
  const lost = conflictsWith(
    realm.petitions.map((q) => q.building),
    c,
  );
  let next = realm;
  for (const b of lost) {
    const q = realm.petitions.find((x) => x.building === b)!;
    next = refuseCost(
      { ...next, petitions: next.petitions.filter((x) => x.building !== b) },
      b,
      backerShare(realm, q.backers),
      0,
    );
    next = chronicle(
      next,
      'petitions',
      `The ${CONSTRUCTION_INFO[b].name} petition is refused: the ${CONSTRUCTION_INFO[c].name} was granted and both need the same stock.`,
    );
  }
  return next;
}

/**
 * Orders `count` × `c` as one site at the front of the queue, behind a site already started
 * (§6, §9); the order is written to the Chronicle as a command. Its cost is taken when work
 * starts. A level is always one. Nothing changes if canOrder() is false.
 *
 * An order with no petition behind it has no mood effect. Ordering a building that has an open
 * petition counts as granting it (§8, §9): the petition closes with the grant's mood lift, and the
 * site is a granted petition's (so cancelling it refuses the petition) placed at the front like a
 * command. Its Chronicle line is the command's ("Ordered …"), and a Petitions line says the
 * petition was granted by the order.
 */
export function order(realm: Realm, c: Construction, count = 1): Realm {
  if (!canOrder(realm, c, count)) return realm;
  const n = orderCount(realm, c, count);
  const at = commandSlot(realm, c);
  const say = (label: string) => ({ kind: 'commands' as const, text: `Ordered ${label}.` });
  const petition = realm.petitions.find((p) => p.building === c);
  if (!petition) return addSite(realm, c, n, { by: 'command', ...NO_PETITION }, say, at);
  const { realm: closed, share, lift } = acceptPetition(refuseConflicting(realm, c), petition);
  const next = addSite(closed, c, n, { by: 'petition', share, lift }, say, at);
  return chronicle(
    next,
    'petitions',
    `Granted the ${CONSTRUCTION_INFO[c].name} petition: it was ordered.`,
  );
}

/** The basic buildings people start on their own (§6), in the order they are checked. */
export const BASIC = ['wheatFarm', 'house', 'camp'] as const satisfies readonly Construction[];

/** People start a camp while wood is under this share of its cap (§6). */
export const WOOD_SHORT = 0.3;

/** People start a House while population is at least housing minus this (§6). */
export const HOUSING_SLACK = 2;

/** Why people would start each basic building now (§6), ignoring the queue. */
function basicNeeded(realm: Realm, c: (typeof BASIC)[number]): boolean {
  switch (c) {
    case 'wheatFarm': {
      const food = realm.stores.grain + realm.stores.bread + realm.stores.apples;
      return realm.jobs.farmer >= places(realm, 'farmer') && food < realm.foodBefore;
    }
    case 'house':
      return population(realm) >= housingCap(realm) - HOUSING_SLACK;
    case 'camp':
      return (
        realm.jobs.woodcutter >= places(realm, 'woodcutter') &&
        realm.stores.wood < storeCaps(realm).wood * WOOD_SHORT
      );
  }
}

/**
 * People start their own basic buildings (§6), checked once a second: a Wheat farm
 * when every farm place is filled and grain plus bread plus apples fell over the last
 * second, a House when population ≥ housing − 2, a Woodcutter's camp when
 * every camp place is filled and wood is under 30% of its cap. In that order,
 * at most one site of each in the queue, and only while the queue has room;
 * each joins the back of the queue.
 */
export function peopleBuild(realm: Realm): Realm {
  let next = realm;
  for (const c of BASIC) {
    if (next.queue.length >= QUEUE_MAX || queued(next, c) > 0 || !basicNeeded(next, c)) continue;
    next = addSite(next, c, 1, { by: 'people', ...NO_PETITION }, (label) => ({
      kind: 'buildings',
      text: `People plan ${label}.`,
    }));
  }
  return next;
}

/**
 * Cancels queue order `index` (§6), written to the Chronicle as a command (§13), and gives back what work on it had taken;
 * any refund past a store's cap is lost. Cancelling a level also cancels every higher
 * level of the same building queued after it. Cancelling a granted petition's
 * site counts as refusing it (§6): the grant's mood lift is taken back and the
 * refusal's drop and cool-off apply. Nothing changes if there is no such order or the realm has fallen.
 */
export function cancelOrder(realm: Realm, index: number): Realm {
  const target = realm.queue[index];
  if (isFallen(realm) || !Number.isInteger(index) || !target) return realm;
  const c = target.building;
  const cascade = CONSTRUCTION_INFO[c].levelled;
  const gone = (o: Order, i: number) => i === index || (cascade && i > index && o.building === c);
  let next: Realm = { ...realm, queue: realm.queue.filter((o, i) => !gone(o, i)) };
  // The k-th queued order of c makes built + k.
  let n = built(realm, c);
  realm.queue.forEach((o, i) => {
    if (o.building === c) n += o.count;
    if (!gone(o, i)) return;
    const stores = { ...next.stores };
    // A site not yet started has taken nothing.
    if (o.started) for (const k of RESOURCES) stores[k] = addStore(next, k, o.cost[k] ?? 0);
    const label = orderLabel(c, n, o.count);
    next = chronicle({ ...next, stores }, 'commands', `Cancelled ${label}.`);
    // Cancelling a granted petition's site counts as refusing it (§6, §8).
    if (o.by === 'petition') {
      next = refuseCost(next, c, o.share, o.lift);
      const { name } = CONSTRUCTION_INFO[c];
      next = chronicle(
        next,
        'petitions',
        `The ${name} petition counts as refused: its site was cancelled.`,
      );
    }
  });
  return next;
}

/**
 * Build work done per second (§6): one per builder in a builder place, 50% more for a
 * builder with a tool (§5), × (1 − s) while starving (§4), × the mood work speed (§7). Builder places
 * shrink as people leave, so builders past them add nothing until the next
 * re-sort.
 */
export function buildRate(realm: Realm): number {
  const builders = Math.min(realm.jobs.builder, places(realm, 'builder'));
  const work = strength(builders, equippedFor(realm.stores.tools, realm.jobs, 'builder'));
  return work * (1 - shortfall(realm)) * workSpeed(realm);
}

/**
 * How long `work` builder-seconds take (§6, §14): the crew the sort would give the builders while a site is worked
 * (§4: every builder place, once food has its people, however the people are employed now) at the current tool, hunger and mood factors. `seconds` is null
 * with no crew or no speed.
 */
export function buildTime(
  realm: Realm,
  work: number,
): { builders: number; seconds: number | null } {
  const sorted = sortJobs(realm, true);
  const builders = sorted.jobs.builder;
  const rate = buildRate(sorted);
  return { builders, seconds: rate > 0 ? work / rate : null };
}

/**
 * Seconds until each queued site is done at the current build rate, counting
 * the sites worked before it: the site being worked first, then the rest in
 * queue order. A site waiting for its cost has no time and holds up no one
 * (§6). Null while no work is being done.
 */
export function timeLeft(realm: Realm): (number | null)[] | null {
  const rate = buildRate(realm);
  if (!(rate > 0)) return null;
  const first = activeSite(realm);
  const rest = realm.queue.map((_, i) => i).filter((i) => i !== first);
  const left: (number | null)[] = [];
  let ahead = 0;
  for (const i of first >= 0 ? [first, ...rest] : rest) {
    const o = realm.queue[i]!;
    left[i] = o.started || canAfford(realm, o.cost) ? (ahead += o.work - o.done) / rate : null;
  }
  return left;
}

/** The level or count site `index` reaches: what stands plus the sites of its kind up to it. */
function siteN(realm: Realm, index: number): number {
  const c = realm.queue[index]!.building;
  let n = built(realm, c);
  for (let i = 0; i <= index; i++) if (realm.queue[i]!.building === c) n += realm.queue[i]!.count;
  return n;
}

/** "the House", "3 Houses" or "Storehouse level 2" for site `index`. */
function siteLabel(realm: Realm, index: number, article = 'a '): string {
  const o = realm.queue[index]!;
  return orderLabel(o.building, siteN(realm, index), o.count, article);
}

/**
 * True when site `index` can start now (§6): not started, its cost in store,
 * and for a level, no lower level of it still ahead in the queue.
 */
export function canStart(realm: Realm, index: number): boolean {
  const o = realm.queue[index];
  if (!o || o.started || !canAfford(realm, o.cost)) return false;
  return (
    !CONSTRUCTION_INFO[o.building].levelled || siteN(realm, index) === built(realm, o.building) + 1
  );
}

/** The site being worked (§6): one already started, or else the first that can start; -1 for none. */
export function activeSite(realm: Realm): number {
  const started = realm.queue.findIndex((o) => o.started);
  return started >= 0 ? started : realm.queue.findIndex((_, i) => canStart(realm, i));
}

/** The first good `cost` lacks: "wood: 42 / 60"; null when the stores cover it. */
function lacking(realm: Realm, cost: Cost): string | null {
  const k = RESOURCES.find((r) => realm.stores[r] < (cost[r] ?? 0));
  return k === undefined
    ? null
    : `${k}: ${amount(Math.floor(realm.stores[k]))} / ${amount(cost[k]!)}`;
}

/**
 * The first site waits while its cost can't be paid (§6): the Chronicle says
 * so once ("The Mill waits for wood: 42 / 60."), checked once a second.
 */
export function siteWaits(realm: Realm): Realm {
  const first = realm.queue[0];
  if (!first || first.started || first.waiting) return realm;
  const short = lacking(realm, first.cost);
  if (short === null) return realm;
  const label = siteLabel(realm, 0, 'The ');
  const verb = first.count > 1 ? 'wait' : 'waits';
  const queue = [{ ...first, waiting: true }, ...realm.queue.slice(1)];
  return chronicle({ ...realm, queue }, 'buildings', `${label} ${verb} for ${short}.`);
}

/** One queue row for the build panel (§6). */
export interface OrderView {
  /** "House", "3 Houses" or "Storehouse level 2". */
  label: string;
  /** Who asked for it (§6): the lord's command, a granted petition or the people. */
  by: Requester;
  done: number;
  work: number;
  /** Seconds until done at the current build rate, counting the sites ahead; null with no builders. */
  secondsLeft: number | null;
  /** The good it waits for before work can start, "wood: 12 / 25"; null once started or paid for. */
  waitsFor: string | null;
}

/** The queue as the build panel shows it: each site with its progress and time left (§6). */
export function queueView(realm: Realm): OrderView[] {
  const left = timeLeft(realm);
  return realm.queue.map((o, i) => ({
    label: siteLabel(realm, i, ''),
    by: o.by,
    done: o.done,
    work: o.work,
    secondsLeft: left?.[i] ?? null,
    waitsFor: o.started ? null : lacking(realm, o.cost),
  }));
}

/** Takes site `index`'s cost and starts work on it, written to the Chronicle (§6). */
function startSite(realm: Realm, index: number): Realm {
  const label = siteLabel(realm, index);
  const queue = realm.queue.map((o, i) =>
    i === index ? { ...o, started: true, waiting: false } : o,
  );
  return chronicle(
    { ...pay(realm, realm.queue[index]!.cost), queue },
    'buildings',
    `Work starts on ${label}.`,
  );
}

/** Finishes site `index`: the building takes effect and is written to the Chronicle (§6). */
function finishSite(realm: Realm, index: number): Realm {
  const { building: c, count } = realm.queue[index]!;
  const n = built(realm, c) + count;
  const queue = realm.queue.filter((_, i) => i !== index);
  if (c === 'storehouse')
    return chronicle(
      { ...realm, queue, storehouse: n },
      'buildings',
      `Raised the Storehouse to level ${n}.`,
    );
  if (c === 'wall')
    return chronicle({ ...realm, queue, wall: n }, 'buildings', `Raised the Wall to level ${n}.`);
  const next = { ...realm, queue, buildings: { ...realm.buildings, [c]: n } };
  const { name, levelled } = CONSTRUCTION_INFO[c];
  // The first Bakery, Chapel, Market, Quarry, Apple orchard, Hop farm, Horse pasture, Stable and Brewery are turning points (§13).
  const text =
    (n === count ? FIRST_LINE[c] : undefined) ??
    (levelled ? `Raised ${name} to level ${n}.` : `Built ${orderLabel(c, n, count)}.`);
  return chronicle(next, 'buildings', text);
}

/**
 * Puts `work` builder-seconds into the queue (§6), one site at a time: the
 * site already started, or else the first whose cost is in store, which takes
 * its cost as work starts. What is left once a site is done carries on to the
 * next site that can start. With no site that can start, the work is lost.
 */
export function construct(realm: Realm, work: number): Realm {
  let next = realm;
  while (work > 0) {
    const i = activeSite(next);
    if (i < 0) break;
    if (!next.queue[i]!.started) next = startSite(next, i);
    const site = next.queue[i]!;
    const need = site.work - site.done;
    // The epsilon keeps float noise in summed steps from leaving a sliver of work.
    if (work >= need - 1e-9) {
      next = finishSite(next, i);
      work -= need;
    } else {
      const queue = next.queue.map((o, j) => (j === i ? { ...o, done: o.done + work } : o));
      next = { ...next, queue };
      work = 0;
    }
  }
  return next;
}

/** Housing (§5): 5 per House, and 10 for each rival conquered (§23). */
export function housingCap(realm: Realm): number {
  return realm.buildings.house * PEOPLE.houseHousing + realm.conquests * PEOPLE.landHousing;
}

/** The Chronicle line for the first of a building (§13): bread is the best food, a Chapel lifts mood, a Market brings gold and starts the upkeep, a Quarry digs the Wall's stone, an Apple orchard picks a second food, a Hop farm grows hops, a Horse pasture raises horses, a Stable lets the Barracks train cavalry and a Brewery turns hops into ale. */
const FIRST_LINE: Partial<Record<Construction, string>> = {
  bakery: 'The first Bakery opens: bakers turn flour into bread, the best food.',
  chapel: 'The first Chapel opens: the people gather there, and the realm is the happier for it.',
  market: 'The first Market opens: traders pay a tax in gold, and the soldiers must now be paid.',
  quarry: 'The first Quarry opens: quarrymen dig stone, and the Wall is built of it.',
  orchard:
    'The first Apple orchard opens: orchardists pick apples, a second food, and a varied table lifts the mood.',
  hopFarm: 'The first Hop farm opens: hoppers grow hops, which the Brewery brews into ale.',
  horsePasture: 'The first Horse pasture opens: herders raise horses, which the cavalry ride.',
  stable: 'The first Stable opens: the Barracks can now train cavalry from a horse and a sword.',
  brewery: 'The first Brewery opens: brewers turn hops into ale, and the Taverns serve it.',
};

/** The job each workplace employs (§5); Houses and the Storehouse employ no one. */
const WORKPLACE_JOB: Partial<Record<Construction, Job>> = {
  wheatFarm: 'farmer',
  orchard: 'orchardist',
  hopFarm: 'hopper',
  horsePasture: 'herder',
  camp: 'woodcutter',
  mill: 'miller',
  bakery: 'baker',
  mine: 'miner',
  quarry: 'quarryman',
  brewery: 'brewer',
  blacksmith: 'smith',
  tavern: 'keeper',
  fletcher: 'fletcher',
  armory: 'armourer',
};

/**
 * What a building gives or employs, for its row in the Buildings tile (§14): "Room for 15 people",
 * "6 of 6 farmers", "Raises every store's cap".
 */
export function buildingDetail(realm: Realm, c: Construction): string {
  if (c === 'house') return `Room for ${housingCap(realm)} people`;
  if (c === 'storehouse') return "Raises every store's cap";
  if (c === 'market') return `+${realm.buildings.market * MARKET.gold} gold/s`;
  if (c === 'well' && realm.buildings.well === 0) return 'No Well: fires take their full toll';
  if (c === 'well') return `Fire toll -${realm.buildings.well}, halves plague and drought`;
  if (c === 'chapel') return `Mood for ${realm.buildings.chapel * CHAPEL.covers} people`;
  if (c === 'wall') return `+${wallPercent(realm.wall)}% defence`;
  if (c === 'stable') return 'Trains cavalry';
  // Each Barracks trains one recruit at a time (§21).
  if (c === 'barracks') {
    const n = realm.buildings.barracks;
    return `${Math.min(n, realm.training.length)} of ${n} training`;
  }
  const job = WORKPLACE_JOB[c]!;
  const n = places(realm, job);
  return `${realm.jobs[job]} of ${n} ${JOB_WORDS[job][n === 1 ? 0 : 1]}`;
}
