/**
 * The village banner's picture (docs/design.md §15 *Village banner*): which
 * sprite goes on which tile, worked out from the realm and its seed. The UI
 * draws it; the simulation knows nothing of it.
 */
import {
  activeSite,
  BUILDINGS,
  CONSTRUCTION_INFO,
  population,
  type Building,
  type Realm,
} from '../core/realm.ts';
import { createRng } from '../core/rng.ts';
import { TILE, type SpriteName } from './sprites.ts';

export const BANNER = {
  /** Tiles across and down: 20 × 5 tiles, 320 × 80 px. */
  cols: 20,
  rows: 5,
  /** The top 4 rows hold the buildings. */
  buildingRows: 4,
  /** One villager on the road per this many people (any part counts), at most `villagers`. */
  perVillager: 10,
  villagers: 20,
  /** Share of empty building tiles with a tree, placed from the seed. */
  trees: 0.3,
} as const;

/** The banner's size in pixels at × 1. */
export const BANNER_WIDTH = BANNER.cols * TILE;
export const BANNER_HEIGHT = BANNER.rows * TILE;

/** Building tiles: the top 4 rows. */
const SPOTS = BANNER.cols * BANNER.buildingRows;

/** One sprite on one tile. */
export interface Placed {
  x: number;
  y: number;
  sprite: SpriteName;
}

export interface Banner {
  /** Sprites to draw over the ground, back to front. */
  sprites: Placed[];
  /** The last tile's "+N more" when the buildings don't fit; null when they do. */
  more: { x: number; y: number; n: number } | null;
  /** The text the screen reader gets for the picture. */
  description: string;
}

/** How many of building `b` stand, as a whole number (a save can hold any count). */
const count = (realm: Realm, b: Building) => Math.max(0, Math.floor(realm.buildings[b]));

/**
 * The buildings standing, in the order of the building list (§5), the one
 * Storehouse last: the first `SPOTS` of them (no more can be drawn), and how
 * many there are in all. Never one entry per count, so a huge count stays cheap.
 */
function standing(realm: Realm): { first: SpriteName[]; total: number } {
  const first: SpriteName[] = [];
  let total = 1;
  for (const b of BUILDINGS) {
    const n = count(realm, b);
    total += n;
    for (let i = 0; i < n && first.length < SPOTS; i++) first.push(b);
  }
  if (first.length < SPOTS) first.push('storehouse');
  return { first, total };
}

/** The tile of building spot `i`: left to right, row by row. */
const spot = (i: number) => ({ x: i % BANNER.cols, y: Math.floor(i / BANNER.cols) });

/** "3 Houses", "1 Woodcutter's camp". */
function counted(n: number, name: string): string {
  return `${n} ${n === 1 ? name : `${name}s`}`;
}

/** What the banner shows, from the realm alone: the same realm always gives the same banner. */
export function banner(realm: Realm): Banner {
  const buildings = standing(realm);
  const site = activeSite(realm) >= 0;
  const needed = buildings.total + (site ? 1 : 0);
  // Too many: the last tile says "+N more" and the site, if any, takes the one before it.
  const shown = needed > SPOTS ? SPOTS - 1 - (site ? 1 : 0) : buildings.total;
  const sprites: Placed[] = [];
  const used = new Set<number>();
  const put = (i: number, sprite: SpriteName) => {
    used.add(i);
    sprites.push({ ...spot(i), sprite });
  };
  buildings.first.slice(0, shown).forEach((b, i) => put(i, b));
  if (site) put(shown, 'site');
  const more = needed > SPOTS ? { ...spot(SPOTS - 1), n: buildings.total - shown } : null;
  if (more) used.add(SPOTS - 1);

  // Trees on some empty tiles: one roll per tile in a fixed order, so a tree
  // stays where it is as the village grows around it.
  const rng = createRng(realm.seed ^ 0x7e3e5);
  for (let i = 0; i < SPOTS; i++) {
    const tree = rng() < BANNER.trees;
    if (tree && !used.has(i)) sprites.push({ ...spot(i), sprite: 'tree' });
  }

  const people = population(realm);
  const walkers = Math.min(BANNER.villagers, Math.ceil(people / BANNER.perVillager));
  for (let x = 0; x < walkers; x++) sprites.push({ x, y: BANNER.rows - 1, sprite: 'villager' });

  const parts = BUILDINGS.filter((b) => count(realm, b) > 0).map((b) =>
    counted(count(realm, b), CONSTRUCTION_INFO[b].name),
  );
  if (realm.storehouse > 0) parts.push(`Storehouse level ${realm.storehouse}`);
  if (site) parts.push('a site going up');
  parts.push(people === 1 ? '1 person' : `${people} people`);
  return { sprites, more, description: `${realm.name}: ${parts.join(', ')}` };
}

/** The largest whole-number scale at which the banner fits `width` px, at least × 1. */
export function bannerScale(width: number): number {
  return Math.max(1, Math.floor(width / BANNER_WIDTH));
}
