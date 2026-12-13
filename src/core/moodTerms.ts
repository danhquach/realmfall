/** Mood's target, its reasons and how it moves each step (docs/design.md §7). */
import { housingCap } from './buildings.ts';
import { chronicle } from './chronicle.ts';
import { demandReason, demandTerms } from './factions.ts';
import { FACTIONS, type Realm } from './model.ts';
import { BAND_INFO, bandLine, MOOD, moodBand } from './mood.ts';
import {
  aleShare,
  chapelShare,
  eating,
  FOOD_VALUE,
  foodNeeded,
  loseOne,
  population,
  shortfall,
  tavernShare,
} from './people.ts';
import {
  PETITIONABLE,
  petitionReason,
  petitionsReason,
  petitionsTerm,
  petitionTerms,
} from './petitions.ts';

/** The target's base and term weights (§7). */
export const MOOD_TERMS = {
  base: 50,
  /** × the share of food eaten as bread, by food units. */
  bread: 20,
  /** Per kind of food eaten beyond the first (§7): bread, apples and grain. */
  variety: 5,
  /** A food counts as eaten when it is at least this share of the food eaten, by food units (§7). */
  varietyShare: 0.1,
  /** × the share of people served by supplied Taverns. */
  taverns: 20,
  /** × the share of people served ale by Taverns. */
  ale: 10,
  /** × the share of people the Chapels cover. */
  chapels: 10,
  /** × the starvation shortfall s (§4). */
  hunger: 40,
  /** While population ≥ housing. */
  crowded: 10,
  /** People not counted by the realm-size term. */
  sizeFree: 30,
  /** −1 per this many people past sizeFree. */
  sizePer: 10,
  /** The realm-size term's floor, as a positive number. */
  sizeMax: 30,
} as const;

/** The reasons of the fixed terms, as the stores bar shows them (§7). */
const REASONS = {
  bread: 'eating bread',
  variety: 'variety',
  hunger: 'hungry',
  crowded: 'crowded',
  size: 'a large realm',
  taverns: 'Taverns',
  ale: 'ale',
  chapels: 'Chapels',
} as const;

/** Every reason a term can give: the fixed ones, a petition for each petitionable building and each faction's demand. */
export function allMoodReasons(): string[] {
  return [
    ...Object.values(REASONS),
    ...PETITIONABLE.map(petitionReason),
    // At most one petition is open per petitionable building, so counts run 2..N.
    ...Array.from({ length: PETITIONABLE.length - 1 }, (_, i) => petitionsReason(i + 2)),
    ...FACTIONS.map(demandReason),
  ];
}

/** One term of the mood target that is not 0 now, with the reason the stores bar shows for it. */
export interface MoodTerm {
  reason: string;
  value: number;
}

/**
 * The terms of the mood target that are not 0 now (§7): food quality, variety, hunger,
 * crowding, realm size, the Taverns, the ale they serve, the Chapels and each open petition. Food quality and variety read a whole second's eating, so the
 * target doesn't depend on how a step is split and matches the reasons shown.
 *
 * Away (§11) mood is held and never reads the target, so a waiting petition costs nothing then.
 * The Taverns term reads a whole second's supply too, so it doesn't depend on how a step is split.
 */
export function moodTerms(realm: Realm): MoodTerm[] {
  const people = population(realm);
  const need = foodNeeded(realm);
  const eaten = eating(realm);
  const breadShare = need > 0 ? (eaten.bread * FOOD_VALUE.bread) / need : 0;
  const kinds = [
    eaten.bread * FOOD_VALUE.bread,
    eaten.apples * FOOD_VALUE.apples,
    eaten.grain * FOOD_VALUE.grain,
  ].filter((food) => need > 0 && food / need >= MOOD_TERMS.varietyShare).length;
  const size = Math.min(
    MOOD_TERMS.sizeMax,
    Math.floor(Math.max(0, people - MOOD_TERMS.sizeFree) / MOOD_TERMS.sizePer),
  );
  const terms: MoodTerm[] = [
    { reason: REASONS.bread, value: MOOD_TERMS.bread * breadShare },
    { reason: REASONS.variety, value: MOOD_TERMS.variety * Math.max(0, kinds - 1) },
    { reason: REASONS.hunger, value: -MOOD_TERMS.hunger * shortfall(realm) },
    { reason: REASONS.crowded, value: people >= housingCap(realm) ? -MOOD_TERMS.crowded : 0 },
    { reason: REASONS.size, value: -size },
    { reason: REASONS.taverns, value: MOOD_TERMS.taverns * tavernShare(realm) },
    { reason: REASONS.ale, value: MOOD_TERMS.ale * aleShare(realm) },
    { reason: REASONS.chapels, value: MOOD_TERMS.chapels * chapelShare(realm) },
    ...petitionTerms(realm),
    ...demandTerms(realm),
  ];
  return terms.filter((t) => t.value !== 0);
}

/** Where mood is heading (§7): 50 plus every term, limited to 0–100. */
export function moodTarget(realm: Realm): number {
  const sum = moodTerms(realm).reduce<number>((s, t) => s + t.value, MOOD_TERMS.base);
  return Math.min(MOOD.max, Math.max(MOOD.min, sum));
}

/** The two biggest current reasons, biggest first (§7). Every waiting petition's term is summed into one reason. */
export function moodReasons(realm: Realm): string[] {
  const own = new Set(petitionTerms(realm).map((t) => t.reason));
  const petitions = petitionsTerm(realm);
  return [...moodTerms(realm).filter((t) => !own.has(t.reason)), ...(petitions ? [petitions] : [])]
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 2)
    .map((t) => t.reason);
}

/** The Chronicle line for the first person to leave in anger (§7). */
export const LEAVING_LINE = `People are leaving: the realm is Angry, 1 every ${MOOD.angryLeaveEvery} s.`;

/**
 * Says once per spell of Angry that people are leaving (§7): one line per departure would drown the Chronicle,
 * so the line is written only if none follows the latest "Mood falls to Angry." (read from the Chronicle itself,
 * so nothing more is saved).
 */
function noteLeaving(realm: Realm): Realm {
  const fell = bandLine('unhappy', 'angry');
  for (let i = realm.chronicle.length - 1; i >= 0; i--) {
    const text = realm.chronicle[i]!.text;
    if (text === LEAVING_LINE) return realm;
    if (text === fell) break;
  }
  return chronicle(realm, 'realm', LEAVING_LINE);
}

/** The stores bar's mood (§7), in words, never colour alone: "Mood 46, Unhappy: crowded, a large realm". */
export function moodLine(realm: Realm): string {
  const head = `Mood ${Math.floor(realm.mood)}, ${BAND_INFO[moodBand(realm.mood)].name}`;
  const reasons = moodReasons(realm);
  return reasons.length > 0 ? `${head}: ${reasons.join(', ')}` : head;
}

/**
 * Moves `next`'s mood toward the target read from `before` (the start of a
 * `dt` step) by 0.5 points per second (§7), writes a change of band to the
 * Chronicle ("Mood falls to Unhappy."), and while `before` is Angry sends one
 * person away every 8 s, idle first, then as in starvation (§4).
 *
 * While `away`, mood is held: no change, no band change and no one leaves
 * from mood (§11). The held band still sets growth and work, so a realm left
 * Angry neither grows nor shrinks while away.
 */
export function updateMood(before: Realm, next: Realm, dt: number, away: boolean): Realm {
  if (away) return { ...next, unrest: 0 };
  const target = moodTarget(before);
  const most = MOOD.drift * dt;
  const mood =
    before.mood < target
      ? Math.min(target, before.mood + most)
      : Math.max(target, before.mood - most);
  let out: Realm = { ...next, mood };
  const was = moodBand(before.mood);
  const now = moodBand(out.mood);
  if (now !== was) {
    out = chronicle(out, 'realm', bandLine(was, now));
  }
  if (was !== 'angry') return { ...out, unrest: 0 };
  let unrest = before.unrest + dt;
  while (unrest >= MOOD.angryLeaveEvery && population(out) > 0) {
    out = loseOne(out);
    out = noteLeaving(out);
    unrest -= MOOD.angryLeaveEvery;
  }
  // A realm emptied here has fallen; nothing is left to bank (§4).
  return { ...out, unrest: population(out) > 0 ? unrest : 0 };
}
