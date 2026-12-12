import { GOALS, goalProgress, nextGoal, type Realm } from '../core/realm.ts';
import { makeCollapsible } from './collapsible.ts';
import { el, panel, setText } from './dom.ts';
import { goalAttention } from './tilePrefs.ts';

/**
 * Builds the Goals panel (docs/design.md §10) inside `panels` once, and
 * returns the function that refreshes it from a realm: the "Next:" line and
 * every goal in order, with its progress or ✓. Like every tile it collapses (§14); it starts
 * collapsed and then its heading carries the "Next:" line.
 */
export function mountGoalsPanel(panels: HTMLElement): (realm: Realm) => void {
  const section = panel('Goals');
  section.classList.add('goals');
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
  section.append(next, note, list);
  const tile = makeCollapsible(section, 'goals');
  panels.append(section);

  return (realm) => {
    const text = nextGoal(realm);
    setText(next, text);
    tile.setAttention(goalAttention(text), true);
    goalProgress(realm).forEach((p, i) => {
      setText(rows[i]!, p.reached ? `✓ ${p.text}` : `${p.text}: ${p.count} / ${p.target}`);
    });
  };
}
