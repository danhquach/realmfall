import type { HeaderLine } from '../core/model.ts';
import { el, setText } from './dom.ts';
import {
  RESET_TEXT,
  boxName,
  defaultOrder,
  isDefaultOrder,
  lineOf,
  moveBox,
  moveText,
  placeBox,
  type BoxId,
  type BoxOrder,
} from './boxOrder.ts';
import {
  blockedText,
  finishPlan,
  keyAction,
  moveDecision,
  nextAnnouncement,
} from './boxGesture.ts';

/** How long a finger rests on a box before it picks the box up (a long press), in ms. */
export const LONG_PRESS_MS = 400;
const KEYS = 'Alt+ArrowLeft Alt+ArrowRight';

export interface BoxOrderDeps {
  lists: Record<HeaderLine, HTMLElement>;
  boxes: Map<BoxId, HTMLElement>;
  /** Where the Reset order button goes. */
  tools: HTMLElement;
  /** Where the screen-reader announcements go. */
  live: HTMLElement;
  /** The order saved last time, already checked (storage/boxOrder.ts). */
  initial: BoxOrder;
  save: (order: BoxOrder) => void;
  /** Whether the player can see and focus a box now: shown, and not cut off the bottom of a closed phone bar. */
  reachable: (id: BoxId) => boolean;
  /** People and Mood have their own cells on a phone, so they can't be moved there. */
  pinned: (id: BoxId) => boolean;
  /** Whether a control is cut off the bottom of the closed phone bar. */
  clipped: (el: HTMLElement) => boolean;
}

/**
 * Lets the player order the stores bar's boxes (docs/design.md §14): drag with a mouse, a pen or a long
 * press, Alt+Left and Alt+Right from the keyboard (announced in a live region), and a Reset order button
 * that shows while the order isn't the default. Boxes only move when the player moves them. Returns a
 * function to call after each redraw, which keeps one box in the tab order.
 */
export function mountBoxOrder(deps: BoxOrderDeps): () => void {
  const { lists, boxes, live, pinned, reachable, clipped } = deps;
  let order = deps.initial;
  const ids = [...boxes.keys()];
  const shown = (id: BoxId) => boxes.get(id)?.dataset.shown !== 'false';

  let said = '';
  const announce = (text: string) => {
    said = nextAnnouncement(text, said);
    setText(live, said);
  };
  const hint = el('p', 'visually-hidden', 'Alt+Left or Alt+Right moves this box');
  hint.id = 'box-order-hint';
  live.after(hint);

  /**
   * Puts the boxes in `order` in the page, touching the DOM only where it differs. The `held` box (the one
   * being dragged or moved by key) is never moved itself, only the boxes around it, so its pointer or focus
   * stays on the node.
   */
  function apply(held?: BoxId): void {
    for (const line of Object.keys(lists) as HeaderLine[]) {
      const list = lists[line];
      const els = order[line].map((id) => boxes.get(id)!);
      const at = Math.max(0, held ? order[line].indexOf(held) : 0);
      let next: Element = els[at]!;
      for (let i = at - 1; i >= 0; i--) {
        if (els[i]!.nextSibling !== next) list.insertBefore(els[i]!, next);
        next = els[i]!;
      }
      let prev: Element = els[at]!;
      for (let i = at + 1; i < els.length; i++) {
        if (prev.nextSibling !== els[i]) list.insertBefore(els[i]!, prev.nextSibling);
        prev = els[i]!;
      }
    }
    reset.hidden = isDefaultOrder(order);
  }

  function commit(next: BoxOrder, held?: BoxId): void {
    order = next;
    apply(held);
    deps.save(order);
  }

  const reset = el('button', 'reset-order', 'Reset order');
  reset.type = 'button';
  reset.title = 'Put the stores bar boxes back in their default order';
  reset.addEventListener('click', () => {
    commit(defaultOrder());
    announce(RESET_TEXT);
    boxes.get(stop)?.focus({ preventScroll: true });
  });
  deps.tools.append(reset);

  // One box is in the tab order; the arrow keys move focus between boxes of a line.
  let stop: BoxId = order.kingdom[0]!;
  function syncStop(): void {
    if (!reachable(stop)) stop = ids.find(reachable) ?? stop;
    for (const [id, li] of boxes) {
      const want = id === stop ? '0' : '-1';
      if (li.getAttribute('tabindex') !== want) li.setAttribute('tabindex', want);
      // A box that can't move (People and Mood on a phone) has no hint and no grab cursor.
      const movable = !pinned(id);
      if ((li.dataset.pinned === 'true') === movable) {
        if (movable) delete li.dataset.pinned;
        else li.dataset.pinned = 'true';
      }
      if (movable) {
        if (li.getAttribute('aria-describedby') !== hint.id)
          li.setAttribute('aria-describedby', hint.id);
        if (!li.hasAttribute('aria-keyshortcuts')) li.setAttribute('aria-keyshortcuts', KEYS);
      } else {
        li.removeAttribute('aria-describedby');
        li.removeAttribute('aria-keyshortcuts');
      }
    }
    // Reset order is not focusable while it is cut off the closed phone bar.
    const hide = !reset.hidden && clipped(reset);
    if (reset.inert !== hide) reset.inert = hide;
  }

  let drag: {
    id: BoxId;
    pointer: number;
    x: number;
    y: number;
    /** A mouse picks a box up by moving; a finger or a pen by a long press. */
    mouse: boolean;
    /** Whether the pointer is captured once the box is picked up (a finger already is). */
    capture: boolean;
    active: boolean;
    timer: number;
    before: BoxOrder;
  } | null = null;

  function begin(): void {
    if (!drag || drag.active) return;
    drag.active = true;
    const li = boxes.get(drag.id)!;
    li.classList.add('dragging');
    // A mouse or pen keeps its events when it leaves the box, and tells us when it loses them. The held box
    // is never moved in the list, so the capture stays.
    if (drag.capture) {
      try {
        li.setPointerCapture(drag.pointer);
      } catch {
        // The pointer is already gone; the lost-pointer cancel below ends the drag.
      }
    }
    stop = drag.id;
    syncStop();
    announce(`Picked up ${li.dataset.name ?? ''}. Move over another box to reorder.`);
  }

  const cancelDrag = () => finish(false);
  const onHidden = () => {
    if (document.hidden) finish(false);
  };

  function finish(keep: boolean): void {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearTimeout(d.timer);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onCancel);
    removeEventListener('blur', cancelDrag);
    document.removeEventListener('visibilitychange', onHidden);
    const li = boxes.get(d.id)!;
    li.removeEventListener('lostpointercapture', cancelDrag);
    li.classList.remove('dragging');
    const plan = finishPlan(d.active, keep, d.before, order);
    if (plan.restore) {
      order = plan.restore;
      apply();
    }
    if (plan.save) deps.save(order);
    if (plan.kind === 'drop') announce(moveText(order, d.id, shown));
    else if (plan.kind === 'cancel') announce('Move cancelled.');
  }

  function onMove(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointer) return;
    const decision = moveDecision(drag, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    if (decision === 'cancel') return finish(false);
    if (decision === 'begin') begin();
    else if (decision === 'wait') return;
    if (!drag?.active) return;
    e.preventDefault();
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('li.box');
    const targetId = over?.dataset.id as BoxId | undefined;
    if (!over || !targetId || targetId === drag.id || !boxes.has(targetId)) return;
    // Another line, or a box that keeps its cell on a phone: not a place to drop.
    if (lineOf(targetId) !== lineOf(drag.id) || pinned(targetId)) return;
    const line = order[lineOf(drag.id)];
    const from = line.indexOf(drag.id);
    const to = line.indexOf(targetId);
    // Past the middle of the box it passes, so a wide box under the pointer can't swap back and forth.
    const rect = over.getBoundingClientRect();
    const mid = rect.left + rect.width / 2;
    if (to > from ? e.clientX < mid : e.clientX > mid) return;
    order = placeBox(order, drag.id, to);
    apply(drag.id);
  }
  const onUp = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointer) finish(true);
  };
  const onCancel = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointer) finish(false);
  };

  for (const [id, li] of boxes) {
    li.dataset.id = id;
    li.dataset.name = boxName(id);
    li.setAttribute('aria-keyshortcuts', KEYS);

    li.addEventListener('pointerdown', (e) => {
      if (drag || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || pinned(id))
        return;
      // A pen is a long press like a finger: its vertical drag would pan the page (touch-action: pan-y).
      const mouse = e.pointerType === 'mouse';
      drag = {
        id,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        mouse,
        capture: e.pointerType !== 'touch',
        active: false,
        timer: mouse ? 0 : window.setTimeout(begin, LONG_PRESS_MS),
        before: order,
      };
      addEventListener('pointermove', onMove);
      addEventListener('pointerup', onUp);
      addEventListener('pointercancel', onCancel);
      addEventListener('blur', cancelDrag);
      document.addEventListener('visibilitychange', onHidden);
      li.addEventListener('lostpointercapture', cancelDrag);
    });
    // A drag must not scroll the page; once a finger has picked a box up its moves are ours.
    li.addEventListener(
      'touchmove',
      (e) => {
        if (drag?.active && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    // A long press raises the context menu on some touch screens; not while picking a box up.
    li.addEventListener('contextmenu', (e) => {
      if (drag) e.preventDefault();
    });
    li.addEventListener('focus', () => {
      stop = id;
      syncStop();
    });

    li.addEventListener('keydown', (e) => {
      const action = keyAction(e, drag !== null);
      if (action.kind === 'none') return;
      if (action.kind === 'cancel-drag') return finish(false);
      e.preventDefault();
      if (action.kind === 'walk') {
        // Plain arrows walk the boxes in view on the line.
        const line = order[lineOf(id)].filter(reachable);
        const to = line[line.indexOf(id) + action.step];
        if (to) boxes.get(to)?.focus({ preventScroll: true });
        return;
      }
      const next = pinned(id)
        ? order
        : moveBox(order, id, action.step, (other) => reachable(other) && !pinned(other));
      if (next === order) {
        announce(blockedText(order, id, action.step, { shown, pinned }));
        return;
      }
      commit(next, id);
      announce(moveText(order, id, shown));
    });
  }

  apply();
  syncStop();
  return syncStop;
}
