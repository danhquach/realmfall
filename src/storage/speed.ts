import { DEFAULT_SPEED, parseSpeed, type Speed } from '../core/speed.ts';
import { browserStorage, type KeyValueStore } from './autosave.ts';
import { loadPref, savePref } from './prefs.ts';

/**
 * Where the chosen game speed lives (docs/design.md §11, §14): a UI setting of its own, not part of
 * the save, so a new game and the save version leave it alone.
 */
export const SPEED_KEY = 'realmfall.speed';

/** The saved speed, checked against the allow-list; 1× when none, bad, or storage is blocked. */
export function loadSpeed(store: KeyValueStore = browserStorage): Speed {
  return loadPref(SPEED_KEY, parseSpeed, store);
}

/** Saves `speed`; the default is not stored at all. A full or blocked storage is ignored. */
export function saveSpeed(speed: Speed, store: KeyValueStore = browserStorage): void {
  try {
    if (speed === DEFAULT_SPEED) store.removeItem(SPEED_KEY);
    else savePref(SPEED_KEY, String(speed), store);
  } catch {
    // The speed is kept for this visit only.
  }
}
