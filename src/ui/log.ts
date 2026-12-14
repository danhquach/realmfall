import {
  CARD,
  cardViews,
  chronicleView,
  emptySlots,
  slotPetitions,
  type ChronicleEntry,
  type ChronicleKind,
  type CardId,
  type Realm,
} from '../core/realm.ts';
import {
  LOG_TOGGLES,
  loadLogFilters,
  saveLogFilters,
  type LogToggle,
} from '../storage/logFilters.ts';
import { makeCollapsible } from './collapsible.ts';
import { el, keepFocus, setText } from './dom.ts';
import { repaintExpanded, toggleExpanded } from './entryText.ts';
import { eventKey, makeEventCards, paintEventCard } from './eventCards.ts';
import type { Layout } from './layout.ts';
import { cardsWaitingText, newLinesSummary } from './logText.ts';
import type { Act } from './realmPanels.ts';

const TOGGLE_NAMES: Record<LogToggle, string> = {
  cards: 'Event cards',
  petitions: 'Petitions',
  commands: 'Commands',
  buildings: 'Buildings',
  events: 'Events',
  army: 'Army',
  away: 'Away',
  realm: 'Realm',
};

function line(entry: ChronicleEntry): HTMLLIElement {
  const li = document.createElement('li');
  const year = document.createElement('span');
  year.className = 'year';
  year.textContent = `Year ${entry.year}`;
  li.append(year, ' ', entry.text);
  return li;
}

/** Least time between two announcements of new lines to screen readers, in ms. */
const ANNOUNCE_EVERY = 5000;

/**
 * Builds the Log tile (docs/design.md §13, §14) in the layout once, and returns the function that
 * refreshes it from a realm. The open event cards (§12) sit at the top, with their answer buttons;
 * under them the lines, newest first. A row of toggles, Event cards and one per kind of line, hides
 * and shows them; filtering is a view setting only, saved apart from the game. The tile has a fixed
 * size and everything scrolls inside it, so a new line never moves the rest of the screen; while the
 * player reads further down, new lines and cards don't move the view, and an "N new" button goes
 * back to the top. While the cards are hidden the heading says how many wait. The redraw runs
 * every frame, so it does no work while the Log is unchanged and otherwise adds only the new lines;
 * the list never holds more lines than the realm's log does (CHRONICLE_MAX).
 */
export function mountLog(layout: Layout, act: Act): (realm: Realm) => void {
  const filters = loadLogFilters();
  const shownKinds = new Set<ChronicleKind>(
    LOG_TOGGLES.filter((t): t is ChronicleKind => t !== 'cards' && filters[t]),
  );

  const section = document.createElement('section');
  section.className = 'panel log';
  const heading = document.createElement('h2');
  heading.id = 'log-heading';
  heading.textContent = 'Log';
  const waiting = el('span', 'cards-waiting');
  const filtersRow = document.createElement('div');
  filtersRow.className = 'filters';
  filtersRow.setAttribute('role', 'group');
  filtersRow.setAttribute('aria-label', 'Show');
  filtersRow.id = 'log-filters';
  // Folded away until the player opens it, so the cards and lines keep the room.
  filtersRow.hidden = true;
  const showBtn = el('button', 'show-toggle');
  showBtn.type = 'button';
  showBtn.setAttribute('aria-expanded', 'false');
  showBtn.setAttribute('aria-controls', filtersRow.id);
  const empty = document.createElement('p');
  empty.className = 'note';
  empty.textContent = 'Nothing has happened yet.';
  const list = document.createElement('ol');
  // list-style: none drops list semantics in Safari; the role restores them.
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Log lines');
  // The open event cards: one entry per place a card can open on, made once so a focused option keeps focus.
  const cardList = el('ul', 'cards log-cards');
  cardList.setAttribute('role', 'list');
  cardList.setAttribute('aria-label', 'Event cards');
  // Which cards are expanded: UI-only, by entry key, never saved (§14).
  const openEntries = new Set<string>();
  let lastRealm: Realm | null = null;
  const cards = makeEventCards(act, (key) => {
    toggleExpanded(openEntries, key);
    if (lastRealm) keepView(() => paintCards(lastRealm!));
  });
  cardList.append(...cards.map((c) => c.li));
  // The cards and the lines scroll here; the heading, toggles and "N new" stay put above them.
  const scroller = document.createElement('div');
  scroller.className = 'log-scroll';
  scroller.setAttribute('role', 'region');
  scroller.setAttribute('aria-labelledby', heading.id);
  // Scrollable, so keyboard players can scroll it too.
  scroller.tabIndex = 0;
  scroller.append(cardList, empty, list);
  const fresh = document.createElement('button');
  fresh.type = 'button';
  fresh.className = 'fresh';
  // Keeps its place while hidden, so showing it moves nothing.
  fresh.style.visibility = 'hidden';
  // New lines, summed up for screen readers at most every few seconds, not one by one.
  const live = document.createElement('p');
  live.className = 'visually-hidden';
  live.setAttribute('aria-live', 'polite');
  const head = document.createElement('div');
  head.className = 'log-head';
  head.append(heading, waiting, showBtn, fresh);
  section.append(head, filtersRow, scroller, live);
  const tile = makeCollapsible(section, 'log');
  layout.log.append(section);

  /** Shown lines added while the player was reading further down. */
  let unread = 0;
  /** New lines not yet announced, the newest of them, and when the last announcement was. */
  let unsaid = 0;
  let newest = '';
  let said = -Infinity;
  const showUnread = () => {
    fresh.style.visibility = unread > 0 ? 'visible' : 'hidden';
    fresh.textContent = `${unread} new`;
    fresh.setAttribute(
      'aria-label',
      `${unread} new ${unread === 1 ? 'line' : 'lines'}: go to the newest`,
    );
  };
  fresh.addEventListener('click', () => {
    scroller.scrollTop = 0;
    unread = 0;
    showUnread();
    scroller.focus();
  });
  scroller.addEventListener('scroll', () => {
    if (scroller.scrollTop > 2 || unread === 0) return;
    unread = 0;
    showUnread();
  });

  let filtersOpen = false;
  // The folded toggles' button says how many are on, so a hidden kind is never a surprise.
  const syncShow = () => {
    const on = LOG_TOGGLES.filter((t) => filters[t]).length;
    showBtn.textContent = `${filtersOpen ? '▾' : '▸'} Show: ${on} of ${LOG_TOGGLES.length}`;
  };
  syncShow();
  // The buttons are built once and only their state changes, so they keep
  // focus through the per-frame redraw.
  for (const toggle of LOG_TOGGLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    // The mark repeats aria-pressed for sighted players, so state is not colour alone.
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.setAttribute('aria-hidden', 'true');
    btn.append(mark, TOGGLE_NAMES[toggle]);
    const sync = () => {
      btn.setAttribute('aria-pressed', String(filters[toggle]));
      mark.textContent = filters[toggle] ? '[x] ' : '[ ] ';
      syncShow();
    };
    sync();
    btn.addEventListener('click', () => {
      filters[toggle] = !filters[toggle];
      if (toggle !== 'cards') {
        if (filters[toggle]) shownKinds.add(toggle);
        else shownKinds.delete(toggle);
      }
      saveLogFilters(filters);
      sync();
      if (toggle === 'cards') {
        if (lastRealm) paintCards(lastRealm);
      } else draw(shown, true);
    });
    filtersRow.append(btn);
  }

  showBtn.addEventListener('click', () => {
    filtersOpen = !filtersOpen;
    filtersRow.hidden = !filtersOpen;
    showBtn.setAttribute('aria-expanded', String(filtersOpen));
    syncShow();
  });

  // Seats the open cards (§12, §14) so none swaps under the pointer; one group of CARD.maxOpen places.
  let slots = emptySlots<CardId>([CARD.maxOpen]);
  const hovers = matchMedia('(hover: hover)').matches;
  function paintCards(realm: Realm): void {
    const views = cardViews(realm);
    const byId = new Map(views.map((v) => [v.id, v]));
    const open = views.map((v) => eventKey(v.id));
    slots = slotPetitions<CardId>(
      slots,
      views.map((v) => v.id),
      () => 0,
      !cardList.matches(hovers ? ':hover, :focus-within' : ':focus-within'),
      performance.now(),
    );
    cards.forEach((card, i) => {
      const id = slots.slots[0]![i] ?? null;
      if (card.id && card.id !== id && !byId.has(card.id)) keepFocus(card.li, scroller);
      card.id = id;
      const view = id ? byId.get(id) : undefined;
      card.li.hidden = i >= slots.shown[0]!;
      card.li.classList.toggle('closed', !view);
      card.li.inert = !view;
      if (view) paintEventCard(card, view, repaintExpanded(openEntries, open, eventKey(view.id)));
    });
    const none = slots.shown[0] === 0 || !filters.cards;
    if (cardList.hidden !== none) cardList.hidden = none;
    layout.setCardsWaiting(views.length);
    setText(waiting, cardsWaitingText(views.length, filters.cards));
    tile.setAttention(views.length > 0 ? ` · ${cardsWaitingText(views.length, false)}` : '');
  }

  let shown: ChronicleEntry[] = [];
  // The list item of every entry currently in the list.
  let items = new Map<ChronicleEntry, HTMLLIElement>();
  const add = (entry: ChronicleEntry) => {
    const li = line(entry);
    items.set(entry, li);
    return li;
  };

  /** Redraws the lines; true when the list was rebuilt (and so is back at the top). */
  function draw(entries: ChronicleEntry[], refilter: boolean): boolean {
    // Entries are shared between realms, so the newest shown line is found by
    // identity. When it's gone (a whole log's worth of lines at once, or
    // a different realm) or the filters changed, redraw from scratch.
    const last = shown.at(-1);
    const from = last ? entries.lastIndexOf(last) + 1 : 0;
    const rebuild = refilter || (last !== undefined && from === 0);
    if (rebuild) {
      items = new Map();
      list.replaceChildren(...chronicleView(entries, shownKinds).map(add));
      scroller.scrollTop = 0;
      unread = 0;
      // Another realm, or a whole log at once: nothing pending is news any more.
      if (!refilter) {
        unsaid = 0;
        live.textContent = '';
      }
    } else {
      // Lines past the cap leave the log from the oldest end.
      for (const old of shown) {
        if (old === entries[0]) break;
        items.get(old)?.remove();
        items.delete(old);
      }
      const added = chronicleView(entries.slice(from), shownKinds);
      list.prepend(...added.map(add));
      // Reading further down: new lines arrive on top, and the view is kept where it is (keepView).
      if (scroller.scrollTop > 2) unread += added.length;
      // The lines already there when the tile first draws aren't news.
      if (added.length > 0 && last) {
        unsaid += added.length;
        newest = added[0]!.text;
      }
    }
    showUnread();
    const none = list.childElementCount === 0;
    if (entries.length === 0) empty.textContent = 'Nothing has happened yet.';
    else if (shownKinds.size === 0) empty.textContent = 'Every kind of line is turned off.';
    else empty.textContent = 'No lines match the toggles.';
    empty.hidden = !none;
    list.hidden = none;
    shown = entries;
    return rebuild;
  }

  /** Runs `change`, which may add to the top of the scroller, and keeps what the player is reading where it was. */
  function keepView(change: () => void): void {
    const reading = scroller.scrollTop > 2;
    const before = scroller.scrollHeight;
    change();
    const grew = scroller.scrollHeight - before;
    if (reading && scroller.scrollTop > 2 && grew !== 0) scroller.scrollTop += grew;
  }

  /** Sums up the new lines for screen readers once the last summary is old enough, checked every frame. */
  function announce(): void {
    const now = performance.now();
    if (unsaid === 0 || now - said < ANNOUNCE_EVERY) return;
    live.textContent = newLinesSummary(unsaid, newest);
    unsaid = 0;
    said = now;
  }

  return (realm) => {
    lastRealm = realm;
    keepView(() => {
      paintCards(realm);
      if (realm.chronicle !== shown) draw(realm.chronicle, false);
    });
    announce();
  };
}
