import {
  boxName,
  edgeText,
  lineOf,
  serializeOrder,
  type BoxId,
  type BoxOrder,
} from './boxOrder.ts';

/**
 * The decisions behind dragging and keying the stores bar's boxes (docs/design.md §14), as pure functions
 * so they can be tested without a page. boxDrag.ts only wires them to events.
 */

/** How far a mouse moves before a press becomes a drag, and how far a finger may drift during a long press, in px. */
export const MOUSE_SLOP = 4;
export const TOUCH_SLOP = 10;

/** What a pointer move means: nothing yet, pick the box up, give up (a finger that scrolls), or drag. */
export type MoveDecision = 'wait' | 'begin' | 'cancel' | 'drag';

export function moveDecision(g: { mouse: boolean; active: boolean }, dist: number): MoveDecision {
  if (g.active) return 'drag';
  if (g.mouse) return dist > MOUSE_SLOP ? 'begin' : 'wait';
  return dist > TOUCH_SLOP ? 'cancel' : 'wait';
}

/** What ending a drag does: nothing, a drop that changed the order, or a cancel that puts the old order back. */
export interface FinishPlan {
  kind: 'none' | 'drop' | 'cancel';
  /** The order to put back (a cancel that had moved something); null when nothing was moved. */
  restore: BoxOrder | null;
  /** Save the order and announce the new place: only when the drop changed it. */
  save: boolean;
}

/**
 * `keep` is a release on the page; a cancel is Escape, a lost pointer (released outside the window, the
 * browser taking the touch), the window losing focus or the tab being hidden. A press that never became
 * a drag, or a drop that left the order as it was, does nothing at all: no save, no announcement.
 */
export function finishPlan(
  active: boolean,
  keep: boolean,
  before: BoxOrder,
  order: BoxOrder,
): FinishPlan {
  if (!active) return { kind: 'none', restore: null, save: false };
  const changed = serializeOrder(before) !== serializeOrder(order);
  if (keep)
    return changed
      ? { kind: 'drop', restore: null, save: true }
      : { kind: 'none', restore: null, save: false };
  return { kind: 'cancel', restore: changed ? before : null, save: false };
}

/** What a key press on a box does. */
export type KeyAction =
  | { kind: 'cancel-drag' }
  | { kind: 'move'; step: -1 | 1 }
  | { kind: 'walk'; step: -1 | 1 }
  | { kind: 'none' };

export function keyAction(
  e: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
  dragging: boolean,
): KeyAction {
  if (e.key === 'Escape' && dragging) return { kind: 'cancel-drag' };
  // While a box is held, the arrows do nothing: a move now would be saved and then undone by a cancel.
  if (dragging || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return { kind: 'none' };
  const step = e.key === 'ArrowLeft' ? -1 : 1;
  if (e.ctrlKey || e.metaKey) return { kind: 'none' };
  if (e.altKey) return e.shiftKey ? { kind: 'none' } : { kind: 'move', step };
  return e.shiftKey ? { kind: 'none' } : { kind: 'walk', step };
}

export const OPEN_BAR_TEXT = 'Open the bar with Show more to move past the boxes cut off.';

/**
 * Why a key press couldn't move `id` (§14): it keeps its cell on a phone; it is really at the end of its
 * line; boxes that keep their cell on a phone follow it; or the boxes that follow are only cut off the
 * closed phone bar. "Already first/last" is said only for a real end.
 */
export function blockedText(
  order: BoxOrder,
  id: BoxId,
  step: -1 | 1,
  o: { shown: (id: BoxId) => boolean; pinned: (id: BoxId) => boolean },
): string {
  if (o.pinned(id)) return `${boxName(id)} keeps its place on a phone.`;
  const ids = order[lineOf(id)];
  const beyond = (step < 0 ? ids.slice(0, ids.indexOf(id)) : ids.slice(ids.indexOf(id) + 1)).filter(
    o.shown,
  );
  if (beyond.length === 0) return edgeText(id, step);
  // Boxes that merely lie beyond the closed bar's edge come first: opening the bar is what moves past them.
  if (beyond.some((b) => !o.pinned(b))) return OPEN_BAR_TEXT;
  return `${boxName(id)} can't move past ${beyond.map(boxName).join(' and ')}, which keep their place on a phone.`;
}

const NBSP = String.fromCharCode(160);

/**
 * A live region only speaks when its text changes, so a repeat of the last announcement gets a trailing
 * non-breaking space (and loses it again the time after): each press is spoken.
 */
export function nextAnnouncement(text: string, previous: string): string {
  return text === previous ? text + NBSP : text;
}
