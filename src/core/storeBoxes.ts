import { BAND_INFO, bandEffect, MOOD, moodBand } from './mood.ts';
import { moodLine, moodReasons, moodTarget } from './moodTerms.ts';
import { armoured, shownArms } from './army.ts';
import { housingCap } from './buildings.ts';
import { FLOUR_STOCK, population, rates, smithing, soldiers, toolsInUse } from './people.ts';
import { storeCaps } from './stores.ts';
import { TOOLS } from './tools.ts';
import {
  CORE_GOODS,
  GOOD_LINES,
  RESOURCES,
  type HeaderLine,
  type Realm,
  type Resource,
} from './model.ts';

/**
 * The stores bar's boxes (docs/design.md §14): one per good, the realm cluster (the people and the mood in one
 * frame) and the army. Line 1 holds the realm cluster, then the kingdom's goods; line 2 the military goods and
 * the army (GOOD_LINES). A good's lines are padded to a fixed length, so its box is the same width whatever the
 * numbers do; the cluster has a fixed width in the page.
 */

/** A good that falls and would be empty within this many seconds is marked "Low" (§14). */
export const LOW_SECONDS = 30;

/** Characters on the amount line ("  120/300  "), the rate and the cue on the third line. */
export const BOX_CHARS = { number: 5, amount: 11, rate: 7, line: 12 } as const;

/**
 * The mood cell's note (§14): its band and reasons, shown in full on `lines` lines of at least `chars`
 * characters each, never cut. The cluster's mood column is 36 characters wide (--mood-w in page.css), so 36
 * is what the CSS guarantees at every width; the tests wrap every line at 36.
 */
export const MOOD_NOTE = { lines: 2, chars: 36 } as const;

/** How many lines `text` takes when it wraps at spaces into lines of at most `chars` characters (a longer word takes a line of its own, split). */
export function wrappedLines(text: string, chars: number): number {
  // A new line starts at each line break (the mood note's effect is its own line).
  const parts = text.split('\n');
  if (parts.length > 1) return parts.reduce((n, part) => n + wrappedLines(part, chars), 0);
  let lines = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    let w = word.length;
    if (used > 0 && used + 1 + w <= chars) {
      used += 1 + w;
      continue;
    }
    if (used > 0) lines++;
    while (w > chars) {
      lines++;
      w -= chars;
    }
    used = w;
  }
  return lines;
}

/** How a box is marked (§14): by a word and a border style, never by colour alone. */
export type BoxState = 'ok' | 'full' | 'low' | 'out';

const CUES: Record<BoxState, string> = { ok: '', full: 'Full', low: 'Low', out: 'Out' };

/** One good's box: three padded lines, how it is marked and whether it shows yet. */
export interface StoreBox {
  good: Resource;
  /** The line of the bar the good is on (GOOD_LINES). */
  line: HeaderLine;
  /** The good's name, capitalised. */
  name: string;
  /** "  120/300  ": the amount and the cap, 11 characters. */
  amount: string;
  /** "  +1.2/s Full": the rate and the cue, 12 characters. */
  rate: string;
  state: BoxState;
  /** The cue word alone ("Full", "Low", "Out"); empty when unmarked. */
  cue: string;
  /** Gold and the weapon goods show only while they matter (§14); the other goods always do. */
  shown: boolean;
  /** The whole box in a sentence, for the tooltip. */
  label: string;
}

/** How many goods cut off from the phone bar carry each mark (§14). */
export type HiddenMarks = Partial<Record<Exclude<BoxState, 'ok'>, number>>;

/** Worst first: a good that is out matters more than one running low, then one at its cap. */
const WORST_FIRST = ['out', 'low', 'full'] as const;

/**
 * The phone bar's toggle (§14): "+8 more" while some shown goods don't fit, with the worst mark among
 * them after it ("+8 · 1 Out", the cue word as on the box), and "Show less" while the bar is open.
 * Its label names every hidden mark. It is hidden when nothing is cut off and the bar is closed.
 */
export function moreCue(
  hidden: number,
  expanded: boolean,
  marks: HiddenMarks = {},
): { visible: boolean; text: string; label: string } {
  if (expanded) return { visible: true, text: 'Show less', label: 'Show fewer goods' };
  if (hidden <= 0) return { visible: false, text: '', label: '' };
  const found = WORST_FIRST.filter((s) => (marks[s] ?? 0) > 0);
  const worst = found[0];
  const label = `Show ${hidden} more ${hidden === 1 ? 'good' : 'goods'}${
    found.length > 0
      ? `: ${found.map((s) => `${marks[s]} ${CUES[s].toLowerCase()}`).join(', ')}`
      : ''
  }`;
  return {
    visible: true,
    text: worst ? `+${hidden} · ${marks[worst]} ${CUES[worst]}` : `+${hidden} more`,
    label,
  };
}

/** The army box, and the people and mood cells of the realm cluster: a name, a value and a note. */
export interface RealmBox {
  name: string;
  value: string;
  note: string;
  state: BoxState;
  label: string;
}

/** The longest the people cell's note can be: a count of 5 characters and " free homes" (§14). */
export const PEOPLE_NOTE_MAX = 16;

/** The people cell's third line (§14): "7 free homes", "1 free home", or "No homes free" when none is. */
export function freeHomes(free: number): string {
  if (!(free >= 1)) return 'No homes free';
  return `${compact(free)} free ${Math.floor(free) === 1 ? 'home' : 'homes'}`;
}

/** How far the mood must be from its target to show it as rising or falling: one second of drift (§7). */
const TREND_MIN = MOOD.drift;

/** A whole number of at most 5 characters: "9999", "15k", "2M", then "G", "T" and "9e307". */
export function compact(n: number): string {
  if (!Number.isFinite(n)) return '?';
  const v = Math.max(0, Math.floor(n));
  if (v < 10_000) return String(v);
  const units: [number, string][] = [
    [1e3, 'k'],
    [1e6, 'M'],
    [1e9, 'G'],
    [1e12, 'T'],
  ];
  for (let i = units.length - 1; i >= 0; i--) {
    const [size, unit] = units[i]!;
    if (v >= size && v < size * 1000) return `${Math.floor(v / size)}${unit}`;
  }
  return v.toExponential(0).replace('+', '');
}

/** A rate as "+1.2/s" (at most 7 characters); a drain too small to show is not a minus. */
export function rateText(rate: number): string {
  const r = Math.round((Number.isFinite(rate) ? rate : 0) * 10) / 10;
  const mag = Math.min(Math.abs(r), 9.99e14);
  const body = mag < 100 ? mag.toFixed(1) : compact(mag);
  return `${r < 0 ? '−' : '+'}${body}/s`;
}

/** Marks a good (§14): "Out" at 0 and falling, "Full" at its cap, "Low" when falling and empty soon. */
export function boxState(amount: number, cap: number, rate: number): BoxState {
  const falling = Math.round(rate * 10) < 0;
  if (falling && amount < 1) return 'out';
  if (cap > 0 && amount >= cap) return 'full';
  if (falling && amount / -rate <= LOW_SECONDS) return 'low';
  return 'ok';
}

/** What the rate line says of a flour stock held at its no-Bakery size (§3 Milling): 12 characters, the line's width. */
export const FLOUR_WAIT = 'Needs Bakery';

/** Flour at the small stock that millers keep with no Bakery standing: no more is ground until a Bakery stands (§3). */
export function flourHeld(realm: Realm, cap: number): boolean {
  return realm.buildings.bakery === 0 && realm.stores.flour >= Math.min(cap, FLOUR_STOCK);
}

/** The Tools tooltip's split of the net rate: what the smiths make and what wear takes, per second (§5, §14). */
function toolsNote(realm: Realm, net: number): string {
  const made = rateText(smithing(realm)).slice(1);
  const worn = rateText(toolsInUse(realm) / TOOLS.wearSeconds).slice(1);
  return `made ${made}, worn out ${worn}, net ${rateText(net).replace('−', '-')}`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A box for every good in RESOURCES, in that order, so a new good gets one without any change here. */
export function storeBoxes(realm: Realm): StoreBox[] {
  const r = rates(realm);
  const caps = storeCaps(realm);
  const arms = new Set<Resource>(shownArms(realm));
  return RESOURCES.map((good) => {
    const amount = realm.stores[good];
    const cap = caps[good];
    const state = boxState(amount, cap, r[good]);
    const cue = CUES[state];
    const name = capitalise(good);
    const held = good === 'flour' && flourHeld(realm, cap);
    // At its cap a good stores nothing more: the rate line shows what is stored, the tooltip what is lost (§14).
    const lost = state === 'full' && Math.round(r[good] * 10) > 0 ? r[good] : 0;
    const rate = rateText(lost > 0 ? 0 : r[good]);
    const notes = [
      cue ? cue.toLowerCase() : '',
      lost > 0 ? `${rateText(lost).slice(1)} lost` : '',
      held ? 'waits for a Bakery' : '',
      good === 'tools' ? toolsNote(realm, r.tools) : '',
    ].filter(Boolean);
    return {
      good,
      line: GOOD_LINES[good],
      name,
      amount: `${compact(amount).padStart(BOX_CHARS.number)}/${compact(cap).padEnd(BOX_CHARS.number)}`,
      rate: held ? FLOUR_WAIT : `${rate.padStart(BOX_CHARS.rate)} ${cue.padEnd(4)}`,
      state,
      cue,
      shown: (CORE_GOODS as readonly Resource[]).includes(good) || arms.has(good),
      label: `${name}: ${Math.floor(amount)} of ${cap}, ${rate.replace('−', '-')}${notes.map((n) => `, ${n}`).join('')}`,
    };
  });
}

/** The people cell: people and housing, and the free homes; marked Full when there are none (§5). */
export function peopleBox(realm: Realm): RealmBox {
  const people = population(realm);
  const housing = housingCap(realm);
  const free = housing - people;
  const state: BoxState = free <= 0 ? 'full' : 'ok';
  return {
    name: 'People',
    value: `${compact(people).padStart(BOX_CHARS.number)}/${compact(housing).padEnd(BOX_CHARS.number)}`,
    note: freeHomes(free),
    state,
    label: `People: ${people} housed in room for ${housing}`,
  };
}

/** The army box (§14, §21): the soldiers standing and how many wear armour. */
export function armyBox(realm: Realm): RealmBox {
  const n = soldiers(realm);
  const armour = armoured(realm);
  return {
    name: 'Soldiers',
    value: compact(n).padStart(BOX_CHARS.number).padEnd(BOX_CHARS.amount),
    note: `Armour ${compact(armour)}`.padEnd(BOX_CHARS.line),
    state: 'ok',
    label: `Soldiers: ${compact(n)} standing, ${compact(armour)} armoured`,
  };
}

/**
 * Whether line 2 of the bar shows (§14): once a military good matters or a soldier stands. Until then
 * the line is gone, not an empty row.
 */
export function militaryLineShown(realm: Realm): boolean {
  return soldiers(realm) > 0 || storeBoxes(realm).some((b) => b.line === 'military' && b.shown);
}

/** Where the mood is heading (§7): under half a point from its target is steady. */
export type MoodTrend = 'rising' | 'falling' | 'steady';

const TREND_MARKS: Record<MoodTrend, string> = { rising: ' ▲', falling: ' ▼', steady: '' };

/** The mood cell: the number and its band word with a mark for the drift, and the band with the two biggest reasons (§7). */
export function moodBox(realm: Realm): RealmBox & { trend: MoodTrend } {
  const mood = Math.floor(realm.mood);
  const key = moodBand(realm.mood);
  const band = BAND_INFO[key].name;
  const effect = bandEffect(key);
  const reasons = moodReasons(realm);
  const gap = moodTarget(realm) - realm.mood;
  const trend: MoodTrend = gap >= TREND_MIN ? 'rising' : gap <= -TREND_MIN ? 'falling' : 'steady';
  return {
    name: 'Mood',
    value: `${mood} · ${band}${TREND_MARKS[trend]}`,
    // A band that costs something says what on its own line, then the biggest reason (§14).
    note: effect
      ? [effect, reasons[0]].filter(Boolean).join('\n')
      : reasons.length > 0
        ? `${band}: ${reasons.join(', ')}`
        : band,
    // Unhappy is marked like Low, Angry like Out (§14).
    state: key === 'angry' ? 'out' : key === 'unhappy' ? 'low' : 'ok',
    trend,
    label: `${moodLine(realm)}${effect ? `. ${effect}` : ''}${trend === 'steady' ? '' : ` (${trend})`}`,
  };
}
