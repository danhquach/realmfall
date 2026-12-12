/** The Chronicle: one line per meaningful change (docs/design.md §12). */
import {
  type ChronicleEntry,
  type ChronicleKind,
  CORE_GOODS,
  type Realm,
  type Unit,
  UNITS,
} from './model.ts';
import { population, soldiers } from './people.ts';
import { UNIT_INFO, type Units } from './units.ts';

/** The Chronicle keeps only this many of its latest lines (§12). */
export const CHRONICLE_MAX = 200;

/** The most characters a line may have: the save refuses a longer one, so lines are kept under it. */
export const CHRONICLE_TEXT_MAX = 200;

/**
 * Adds a `kind` Chronicle line dated to the current year, dropping the oldest past
 * CHRONICLE_MAX (§12).
 */
export function chronicle(realm: Realm, kind: ChronicleKind, text: string): Realm {
  const entries = [...realm.chronicle, { year: realm.year, kind, text }];
  return { ...realm, chronicle: entries.slice(-CHRONICLE_MAX) };
}

/** A whole number for a Chronicle line, in exponent form once huge so the line stays short. */
export function amount(n: number): string {
  const whole = Math.round(n);
  return Math.abs(whole) < 1e6 ? String(whole) : whole.toExponential(2);
}

/** "Spearmen" as "spearmen"; one of them as "spearman". */
export function typeName(u: Unit, n: number): string {
  const { name, plural } = UNIT_INFO[u];
  return (n === 1 ? name : plural).toLowerCase();
}

/** "9 spearmen, 3 archers", the types present in table order. */
export function mixText(units: Units): string {
  return UNITS.filter((u) => units[u] > 0)
    .map((u) => `${amount(units[u])} ${typeName(u, units[u])}`)
    .join(', ');
}

/** "2 soldiers fell", "1 soldier fell" or "no soldiers fell". */
export function fell(n: number): string {
  return n === 0 ? 'no soldiers fell' : `${amount(n)} ${n === 1 ? 'soldier' : 'soldiers'} fell`;
}

/**
 * Adds the Chronicle summary of `seconds` simulated away from the game (§11,
 * §14): how stores and people changed from `before` to `realm`, and the good
 * events written meanwhile. Plain ASCII and under the save's line limit, so
 * the save always accepts it.
 */
export function awaySummary(realm: Realm, before: Realm, seconds: number): Realm {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const signed = (n: number) => `${n >= 0 ? '+' : ''}${amount(n)}`;
  // Only the five core goods: gold and the weapons would push the line past the save's text limit (§11).
  const stores = CORE_GOODS.map((k) => `${k} ${signed(realm.stores[k] - before.stores[k])}`);
  const change = (of: (r: Realm) => number) => `${amount(of(before))} to ${amount(of(realm))}`;
  // Lines are shared, never copied, so the new ones are those `before` lacks.
  const old = new Set(before.chronicle);
  // A disaster running out ("The plague ends") is no event of its own (§12).
  const events = realm.chronicle.filter(
    (c) => !old.has(c) && c.kind === 'events' && !/^The (plague|drought) ends/.test(c.text),
  ).length;
  // Soldiers trained meanwhile (§21): said only when there are some, so the line stays short.
  const trained = soldiers(realm) - soldiers(before);
  const army =
    trained > 0 ? ` (+${amount(trained)} ${trained === 1 ? 'soldier' : 'soldiers'})` : '';
  return chronicle(
    realm,
    'away',
    `Away ${hours}h ${minutes}m: ${stores.join(', ')}; ` +
      `people ${change(population)}${army}; ${events} ${events === 1 ? 'event' : 'events'}.`,
  );
}

/** The lines of the `shown` kinds, newest first. Hidden lines stay in the Chronicle (§12). */
export function chronicleView(
  chronicle: readonly ChronicleEntry[],
  shown: ReadonlySet<ChronicleKind>,
): ChronicleEntry[] {
  return chronicle.filter((e) => shown.has(e.kind)).reverse();
}
