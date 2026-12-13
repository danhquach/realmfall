import { GOOD_LINES, HEADER_LINES, RESOURCES } from '../core/model.ts';
import type { HeaderLine, Resource } from '../core/model.ts';

/**
 * The order of the stores bar's boxes (docs/design.md §14): pure logic, with no DOM and no storage.
 * The player sets it; a box stays on its own line, and the saved order is checked against the boxes
 * that exist before it is used, so no box is ever lost and nothing else gets in.
 */

/** A box on the bar: a good, the realm cluster (the people and the mood in one frame) or the army box. */
export type BoxId = Resource | 'realm' | 'army';

/** The boxes of each line, left to right. */
export type BoxOrder = Record<HeaderLine, BoxId[]>;

/** A saved order is a few hundred characters; anything longer is not one. */
export const MAX_ORDER_TEXT = 4096;
/** More ids than this in a line are ignored: a line never holds more than twenty. */
export const MAX_LINE_IDS = 64;

/** The default order (§14): the realm cluster, then the goods-list order, on line 1; the goods, then the army, on line 2. */
export function defaultOrder(): BoxOrder {
  const goods = (line: HeaderLine): BoxId[] => RESOURCES.filter((g) => GOOD_LINES[g] === line);
  return {
    kingdom: ['realm', ...goods('kingdom')],
    military: [...goods('military'), 'army'],
  };
}

/** Every box of `line`, the ones that may stand on it and no others. */
function allowed(line: HeaderLine): BoxId[] {
  return defaultOrder()[line];
}

/** The ids an older saved order used for the two boxes that are one cluster now (§14). */
const OLD_REALM_IDS: ReadonlySet<unknown> = new Set(['people', 'mood']);

/** One line of a saved order: only its own boxes, each once, then the ones the saved line lacks. */
function cleanLine(raw: unknown, line: HeaderLine): BoxId[] {
  const may = allowed(line);
  const ok = new Set<string>(may);
  const seen = new Set<string>();
  const out: BoxId[] = [];
  if (Array.isArray(raw)) {
    for (const w of raw.slice(0, MAX_LINE_IDS) as unknown[]) {
      // An old People or Mood id stands for the cluster, at the place of whichever came first.
      const v = OLD_REALM_IDS.has(w) ? 'realm' : w;
      if (typeof v !== 'string' || !ok.has(v) || seen.has(v)) continue;
      seen.add(v);
      out.push(v as BoxId);
    }
  }
  for (const id of may) if (!seen.has(id)) out.push(id);
  return out;
}

/**
 * Any value as an order: unknown, duplicated, wrong-typed and other-line ids are dropped, a missing box
 * is added at the end of its line, and only the two known line keys are read (never a prototype key).
 */
export function normalizeOrder(raw: unknown): BoxOrder {
  const obj = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  const read = (line: HeaderLine): unknown =>
    Object.hasOwn(obj, line) ? (obj as Record<string, unknown>)[line] : undefined;
  return {
    kingdom: cleanLine(read('kingdom'), 'kingdom'),
    military: cleanLine(read('military'), 'military'),
  };
}

/** A stored text as an order: the default when it is missing, too long or not JSON. */
export function parseOrder(text: string | null | undefined): BoxOrder {
  if (typeof text !== 'string' || text.length > MAX_ORDER_TEXT) return defaultOrder();
  try {
    return normalizeOrder(JSON.parse(text));
  } catch {
    return defaultOrder();
  }
}

export function serializeOrder(order: BoxOrder): string {
  return JSON.stringify({ kingdom: order.kingdom, military: order.military });
}

export function isDefaultOrder(order: BoxOrder): boolean {
  return serializeOrder(order) === serializeOrder(defaultOrder());
}

/** The line a box is on (it is the same whatever the saved order says). */
export function lineOf(id: BoxId): HeaderLine {
  return HEADER_LINES.find((l) => allowed(l).includes(id))!;
}

/** `order` with `id` moved to `index` of its own line (clamped); `order` itself when it stays. */
export function placeBox(order: BoxOrder, id: BoxId, index: number): BoxOrder {
  const line = lineOf(id);
  const ids = order[line];
  const from = ids.indexOf(id);
  const to = Math.max(0, Math.min(ids.length - 1, index));
  if (from < 0 || from === to) return order;
  const next = ids.filter((x) => x !== id);
  next.splice(to, 0, id);
  return { ...order, [line]: next };
}

/**
 * One step left (`-1`) or right (`1`): `id` takes the place of the next box in that direction that is
 * `shown`, so a press always moves it past a box the player can see. At the end of its line, nothing moves.
 */
export function moveBox(
  order: BoxOrder,
  id: BoxId,
  step: -1 | 1,
  shown: (id: BoxId) => boolean = () => true,
): BoxOrder {
  const ids = order[lineOf(id)];
  for (let i = ids.indexOf(id) + step; i >= 0 && i < ids.length; i += step) {
    if (shown(ids[i]!)) return placeBox(order, id, i);
  }
  return order;
}

/** A box's name as the bar says it. */
export function boxName(id: BoxId): string {
  if (id === 'army') return 'Soldiers';
  if (id === 'realm') return 'People and Mood';
  return id.charAt(0).toUpperCase() + id.slice(1);
}

const LINE_NAMES: Record<HeaderLine, string> = {
  kingdom: 'kingdom line',
  military: 'military line',
};

/** Where `id` stands among the shown boxes of its line: its place and how many there are. */
export function placeOf(
  order: BoxOrder,
  id: BoxId,
  shown: (id: BoxId) => boolean = () => true,
): { place: number; of: number } {
  const ids = order[lineOf(id)].filter((x) => x === id || shown(x));
  return { place: ids.indexOf(id) + 1, of: ids.length };
}

/** What a screen reader hears after a move (§14): "Wood moved to place 3 of 12 on the kingdom line." */
export function moveText(
  order: BoxOrder,
  id: BoxId,
  shown: (id: BoxId) => boolean = () => true,
): string {
  const { place, of } = placeOf(order, id, shown);
  return `${boxName(id)} moved to place ${place} of ${of} on the ${LINE_NAMES[lineOf(id)]}.`;
}

/** What it hears when a key press can't move the box (the end of its line). */
export function edgeText(id: BoxId, step: -1 | 1): string {
  return `${boxName(id)} is already ${step < 0 ? 'first' : 'last'} on the ${LINE_NAMES[lineOf(id)]}.`;
}

export const RESET_TEXT = 'Box order reset to the default.';
