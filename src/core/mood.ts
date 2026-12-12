/** Mood bands and what each does to growth and work (docs/design.md §7). */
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

/** The work speed of `realm`'s band (§7), slowed by any strike (§8): it multiplies every job's output and builder work, farming included. */
export function workSpeed(realm: Realm): number {
  return BAND_INFO[moodBand(realm.mood)].work * strikeFactor(realm);
}

/** The growth factor of `realm`'s band (§7); 0 while Angry, when no one arrives. */
export function growthSpeed(realm: Realm): number {
  return BAND_INFO[moodBand(realm.mood)].growth;
}
