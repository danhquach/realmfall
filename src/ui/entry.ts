import { el, fullText, setLabel, setText } from './dom.ts';
import type { EntryView } from './entryText.ts';

/**
 * One entry of the Petitions tile (docs/design.md §14): one line high when collapsed. The line is a
 * toggle button (`aria-expanded`); the icon buttons beside it act without expanding; the details
 * under it show only while expanded.
 */
export interface Entry {
  li: HTMLLIElement;
  toggle: HTMLButtonElement;
  line: HTMLSpanElement;
  controls: HTMLSpanElement;
  details: HTMLDivElement;
}

let serial = 0;

/** Builds an entry; `onToggle` runs when the line is pressed (click, Enter or Space). */
export function makeEntry(extraClass: string, onToggle: () => void): Entry {
  const li = el('li', `card ${extraClass}`.trim());
  const row = el('div', 'entry-row');
  const toggle = el('button', 'entry-toggle');
  toggle.type = 'button';
  const line = el('span', 'entry-line');
  toggle.append(line);
  const details = el('div', 'entry-details');
  details.id = `entry-details-${++serial}`;
  details.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', details.id);
  toggle.addEventListener('click', onToggle);
  const controls = el('span', 'controls');
  row.append(toggle, controls);
  li.append(row, details);
  li.hidden = true;
  return { li, toggle, line, controls, details };
}

/** An icon button: its glyph is hidden from screen readers; the full text is its tooltip and accessible name. */
export function setIcon(btn: HTMLButtonElement, glyph: string, name: string): void {
  setText(btn, glyph);
  if (btn.title !== name) btn.title = name;
  setLabel(btn, name);
}

/** Shows `line` and `details`, expanded or not, writing only on change. */
export function paintEntry(e: Entry, line: string, details: string, view: EntryView): void {
  setText(e.line, line);
  // The tooltip is on the cut-short text only, so a screen reader doesn't hear the line twice.
  fullText(e.line);
  setText(e.details, details);
  if (e.toggle.getAttribute('aria-expanded') !== view.ariaExpanded)
    e.toggle.setAttribute('aria-expanded', view.ariaExpanded);
  if (e.details.hidden !== view.detailsHidden) e.details.hidden = view.detailsHidden;
}
