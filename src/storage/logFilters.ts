import type { ChronicleKind } from '../core/realm.ts';
import { browserStorage, type KeyValueStore } from './autosave.ts';
import { loadPref, savePref } from './prefs.ts';

/**
 * The Log's toggles (docs/design.md §13, §14): Event cards, then one per kind of line, in the order
 * the player sees them. They are a UI setting of their own, not part of the save, so a new game and
 * the save version leave them alone.
 */
export const LOG_TOGGLES = [
  'cards',
  'petitions',
  'commands',
  'buildings',
  'events',
  'army',
  'away',
  'realm',
] as const satisfies readonly ('cards' | ChronicleKind)[];

export type LogToggle = (typeof LOG_TOGGLES)[number];

/** Which toggles are on: a view setting only, never touching the lines. */
export type LogFilters = Record<LogToggle, boolean>;

/** Where the toggles are saved. */
export const LOG_FILTER_KEY = 'realmfall.log';

/** Everything on. */
export function defaultLogFilters(): LogFilters {
  return Object.fromEntries(LOG_TOGGLES.map((t) => [t, true])) as LogFilters;
}

/**
 * The saved toggles from raw localStorage text, which is untrusted. Only the names in LOG_TOGGLES
 * are read, each only when it is a boolean; everything else (unknown or prototype keys, other
 * types, arrays, non-JSON, null) is ignored and the toggle stays on. The names are looked up one by
 * one, so the parsed object's own keys are never copied or iterated.
 */
export function parseLogFilters(raw: string | null): LogFilters {
  const filters = defaultLogFilters();
  if (typeof raw !== 'string') return filters;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return filters;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return filters;
  for (const toggle of LOG_TOGGLES) {
    if (!Object.hasOwn(data, toggle)) continue;
    const value = (data as Record<string, unknown>)[toggle];
    if (typeof value === 'boolean') filters[toggle] = value;
  }
  return filters;
}

/** The text to save for `filters`. */
export function serializeLogFilters(filters: LogFilters): string {
  return JSON.stringify(Object.fromEntries(LOG_TOGGLES.map((t) => [t, filters[t]])));
}

/** The saved toggles, checked against the allow-list; all on when none, bad, or storage is blocked. */
export function loadLogFilters(store: KeyValueStore = browserStorage): LogFilters {
  return loadPref(LOG_FILTER_KEY, parseLogFilters, store);
}

/** Saves `filters`; a full or blocked storage is ignored (they are kept for this visit only). */
export function saveLogFilters(filters: LogFilters, store: KeyValueStore = browserStorage): void {
  savePref(LOG_FILTER_KEY, serializeLogFilters(filters), store);
}
