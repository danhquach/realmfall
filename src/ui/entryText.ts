import type { CardView, OptionView } from '../core/cards.ts';
import type { PetitionView } from '../core/petitions.ts';

/**
 * The text of the Petitions tile's one-line entries (docs/design.md §14): the collapsed line, the
 * icon buttons' full names and the expanded details. Pure, so it is unit-tested.
 */

/** A petition's collapsed line: "Mill · Farmers · 90 of 763 back it", then "· refuses Mine" when a grant would refuse another. */
export function petitionLine(p: PetitionView): string {
  const line = `${p.label} · ${p.faction} · ${p.backers} of ${p.people} back it`;
  return p.blocks.length > 0 ? `${line} · refuses ${p.blocks.join(', ')}` : line;
}

/** A petition's expanded details, one per line: faction, cost, gives, what a grant refuses, can it be granted. */
export function petitionDetails(p: PetitionView, category: string, cost: string): string {
  const lines = [
    `${p.faction} · ${category} · ${p.backers} of ${p.people} · urgency ${Math.round(p.share * 100)}% of the people`,
    `Costs ${cost}.`,
  ];
  if (p.gives) lines.push(`Gives: ${p.gives}.`);
  if (p.blocks.length > 0) lines.push(`A grant would refuse: ${p.blocks.join(', ')}.`);
  lines.push(p.blocked === null ? 'Can be granted now.' : `Can't grant: ${p.blocked}.`);
  return lines.join('\n');
}

/** The Grant icon's tooltip and accessible name; a greyed one says why, a conflicting one says what it refuses. */
export function grantName(p: PetitionView): string {
  const base =
    p.blocked === null ? `Grant ${p.label}` : `Grant ${p.label}: can't grant, ${p.blocked}`;
  if (p.blocks.length === 0) return base;
  return `${base}${p.blocked === null ? ':' : ';'} also refuses ${p.blocks.join(', ')}`;
}

export function refuseName(p: PetitionView): string {
  return `Refuse ${p.label}`;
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
