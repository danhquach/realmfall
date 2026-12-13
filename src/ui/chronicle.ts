import {
  CHRONICLE_KINDS,
  chronicleView,
  type ChronicleEntry,
  type ChronicleKind,
  type Realm,
} from '../core/realm.ts';
import { makeCollapsible } from './collapsible.ts';

const KIND_NAMES: Record<ChronicleKind, string> = {
  petitions: 'Petitions',
  commands: 'Commands',
  events: 'Events',
  buildings: 'Buildings',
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
 * Builds the Chronicle pane (docs/design.md §13, §14) inside `root` once, and
 * returns the function that refreshes it from a realm, newest line first.
 * A row of toggles, one per kind, hides and shows lines; filtering is a view
 * setting only. The lines scroll inside a pane of fixed size, so a new line
 * never moves the rest of the screen; while the player reads older lines, new
 * ones don't move the view, and an "N new" button goes back to the newest.
 * The redraw runs every frame, so it does no work while the Chronicle is
 * unchanged and otherwise adds only the new lines; the list never holds more
 * lines than the Chronicle does (CHRONICLE_MAX).
 */
export function mountChronicle(root: HTMLElement): (realm: Realm) => void {
  const section = document.createElement('section');
  section.className = 'panel chronicle';
  const heading = document.createElement('h2');
  heading.id = 'chronicle-heading';
  heading.textContent = 'Chronicle';
  const filters = document.createElement('div');
  filters.className = 'filters';
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Show lines about');
  const empty = document.createElement('p');
  empty.className = 'note';
  empty.textContent = 'Nothing has happened yet.';
  const list = document.createElement('ol');
  // list-style: none drops list semantics in Safari; the role restores them.
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Chronicle lines');
  // The lines scroll here; the heading, toggles and "N new" stay put above them.
  const scroller = document.createElement('div');
  scroller.className = 'chronicle-scroll';
  scroller.setAttribute('role', 'region');
  scroller.setAttribute('aria-labelledby', heading.id);
  // Scrollable, so keyboard players can scroll it too.
  scroller.tabIndex = 0;
  scroller.append(empty, list);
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
  head.className = 'chronicle-head';
  head.append(heading, fresh);
  section.append(head, filters, scroller, live);
  makeCollapsible(section, 'chronicle');
  root.append(section);

  /** Shown lines added while the player was reading older ones. */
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

  const shownKinds = new Set<ChronicleKind>(CHRONICLE_KINDS);
  // The buttons are built once and only their state changes, so they keep
  // focus through the per-frame redraw.
  for (const kind of CHRONICLE_KINDS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    // The mark repeats aria-pressed for sighted players, so state is not colour alone.
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.setAttribute('aria-hidden', 'true');
    btn.append(mark, KIND_NAMES[kind]);
    const sync = () => {
      const on = shownKinds.has(kind);
      btn.setAttribute('aria-pressed', String(on));
      mark.textContent = on ? '[x] ' : '[ ] ';
    };
    sync();
    btn.addEventListener('click', () => {
      if (!shownKinds.delete(kind)) shownKinds.add(kind);
      sync();
      draw(shown, true);
    });
    filters.append(btn);
  }

  let shown: ChronicleEntry[] = [];
  // The list item of every entry currently in the list.
  let items = new Map<ChronicleEntry, HTMLLIElement>();
  const add = (entry: ChronicleEntry) => {
    const li = line(entry);
    items.set(entry, li);
    return li;
  };

  function draw(entries: ChronicleEntry[], refilter: boolean): void {
    // Entries are shared between realms, so the newest shown line is found by
    // identity. When it's gone (a whole Chronicle's worth of lines at once, or
    // a different realm) or the filters changed, redraw from scratch.
    const last = shown.at(-1);
    const from = last ? entries.lastIndexOf(last) + 1 : 0;
    if (refilter || (last && from === 0)) {
      items = new Map();
      list.replaceChildren(...chronicleView(entries, shownKinds).map(add));
      scroller.scrollTop = 0;
      unread = 0;
      // Another realm, or a whole Chronicle at once: nothing pending is news any more.
      if (!refilter) {
        unsaid = 0;
        live.textContent = '';
      }
    } else {
      // Lines past the cap leave the Chronicle from the oldest end.
      for (const old of shown) {
        if (old === entries[0]) break;
        items.get(old)?.remove();
        items.delete(old);
      }
      const added = chronicleView(entries.slice(from), shownKinds);
      // Reading older lines: keep them where they are as new ones arrive on top.
      const reading = scroller.scrollTop > 2;
      const before = list.offsetHeight;
      list.prepend(...added.map(add));
      if (reading && added.length > 0) {
        scroller.scrollTop += list.offsetHeight - before;
        unread += added.length;
      }
      // The lines already there when the pane first draws aren't news.
      if (added.length > 0 && last) {
        unsaid += added.length;
        newest = added[0]!.text;
      }
    }
    showUnread();
    const none = list.childElementCount === 0;
    if (entries.length === 0) empty.textContent = 'Nothing has happened yet.';
    else if (shownKinds.size === 0) empty.textContent = 'Every kind is turned off.';
    else empty.textContent = 'No lines match the filters.';
    empty.hidden = !none;
    list.hidden = none;
    shown = entries;
  }

  /** Sums up the new lines for screen readers once the last summary is old enough, checked every frame. */
  function announce(): void {
    const now = performance.now();
    if (unsaid === 0 || now - said < ANNOUNCE_EVERY) return;
    live.textContent =
      unsaid === 1 ? `Chronicle: ${newest}` : `Chronicle: ${unsaid} new lines. Latest: ${newest}`;
    unsaid = 0;
    said = now;
  }

  return (realm) => {
    if (realm.chronicle !== shown) draw(realm.chronicle, false);
    announce();
  };
}
