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
}

/**
 * Builds the one-column screen (docs/design.md §14) inside `root`, top to
 * bottom: the stores bar (it stays on screen while the page scrolls), notices,
 * the village banner, the lord's decisions, the village at work, Goals and the Chronicle.
 */
export function mountLayout(root: HTMLElement): Layout {
  root.classList.add('app');
  const header = el('header', 'status');
  const status = el('div', 'status-info');
  const tools = el('div', 'status-tools');
  header.append(status, tools);
  const notices = el('div', 'notices');
  const banner = el('div', 'banner');
  const actions = el('div', 'actions');
  const work = el('div', 'work');
  const goals = el('div', 'goals-area');
  const chronicle = el('div', 'chronicle-area');
  root.append(header, notices, banner, actions, work, goals, chronicle);
  // Notices float just under the stores bar, whatever its height (§14).
  new ResizeObserver(() =>
    root.style.setProperty('--bar-height', `${header.offsetHeight}px`),
  ).observe(header);
  return { status, tools, notices, banner, actions, work, goals, chronicle };
}
