import { browserStorage, type KeyValueStore } from './autosave.ts';

/**
 * UI preferences (docs/design.md §14) live in localStorage under a key each, apart from the game
 * save, so changing one never touches the save. Whatever is read back is untrusted: a `parse`
 * function (pure, allow-listing) turns the raw text into a value and must cope with anything.
 */

/** The most text a preference may hold; longer values are ignored before they are parsed. */
export const PREF_MAX_CHARS = 2048;

/**
 * The raw text of a preference as `parse` gets it: null when there is none, it is longer than
 * PREF_MAX_CHARS, or storage is blocked.
 */
export function readPref(key: string, store: KeyValueStore = browserStorage): string | null {
  try {
    const raw = store.getItem(key);
    return typeof raw === 'string' && raw.length <= PREF_MAX_CHARS ? raw : null;
  } catch {
    return null;
  }
}

/** Loads a preference, validated by `parse`; `parse(null)` gives the default. */
export function loadPref<T>(
  key: string,
  parse: (raw: string | null) => T,
  store: KeyValueStore = browserStorage,
): T {
  return parse(readPref(key, store));
}

/** Saves a preference; a full or blocked storage is ignored. */
export function savePref(key: string, value: string, store: KeyValueStore = browserStorage): void {
  try {
    if (value.length <= PREF_MAX_CHARS) store.setItem(key, value);
  } catch {
    // Quota exceeded or storage disabled.
  }
}
