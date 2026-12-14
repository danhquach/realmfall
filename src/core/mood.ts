/** Mood bands and what each does to growth and work (docs/design.md §7). */
import { chronicle } from './chronicle.ts';
import { strikeFactor } from './factions.ts';
import { type Realm } from './model.ts';

/** Mood's range, start and movement (§3, §7). */
export const MOOD = {
  min: 0,
  max: 100,
  /** Starting mood (§3): Content. */
  start: 60,
  /** Points per second mood moves toward its target (§7). */
  drift: 0.5,
  /** While Angry, one person leaves every this many seconds (§7). */
  angryLeaveEvery: 8,
} as const;

/** The bands, highest first (§7). */
export const MOOD_BANDS = ['joyful', 'content', 'unhappy', 'angry'] as const;

export type MoodBand = (typeof MOOD_BANDS)[number];

/** Each band's name, lowest mood, growth factor and work speed (§7). */
export const BAND_INFO: Record<
  MoodBand,
  { name: string; from: number; growth: number; work: number }
> = {
  joyful: { name: 'Joyful', from: 80, growth: 1.5, work: 1.1 },
  content: { name: 'Content', from: 50, growth: 1, work: 1 },
  unhappy: { name: 'Unhappy', from: 25, growth: 0.5, work: 0.85 },
  angry: { name: 'Angry', from: MOOD.min, growth: 0, work: 0.7 },
};

/** The band `mood` falls in: Joyful 80 and over, Content 50 to under 80, Unhappy 25 to under 50, Angry under 25. */
export function moodBand(mood: number): MoodBand {
  return MOOD_BANDS.find((b) => mood >= BAND_INFO[b].from) ?? 'angry';
}

/** The Chronicle line for mood moving from band `was` to band `now` (§7): "Mood falls to Unhappy." */
export function bandLine(was: MoodBand, now: MoodBand): string {
  const verb = MOOD_BANDS.indexOf(now) > MOOD_BANDS.indexOf(was) ? 'falls' : 'rises';
  return `Mood ${verb} to ${BAND_INFO[now].name}.`;
}

/**
 * Moves mood by `delta` at once, kept within its range, and writes a change of band to the Chronicle as the
 * per-step drift does (§7). Returns the realm and the change actually made, which a clamp at 0 or 100 can make
 * smaller than `delta`.
 */
export function shiftMood(realm: Realm, delta: number): { realm: Realm; moved: number } {
  const mood = Math.min(MOOD.max, Math.max(MOOD.min, realm.mood + delta));
  let next: Realm = { ...realm, mood };
  const was = moodBand(realm.mood);
  const now = moodBand(mood);
  if (now !== was) next = chronicle(next, 'realm', bandLine(was, now));
  return { realm: next, moved: mood - realm.mood };
}

/**
 * What a band costs the realm, in words for the stores bar (§7, §14): "1 leaves every 8 s, work ×0.7" for Angry,
 * "growth ×0.5, work ×0.85" for Unhappy, and nothing for the bands that cost nothing. Read from BAND_INFO and MOOD, so
 * the words can't drift from the numbers.
 */
export function bandEffect(band: MoodBand): string {
  const { growth, work } = BAND_INFO[band];
  if (band === 'angry') return `1 leaves every ${MOOD.angryLeaveEvery} s, work ×${work}`;
  if (band === 'unhappy') return `growth ×${growth}, work ×${work}`;
  return '';
}

/** What a screen reader hears when the band changes (§14): "Mood falls to Angry. 1 leaves every 8 s, work ×0.7." */
export function bandAnnouncement(was: MoodBand, now: MoodBand): string {
  const effect = bandEffect(now);
  return effect ? `${bandLine(was, now)} ${effect}.` : bandLine(was, now);
}

/** Points past a band's edge the mood must rise before the job sort follows it up into the next band (§4 Jobs). */
export const SORT_HOLD = 1;

/**
 * The band the job sort sizes its work from (§4): `held`, the band it used a second ago, until the mood leaves it. A
 * mood that falls under the band's edge moves the sort down at once, so the crews are never sized for a faster
 * speed than the real one and food is never short; a mood that rises moves it up only SORT_HOLD points past the edge,
 * so a mood sitting on an edge can't flip the sort back and forth.
 */
export function heldBand(held: MoodBand, mood: number): MoodBand {
  const above = MOOD_BANDS[MOOD_BANDS.indexOf(held) - 1];
  const ceiling = above === undefined ? Infinity : BAND_INFO[above].from + SORT_HOLD;
  return mood >= BAND_INFO[held].from && mood < ceiling ? held : moodBand(mood);
}

/** The work speed of `realm`'s band (§7), slowed by any strike (§8): it multiplies every job's output and builder work, farming included. */
export function workSpeed(realm: Realm): number {
  return BAND_INFO[moodBand(realm.mood)].work * strikeFactor(realm);
}

/** The growth factor of `realm`'s band (§7); 0 while Angry, when no one arrives. */
export function growthSpeed(realm: Realm): number {
  return BAND_INFO[moodBand(realm.mood)].growth;
}
