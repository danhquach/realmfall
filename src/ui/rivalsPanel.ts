import {
  RIVAL_ACTIONS,
  conquerRival,
  payTribute,
  plunderRival,
  rivalViews,
  scoutRival,
  type Realm,
  type RivalAction,
} from '../core/realm.ts';
import { makeCollapsible } from './collapsible.ts';
import { button, el, fullText, panel, setEnabled, setLabel, setText } from './dom.ts';
import type { Act } from './realmPanels.ts';

/** What each button does to the rival its card shows now (§23). */
const DO: Record<RivalAction, (realm: Realm, id: number) => Realm> = {
  scout: scoutRival,
  tribute: payTribute,
  plunder: plunderRival,
  conquer: conquerRival,
};

/** The buttons' names for screen readers, whatever their label says. */
const NAME: Record<RivalAction, string> = {
  scout: 'Scout',
  tribute: 'Pay tribute to',
  plunder: 'Plunder',
  conquer: 'Conquer',
};

/**
 * Builds the Rivals tile (docs/design.md §14, §23) inside `parent` once, and returns the function that
 * refreshes it from a realm: a card per rival, always the same lines and buttons, each fact with the
 * year it was scouted or "?". A card keeps its place when its rival is conquered and replaced, and its
 * buttons are made once, so a focused one keeps focus.
 */
export function mountRivalsPanel(parent: HTMLElement, act: Act): (realm: Realm) => void {
  const section = panel('Rivals');
  section.classList.add('rivals');
  const heading = section.firstElementChild!;
  const status = el('p', 'note');
  const head = el('div', 'panel-head');
  heading.replaceWith(head);
  head.append(heading, status);
  const list = el('ul', 'cards');
  list.setAttribute('role', 'list');
  // One card per listed rival; the ids are filled in as the cards are drawn.
  const cards = [0, 1, 2].map(() => {
    const card = {
      id: -1,
      title: el('strong', 'card-title'),
      stance: el('span', 'stance'),
      army: el('p', 'fact two'),
      defences: el('p', 'fact'),
      stores: el('p', 'fact two'),
      chance: el('p', 'fact chance'),
      buttons: {} as Record<RivalAction, HTMLButtonElement>,
    };
    const actions = el('div', 'rival-actions');
    for (const a of RIVAL_ACTIONS) {
      const b = button('', () => card.id >= 0 && act((r) => DO[a](r, card.id)));
      card.buttons[a] = b;
      actions.append(b);
    }
    const li = el('li', 'card');
    const head = el('div', 'rival-head');
    head.append(card.title, card.stance);
    li.append(head, card.army, card.defences, card.stores, card.chance, actions);
    list.append(li);
    return card;
  });
  section.append(list);
  makeCollapsible(section, 'rivals');
  parent.append(section);

  return (realm) => {
    setText(status, realm.conquests === 0 ? 'None conquered' : `${realm.conquests} conquered`);
    rivalViews(realm).forEach((v, i) => {
      const card = cards[i];
      if (!card) return;
      card.id = v.id;
      setText(card.title, v.title);
      fullText(card.title);
      setText(card.stance, v.stance);
      for (const [line, text] of [
        [card.army, v.army],
        [card.defences, v.defences],
        [card.stores, v.stores],
        [card.chance, v.chance],
      ] as const) {
        setText(line, text);
        fullText(line);
      }
      for (const a of RIVAL_ACTIONS) {
        const b = card.buttons[a];
        const { label, block } = v.actions[a];
        // Like Train (§14): a button that can't be pressed says why on itself.
        setText(b, block ?? label);
        fullText(b);
        setLabel(b, `${NAME[a]} ${v.title.split(' · ')[0]}: ${b.textContent}`);
        setEnabled(b, block === null);
      }
    });
  };
}
