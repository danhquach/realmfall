import { loadPref } from '../storage/prefs.ts';
import { el, setText } from './dom.ts';
import { TILE_PREF_KEY, parseTileState, pressTile, toggleView, type TileId } from './tilePrefs.ts';

export interface Collapsible {
  /**
   * Writes what needs attention beside the heading, shown only while the tile is collapsed.
   * `cut`: the text can be cut short in its row, so while it shows it also becomes the tooltip.
   */
  setAttention(text: string, cut?: boolean): void;
  /** Expands the tile if it is collapsed, saving that like a press on its toggle. */
  open(): void;
}

/**
 * Makes `section` (a tile with an h2) collapse and expand (docs/design.md §14): the heading gets a
 * real toggle button (aria-expanded, aria-controls) and everything after the heading row goes
 * into a body that a collapsed tile hides. The state is read from storage when the tile is made.
 * A press flips what this tab shows for its tile and reads the saved state again for the other
 * tiles (pressTile), so it never undoes another tab's change to them. Call it once the tile's content is built.
 */
export function makeCollapsible(section: HTMLElement, id: TileId): Collapsible {
  const h2 = section.querySelector('h2')!;
  let head: HTMLElement = h2;
  while (head.parentElement !== section) head = head.parentElement!;
  const body = el('div', 'tile-body');
  body.id = `tile-${id}`;
  while (head.nextSibling) body.append(head.nextSibling);
  section.append(body);

  const name = h2.textContent ?? '';
  const toggle = el('button', 'tile-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', body.id);
  const mark = el('span', 'mark');
  mark.setAttribute('aria-hidden', 'true');
  toggle.append(mark, name);
  const attention = el('span', 'attention');
  h2.replaceChildren(toggle, attention);

  let collapsed = false;
  const set = (value: boolean): void => {
    collapsed = value;
    const view = toggleView(value);
    section.classList.toggle('collapsed', value);
    toggle.setAttribute('aria-expanded', view.ariaExpanded);
    mark.textContent = view.mark;
  };
  set(loadPref(TILE_PREF_KEY, parseTileState)[id]);
  toggle.addEventListener('click', () => {
    set(pressTile(id, collapsed));
  });

  return {
    open() {
      if (collapsed) set(pressTile(id, true));
    },
    setAttention(text, cut = false) {
      setText(attention, text);
      // Only text that can be cut short needs its whole text as a tooltip, and only while it shows.
      if (!cut || !collapsed) return;
      const whole = text.replace(/^ · /, '');
      if (attention.title !== whole) attention.title = whole;
    },
  };
}
