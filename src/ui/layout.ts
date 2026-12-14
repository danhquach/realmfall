import { el } from './dom.ts';

export interface Layout {
  /** The stores bar's content, left of its buttons. */
  status: HTMLElement;
  /** The stores bar's buttons at its right end. */
  tools: HTMLElement;
  /** The speed control's box (§14): in the stores bar's last row, and under the tab bar on a phone. */
  speed: HTMLElement;
  /** Notices under the stores bar; empty most of the time. */
  notices: HTMLElement;
  /** Your decisions, first: the Petitions tile. */
  petitions: HTMLElement;
  /** Your decisions, then: the Buildings tile, each building with its command. */
  buildings: HTMLElement;
  /** The village: the People tile, who does what. */
  people: HTMLElement;
  /** The Goals tile. */
  goals: HTMLElement;
  /** The Rivals tile (§23), over People. */
  rivals: HTMLElement;
  /** The Army tile (§21). */
  army: HTMLElement;
  /** The build queue tile. */
  queue: HTMLElement;
  /** The Log: event cards and lines (§13). */
  log: HTMLElement;
  /** Shows on the phone's Build tab how many petitions wait, from any tab (§14). */
  setWaiting(petitions: number): void;
  /** Shows on the phone's Log tab how many event cards wait, from any tab (§14). */
  setCardsWaiting(cards: number): void;
  /** Shows the phone's Build tab (the Buildings tile); no change to the other layouts. */
  showBuild(): void;
}

/** The phone layout's tabs (§14) and the areas each shows. */
const TABS = [
  { id: 'build', name: 'Build' },
  { id: 'realm', name: 'Realm' },
  { id: 'log', name: 'Log' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/**
 * Builds the screen (docs/design.md §14) inside `root`: the stores bar,
 * notices, the lord's decisions (Petitions, Buildings), the village (Rivals,
 * People, Goals, the Army, the build queue) and the Log. CSS lays them out to fit the
 * window: a dashboard of tiles on wide screens, columns on medium ones, and on
 * a phone a tab bar under the stores bar picks the part shown, each with the
 * full height. The page itself doesn't scroll; long lists scroll inside their
 * tiles. DOM order is the reading and keyboard order.
 */
export function mountLayout(root: HTMLElement): Layout {
  root.classList.add('app');
  const header = el('header', 'status');
  const status = el('div', 'status-info');
  const tools = el('div', 'status-tools');
  header.append(status, tools);
  const speed = el('div', 'speed-bar');
  header.append(speed);
  const notices = el('div', 'notices');

  const tabBar = el('nav', 'tabs');
  tabBar.setAttribute('aria-label', 'Show');
  const tabButtons = TABS.map(({ id, name }) => {
    const b = el('button', undefined, name);
    b.type = 'button';
    b.dataset.tab = id;
    b.addEventListener('click', () => show(id));
    tabBar.append(b);
    return b;
  });

  // Three areas: the lord's decisions (Petitions, Buildings); the village (Rivals, People, Goals, the Army
  // and the build queue); and the Log. On a wide screen Rivals, People and Goals scroll as one
  // column, the Army sits over the Log and the queue under the decisions and the village (§14).
  const actions = el('div', 'actions');
  const petitions = el('div', 'petitions-area');
  const buildings = el('div', 'buildings-area');
  actions.append(petitions, buildings);
  const village = el('div', 'village-area');
  const people = el('div', 'people-area');
  const goals = el('div', 'goals-area');
  const rivals = el('div', 'rivals-area');
  const army = el('div', 'army-area');
  const queue = el('div', 'queue-area');
  const tiles = el('div', 'village-tiles');
  tiles.append(rivals, people, goals);
  village.append(tiles, army, queue);
  const log = el('div', 'log-area');
  root.append(header, notices, tabBar, actions, village, log);

  // The speed control is the stores bar's last row, except on a phone (§14), where the bar is a fixed
  // grid with no room for it: there it sits under the tab bar, in a grid row of its own.
  const phone = matchMedia('(max-width: 699px)');
  function placeSpeed(): void {
    const focused = speed.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
    if (phone.matches) tabBar.after(speed);
    else header.append(speed);
    focused?.focus();
  }
  placeSpeed();

  function show(tab: Tab): void {
    root.dataset.tab = tab;
    for (const b of tabButtons) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  }
  show('build');
  // Crossing the phone breakpoint moves the speed control; narrowing to the phone layout also shows
  // the tab holding focus, so it isn't hidden.
  phone.addEventListener('change', (e) => {
    placeSpeed();
    if (!e.matches) return;
    const focused = document.activeElement;
    if (village.contains(focused)) show('realm');
    else if (log.contains(focused)) show('log');
    else if (actions.contains(focused)) show('build');
  });

  // Notices float just under the stores bar, whatever its height (§14).
  new ResizeObserver(() =>
    root.style.setProperty('--bar-height', `${header.offsetHeight}px`),
  ).observe(header);

  // A count on a tab, set from any tab: hidden at 0, and its label says what waits.
  function waitingBadge(tab: HTMLElement, name: string, one: string, many: string) {
    const badge = el('span', 'badge');
    badge.hidden = true;
    tab.append(badge);
    let waiting = -1;
    const set = (count: number): void => {
      if (count === waiting) return;
      waiting = count;
      badge.hidden = count === 0;
      badge.textContent = ` ${count}`;
      tab.setAttribute(
        'aria-label',
        count === 0 ? name : `${name}: ${count} ${count === 1 ? one : many}`,
      );
    };
    set(0);
    return set;
  }
  const setWaiting = waitingBadge(tabButtons[0]!, 'Build', 'decision waits', 'decisions wait');
  const setCardsWaiting = waitingBadge(tabButtons[2]!, 'Log', 'card waits', 'cards wait');

  return {
    status,
    tools,
    speed,
    notices,
    petitions,
    buildings,
    people,
    goals,
    rivals,
    army,
    queue,
    log,
    setWaiting,
    setCardsWaiting,
    showBuild: () => show('build'),
  };
}
