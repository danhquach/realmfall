import { invasionWarning } from '../core/invasion.ts';
import { soldiers } from '../core/people.ts';
import type { Realm } from '../core/realm.ts';

/** The word that starts the alert, so it never rests on colour alone (§14). */
export const ALERT_WORD = 'Invasion';

/** What the Army tile's alert line shows (§14, §22). */
export interface InvasionAlert {
  /** The warning with its live countdown: "Bandits arrive in 24 s: about 10, mostly spearmen." */
  warning: string;
  /** What the realm lacks to meet it; null when soldiers stand. */
  need: string | null;
  /** Whether the line offers a control that opens the Military tab of the Buildings tile. */
  opensMilitary: boolean;
}

/**
 * The alert for the invasion announced now, or null with none. With no soldiers it says what is
 * needed: a Barracks first, ordered under Military (which the control opens), then soldiers to train.
 */
export function invasionAlert(realm: Realm): InvasionAlert | null {
  const warning = invasionWarning(realm);
  if (warning === null) return null;
  if (soldiers(realm) > 0) return { warning, need: null, opensMilitary: false };
  const barracks = realm.buildings.barracks >= 1;
  return {
    warning,
    need: barracks ? 'No army: train soldiers below' : 'No army: order a Barracks under Military',
    opensMilitary: !barracks,
  };
}
