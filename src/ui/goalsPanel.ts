import { GOALS, goalProgress, nextGoal, type Realm } from '../core/realm.ts';
import { el, panel, setText } from './dom.ts';

/**
 * Builds the Goals panel (docs/design.md §10) inside `panels` once, and
 * returns the function that refreshes it from a realm: the "Next:" line and
 * every goal in order, with its progress or ✓.
 */
export function mountGoalsPanel(panels: HTMLElement): (realm: Realm) => void {
  const section = panel('Goals');
  section.classList.add('goals');
  // The list folds away to the "Next:" line (§14), and starts folded.
  const toggle = el('button', 'fold');
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', 'goal-list');
  // The label stays "All goals"; aria-expanded and the mark say whether the list shows.
  const mark = el('span', 'mark');
  mark.setAttribute('aria-hidden', 'true');
  toggle.append(mark, 'All goals');
  const setOpen = (open: boolean) => {
    toggle.setAttribute('aria-expanded', String(open));
    mark.textContent = open ? '[−] ' : '[+] ';
    list.hidden = !open;
    note.hidden = !open;
  };
  toggle.addEventListener('click', () => setOpen(list.hidden === true));
  const heading = section.firstElementChild!;
  const head = el('div', 'panel-head');
  heading.replaceWith(head);
  head.append(heading, toggle);
  const next = el('p', 'next');
  const note = el('p', 'note', 'Suggestions only: nothing waits on a goal.');
  const list = el('ol', 'rows goal-list');
  // Keeps `list-style: none` from dropping the list's semantics in Safari.
  list.setAttribute('role', 'list');
  const rows = GOALS.map(() => {
    const li = el('li');
    list.append(li);
    return li;
  });

  list.id = 'goal-list';
  section.append(next, note, list);
  panels.append(section);
  setOpen(false);

  return (realm) => {
    setText(next, nextGoal(realm));
    goalProgress(realm).forEach((p, i) => {
      setText(rows[i]!, p.reached ? `✓ ${p.text}` : `${p.text}: ${p.count} / ${p.target}`);
    });
  };
}
