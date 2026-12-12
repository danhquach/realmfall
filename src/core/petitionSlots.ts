/** Where open petitions and event cards sit among the cards of the Petitions tile (docs/design.md §8, §12, §14). */
import type { Construction } from './model.ts';

/**
 * The cards, a group (one building category) after another in category order: per group, the
 * building each card shows (null for a free or closed card), and how many of its cards are on show.
 */
export interface PetitionSlots<T extends string = Construction> {
  slots: (T | null)[][];
  shown: number[];
  /** When (ms) a petition first had to wait for the pointer to leave, or null while none waits. */
  waitingSince: number | null;
}

/** The longest a petition waits for the pointer to leave before it is seated anyway (ms). */
export const DEFER_MAX_MS = 2000;

/** No building on any card, nothing on show, for `groups` groups of the given sizes. */
export function emptySlots<T extends string = Construction>(
  sizes: readonly number[],
): PetitionSlots<T> {
  return {
    slots: sizes.map((n) => Array<T | null>(n).fill(null)),
    shown: sizes.map(() => 0),
    waitingSince: null,
  };
}

/**
 * Seats the `open` entries on the cards (§14): petitions, and event cards (§12) as one more group
 * after them. A card keeps its entry until it closes, and a new entry takes the first free card of its group (`groupOf`), so a Grant or Refuse button never
 * swaps entries under the pointer. A closed card in front of an open one keeps its place, empty.
 *
 * While the player points at or is focused in the list (`settle` false) nothing on show may move:
 * a petition that would show a card in a group in front of a group with cards on show waits, and
 * no card leaves the show. Once the player leaves (`settle` true) the gaps close up and the waiting
 * petitions are seated. A petition never waits longer than DEFER_MAX_MS (`now`, in ms): a touch
 * screen keeps :hover after a tap, so it is seated then, though the gaps stay open until `settle`.
 * Returns new state; `prev` is not changed.
 */
export function slotPetitions<T extends string = Construction>(
  prev: PetitionSlots<T>,
  open: readonly T[],
  groupOf: (c: T) => number,
  settle: boolean,
  now = 0,
): PetitionSlots<T> {
  const overdue = prev.waitingSince !== null && now - prev.waitingSince >= DEFER_MAX_MS;
  let waiting = false;
  const slots = prev.slots.map((g) => g.map((c) => (c !== null && open.includes(c) ? c : null)));
  const shown = [...prev.shown];
  slots.forEach((cards, g) => {
    const laterShown = prev.shown.slice(g + 1).some((n) => n > 0);
    for (const c of open) {
      if (groupOf(c) !== g || cards.includes(c)) continue;
      const free = cards.indexOf(null);
      if (free < 0) continue;
      // Showing a card past the end of what is shown moves every group after this one.
      if (!settle && !overdue && laterShown && free >= prev.shown[g]!) {
        waiting = true;
        continue;
      }
      cards[free] = c;
    }
    if (settle) {
      const seated = cards.filter((c) => c !== null);
      cards.fill(null);
      seated.forEach((c, i) => (cards[i] = c));
    }
    const end = cards.findLastIndex((c) => c !== null) + 1;
    shown[g] = settle ? end : Math.max(prev.shown[g]!, end);
  });
  return { slots, shown, waitingSince: waiting ? (prev.waitingSince ?? now) : null };
}
