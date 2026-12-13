import { browserStorage, type KeyValueStore } from '../storage/autosave.ts';
import { loadPref, savePref } from '../storage/prefs.ts';

/** Every tile that can collapse (docs/design.md §14), in reading order. */
export const TILE_IDS = [
  'petitions',
  'buildings',
  'rivals',
  'people',
  'goals',
  'army',
  'queue',
  'chronicle',
] as const;

export type TileId = (typeof TILE_IDS)[number];

/** Which tiles are collapsed. */
export type TileState = Record<TileId, boolean>;

/** Where the collapsed tiles are saved: a UI preference, not part of the game save. */
export const TILE_PREF_KEY = 'realmfall.tiles';

/** Every tile starts open except Goals, which starts folded to its "Next:" line (§14). */
export function defaultTileState(): TileState {
  return {
    petitions: false,
    buildings: false,
    rivals: false,
    people: false,
    goals: true,
    army: false,
    queue: false,
    chronicle: false,
  };
}

/**
 * The saved state from raw localStorage text, which is untrusted. Only the keys in TILE_IDS are
 * read, each only when it is a boolean; everything else (unknown or prototype keys, other types,
 * arrays, non-JSON, null) is ignored and the tile keeps its default. The ids are looked up by
 * name, so the parsed object's own keys are never copied or iterated.
 */
export function parseTileState(raw: string | null): TileState {
  const state = defaultTileState();
  if (typeof raw !== 'string') return state;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return state;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return state;
  for (const id of TILE_IDS) {
    if (!Object.hasOwn(data, id)) continue;
    const value = (data as Record<string, unknown>)[id];
    if (typeof value === 'boolean') state[id] = value;
  }
  return state;
}

/** The text to save for `state`. */
export function serializeTileState(state: TileState): string {
  return JSON.stringify(Object.fromEntries(TILE_IDS.map((id) => [id, state[id]])));
}

/** What a tile's toggle shows for its state: the `aria-expanded` value and the mark (§14). */
export function toggleView(collapsed: boolean): {
  ariaExpanded: 'true' | 'false';
  mark: '+' | '−';
} {
  return { ariaExpanded: collapsed ? 'false' : 'true', mark: collapsed ? '+' : '−' };
}

/** `state` with tile `id` set to `collapsed`; the other tiles keep what `state` has. */
export function withTile(state: TileState, id: TileId, collapsed: boolean): TileState {
  return { ...state, [id]: collapsed };
}

/**
 * A press on tile `id`'s toggle, which shows `shownCollapsed` in this tab: the tile flips what this
 * tab shows, and the saved state is read again for every other tile, so a change another tab made to
 * them is kept; what is read is untrusted and goes through parseTileState, so only TILE_IDS booleans
 * are written back. Returns the tile's new state.
 */
export function pressTile(
  id: TileId,
  shownCollapsed: boolean,
  store: KeyValueStore = browserStorage,
): boolean {
  const next = !shownCollapsed;
  const saved = loadPref(TILE_PREF_KEY, parseTileState, store);
  savePref(TILE_PREF_KEY, serializeTileState(withTile(saved, id, next)), store);
  return next;
}

/** The Petitions tile's note in its collapsed heading: how many entries wait; empty with none (§14). */
export function openAttention(open: number): string {
  return open > 0 ? ` · ${open} open` : '';
}

/** The Army tile's note in its collapsed heading: seconds until an announced invasion; empty with none (§14). */
export function invasionAttention(secondsLeft: number | null): string {
  return secondsLeft === null ? '' : ` · invasion in ${secondsLeft} s`;
}

/** The People tile's note in its collapsed heading: the sick while a plague runs; empty with none (§14). */
export function plagueAttention(sick: number): string {
  return sick > 0 ? ` · plague, ${sick} sick` : '';
}

/** The Goals tile's note in its collapsed heading: its "Next:" line (§14). */
export function goalAttention(next: string): string {
  return ` · ${next}`;
}
