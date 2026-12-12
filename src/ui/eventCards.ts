import { answerCard, CARD, type CardId, type CardView } from '../core/realm.ts';
import { button, setEnabled } from './dom.ts';
import { makeEntry, paintEntry, setIcon, type Entry } from './entry.ts';
import { eventDetails, eventLine, optionName, type EntryView } from './entryText.ts';
import type { Act } from './realmPanels.ts';

/** One event card (docs/design.md §12) as a one-line entry of the Petitions tile's list (§14): the card it shows now. */
export interface EventCard extends Entry {
  id: CardId | null;
  options: HTMLButtonElement[];
}

/** The key an expanded card is remembered by (UI-only, §14). */
export const eventKey = (id: CardId): string => `event:${id}`;

/**
 * The tile's event card entries, one per place a card can open on, made once and reused so a focused
 * option button keeps focus (§14). Each is one line, its title and the years left, with one icon button
 * per option; pressing the line shows its text and each option written out.
 */
export function makeEventCards(act: Act, toggle: (key: string) => void): EventCard[] {
  return Array.from({ length: CARD.maxOpen }, () => {
    const entry = makeEntry('event-card', () => card.id && toggle(eventKey(card.id)));
    const card: EventCard = {
      ...entry,
      id: null,
      options: [0, 1].map((i) =>
        button('', () => card.id && act((r) => answerCard(r, card.id!, i as 0 | 1))),
      ),
    };
    card.controls.append(...card.options);
    return card;
  });
}

/** Shows `view` on `card`, writing only on change. */
export function paintEventCard(card: EventCard, view: CardView, expanded: EntryView): void {
  paintEntry(card, eventLine(view), eventDetails(view), expanded);
  view.options.forEach((o, k) => {
    const btn = card.options[k]!;
    // An option that can't be chosen says why in its tooltip and label (§14); its icon is greyed.
    setIcon(btn, String(k + 1), `${view.title}: ${optionName(o)}`);
    setEnabled(btn, o.block === null);
  });
}
