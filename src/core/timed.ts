/** The disasters that last a while: what is running now (docs/design.md §12 Disasters). */
import { type Realm, type TimedEffect, type TimedKind, YEAR_SECONDS } from './model.ts';

/** The running effect of `kind`, if any. */
export function timedOf(realm: Realm, kind: TimedKind): TimedEffect | undefined {
  return realm.timed.find((t) => t.kind === kind);
}

/** People sick with a plague: in the population, but out of the jobs, so they do not work (§4, §12). */
export function sickCount(realm: Realm): number {
  return timedOf(realm, 'plague')?.amount ?? 0;
}

/** The percent farms lose to a drought now (§12), 0 with none. */
export function droughtPercent(realm: Realm): number {
  return timedOf(realm, 'drought')?.amount ?? 0;
}

/** What helps against a plague (§12), shown under the plague line. */
export const PLAGUE_HELP = 'A Well or a Chapel halves the next one.';

/** The People tile's plague line (§14): the sick and the whole years left while one runs; "No plague" with none. */
export function plagueLine(realm: Realm): string {
  const plague = timedOf(realm, 'plague');
  if (!plague) return 'No plague.';
  const years = Math.max(1, Math.ceil(plague.left / YEAR_SECONDS));
  return `Plague: ${plague.amount} sick, ${years} ${years === 1 ? 'year' : 'years'} left.`;
}
