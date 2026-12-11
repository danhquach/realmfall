import { el } from './dom.ts';

export interface Layout {
  /** The stores bar's content, left of its buttons. */
  status: HTMLElement;
  /** The stores bar's buttons at its right end. */
  tools: HTMLElement;
  /** Notices under the stores bar; empty most of the time. */
  notices: HTMLElement;
  /** The village banner. */
  banner: HTMLElement;
  /** Your decisions: petitions and Commands, where the lord acts. */
  actions: HTMLElement;
  /** The village at work: who does what, people's own sites and the build queue. */
  work: HTMLElement;
  /** The Goals panel. */
  goals: HTMLElement;
  /** The Chronicle. */
  chronicle: HTMLElement;
  /** Shows on the phone tab bar how many petitions wait, from any tab (§14). */
  setWaiting(petitions: number): void;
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
 * notices, the lord's decisions, the village (banner, Goals and the village
 * at work) and the Chronicle. CSS lays them out to fit the window: columns on
 * wide screens, and on a phone a tab bar under the stores bar picks the part
 * shown, each with the full height. The page itself doesn't scroll; long
 * lists scroll inside their panels. DOM order is the reading and keyboard order.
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

  // Three areas: the lord's decisions; the village (its banner, Goals and the village at work,
  // one scroll); and the Chronicle.
  const actions = el('div', 'actions');
  const village = el('div', 'village-area');
  const banner = el('div', 'banner');
  const work = el('div', 'work');
  const goals = el('div', 'goals-area');
  village.append(banner, goals, work);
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
  function setWaiting(petitions: number): void {
    if (petitions === waiting) return;
    waiting = petitions;
    badge.hidden = petitions === 0;
    badge.textContent = ` ${petitions}`;
    buildTab.setAttribute(
      'aria-label',
      petitions === 0
        ? 'Build'
        : `Build: ${petitions} ${petitions === 1 ? 'petition waits' : 'petitions wait'}`,
    );
  }
  setWaiting(0);

  return { status, tools, notices, banner, actions, work, goals, chronicle, setWaiting };
}
