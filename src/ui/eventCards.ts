import { answerCard, CARD, type CardId, type CardView } from '../core/realm.ts';
import { button, el, fullText, setEnabled, setLabel, setText } from './dom.ts';
import type { Act } from './realmPanels.ts';

/** One event card (docs/design.md §12) as an entry of the Petitions tile's list (§14): the card it shows now and its lines. */
export interface EventCard {
  id: CardId | null;
  li: HTMLLIElement;
  title: HTMLElement;
  years: HTMLSpanElement;
  text: HTMLParagraphElement;
  options: HTMLButtonElement[];
}

/**
 * The tile's event card entries, one per place a card can open on, made once and reused so a focused
 * option button keeps focus (§14). Each is the same lines whatever the card: its title and the years
 * left, its text and its two options, each one button.
 */
export function makeEventCards(act: Act): EventCard[] {
  return Array.from({ length: CARD.maxOpen }, () => {
    const card: EventCard = {
      id: null,
      li: el('li', 'card event-card'),
      title: el('strong', 'card-title'),
      years: el('span', 'years'),
      text: el('p', 'card-text'),
      options: [0, 1].map((i) => {
        const btn = button('', () => card.id && act((r) => answerCard(r, card.id!, i as 0 | 1)));
        btn.classList.add('order');
        return btn;
      }),
    };
    const head = el('div', 'card-head');
    head.append(card.title, card.years);
    card.li.append(head, card.text, ...card.options);
    card.li.hidden = true;
    return card;
  });
}

/** Shows `view` on `card`, writing only on change. */
export function paintEventCard(card: EventCard, view: CardView): void {
  setText(card.title, view.title);
  fullText(card.title);
  setText(card.years, `${view.years} ${view.years === 1 ? 'year' : 'years'} left`);
  setText(card.text, view.text);
  fullText(card.text);
  view.options.forEach((o, k) => {
    const btn = card.options[k]!;
    // Like Train (§21): an option that can't be chosen says why on itself; the tooltip has it all.
    const mark = o.isDefault ? ' (default)' : '';
    setText(btn, `${o.label}: ${o.block ?? o.effect}${mark}`);
    const whole = `${o.label}: ${o.effect}${mark}${o.block ? `, but ${o.block}` : ''}`;
    if (btn.title !== whole) btn.title = whole;
    setLabel(btn, `${view.title}: ${whole}`);
    setEnabled(btn, o.block === null);
  });
}
