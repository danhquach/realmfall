import { el } from './dom.ts';

export interface Layout {
  /** The stores bar's content, left of its buttons. */
  status: HTMLElement;
  /** The stores bar's buttons at its right end. */
  tools: HTMLElement;
  /** Notices under the stores bar; empty most of the time. */
  notices: HTMLElement;
  /** Your decisions, first: the Petitions tile, which also holds the event cards (§12). */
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
  /** The Chronicle. */
  chronicle: HTMLElement;
  /** Shows on the phone tab bar how many petitions and event cards wait, from any tab (§14). */
  setWaiting(decisions: number): void;
  /** Shows the phone's Build tab (the Buildings tile); no change to the other layouts. */
  showBuild(): void;
}

/** The phone layout's tabs (§14) and the areas each shows. */
const TABS = [
  { id: 'build', name: 'Build' },
  { id: 'realm', name: 'Realm' },
  { id: 'chronicle', name: 'Chronicle' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/**
 * Builds the screen (docs/design.md §14) inside `root`: the stores bar,
 * notices, the lord's decisions (Petitions, Buildings), the village (Rivals,
 * People, Goals, the Army, the build queue) and the Chronicle. CSS lays them out to fit the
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
  const badge = el('span', 'badge');
  badge.hidden = true;
  const buildTab = tabButtons[0]!;
  buildTab.append(badge);

  // Three areas: the lord's decisions (Petitions, Buildings); the village (Rivals, People, Goals, the Army
  // and the build queue); and the Chronicle. On a wide screen Rivals, People and Goals scroll as one
  // column, the Army sits over the Chronicle and the queue under the decisions and the village (§14).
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
  const chronicle = el('div', 'chronicle-area');
  root.append(header, notices, tabBar, actions, village, chronicle);

  function show(tab: Tab): void {
    root.dataset.tab = tab;
    for (const b of tabButtons) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  }
  show('build');
  // Narrowing the window to the phone layout shows the tab holding focus, so it isn't hidden.
  matchMedia('(max-width: 699px)').addEventListener('change', (e) => {
    if (!e.matches) return;
    const focused = document.activeElement;
    if (village.contains(focused)) show('realm');
    else if (chronicle.contains(focused)) show('chronicle');
    else if (actions.contains(focused)) show('build');
  });

  // Notices float just under the stores bar, whatever its height (§14).
  new ResizeObserver(() =>
    root.style.setProperty('--bar-height', `${header.offsetHeight}px`),
  ).observe(header);

  let waiting = -1;
  function setWaiting(decisions: number): void {
    if (decisions === waiting) return;
    waiting = decisions;
    badge.hidden = decisions === 0;
    badge.textContent = ` ${decisions}`;
    buildTab.setAttribute(
      'aria-label',
      decisions === 0
        ? 'Build'
        : `Build: ${decisions} ${decisions === 1 ? 'decision waits' : 'decisions wait'}`,
    );
  }
  setWaiting(0);

  return {
    status,
    tools,
    notices,
    petitions,
    buildings,
    people,
    goals,
    rivals,
    army,
    queue,
    chronicle,
    setWaiting,
    showBuild: () => show('build'),
  };
}
