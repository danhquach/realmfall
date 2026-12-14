import type { CardView, OptionView } from '../core/cards.ts';
import type { PetitionView } from '../core/petitions.ts';

/**
 * The text of the Petitions tile's one-line entries (docs/design.md §14): the collapsed line, the
 * icon buttons' full names and the expanded details. Pure, so it is unit-tested.
 */

/** A petition's collapsed line: "Mill · Farmers · 90 of 763 back it · Too few Mills to grind flour for everyone." */
export function petitionLine(p: PetitionView): string {
  return `${p.label} · ${p.faction} · ${p.backers} of ${p.people} back it · ${p.why}`;
}

/** A petition's expanded details, one per line: faction, urgency, why, cost, gives. A petition is a suggestion: the lord orders the building from the Buildings tile to fulfil it. */
export function petitionDetails(p: PetitionView, category: string, cost: string): string {
  const lines = [
    `${p.faction} · ${category} · ${p.backers} of ${p.people} · urgency ${Math.round(p.share * 100)}% of the people`,
    `Why: ${p.why}`,
    `Costs ${cost}.`,
  ];
  if (p.gives) lines.push(`Gives: ${p.gives}.`);
  return lines.join('\n');
}

/** An event's collapsed line: its title and the years it has left. */
export function eventLine(v: CardView): string {
  return `${v.title} · ${v.years} ${v.years === 1 ? 'year' : 'years'} left`;
}

/** What an option does, written out ("Take them in: -30 grain, +3 people (default)"). */
export function optionText(o: OptionView): string {
  return `${o.label}: ${o.effect}${o.isDefault ? ' (default)' : ''}`;
}

/** An option icon's tooltip and accessible name; a greyed one says why. */
export function optionName(o: OptionView): string {
  return o.block === null ? optionText(o) : `${optionText(o)}, but ${o.block}`;
}

/** An event's expanded details: its text, then each option written out. */
export function eventDetails(v: CardView): string {
  return [v.text, ...v.options.map((o, i) => `${i + 1}. ${optionName(o)}`)].join('\n');
}

/** What an entry's toggle and details show, from whether it is expanded: one place for the paint decision. */
export interface EntryView {
  ariaExpanded: 'true' | 'false';
  detailsHidden: boolean;
}

export function entryView(expanded: boolean): EntryView {
  return { ariaExpanded: expanded ? 'true' : 'false', detailsHidden: !expanded };
}

/**
 * One repaint (a tick, or a press): forgets entries that closed, then says whether `key` is
 * expanded. An expanded entry stays expanded while it stays open; a closed one starts collapsed
 * if it opens again.
 */
export function repaintExpanded(open: Set<string>, live: Iterable<string>, key: string): EntryView {
  pruneExpanded(open, live);
  return entryView(open.has(key));
}

/** Expanded entries are UI-only, kept by entry key across ticks and never saved. */
export function toggleExpanded(open: Set<string>, key: string): boolean {
  if (open.delete(key)) return false;
  open.add(key);
  return true;
}

/** Forgets entries that are no longer open, so a later entry with the same key starts collapsed. */
export function pruneExpanded(open: Set<string>, live: Iterable<string>): void {
  const keep = new Set(live);
  for (const key of open) if (!keep.has(key)) open.delete(key);
}
