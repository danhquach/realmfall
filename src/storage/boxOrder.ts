import {
  defaultOrder,
  isDefaultOrder,
  parseOrder,
  serializeOrder,
  type BoxOrder,
} from '../ui/boxOrder.ts';
import { browserStorage, type KeyValueStore } from './autosave.ts';

/**
 * Where the stores bar's box order lives (docs/design.md §14): a UI setting of its own, not part of the
 * save, so a new game leaves it alone.
 */
export const BOX_ORDER_KEY = 'realmfall.boxOrder';

/** The saved order, checked against the boxes that exist; the default when none, bad, or storage is blocked. */
export function loadBoxOrder(store: KeyValueStore = browserStorage): BoxOrder {
  try {
    return parseOrder(store.getItem(BOX_ORDER_KEY));
  } catch {
    return defaultOrder();
  }
}

/** Saves `order`; the default order is not stored at all. A full or blocked storage is ignored. */
export function saveBoxOrder(order: BoxOrder, store: KeyValueStore = browserStorage): void {
  try {
    if (isDefaultOrder(order)) store.removeItem(BOX_ORDER_KEY);
    else store.setItem(BOX_ORDER_KEY, serializeOrder(order));
  } catch {
    // The order is kept for this visit only.
  }
}
