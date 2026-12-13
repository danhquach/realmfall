/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../page.css', import.meta.url), 'utf8');

describe('the stores bar boxes (§14)', () => {
  describe('two lines', () => {
    it('drops a hidden line, and an unshown military box takes no room', () => {
      expect(css).toMatch(/\.boxes\.military\[hidden\] \{\s*display: none;/);
      expect(css).toMatch(
        /\.box\[data-line='military'\]\[data-shown='false'\] \{\s*display: none;/,
      );
    });
    it('starts line 2 on a row of its own at every width', () => {
      // Outside any media query: a full-width flex row.
      expect(css).toMatch(/\n\.boxes\.military \{\s*display: flex;\s*flex: 0 0 100%;/);
      // On a phone: a grid spanning every column of the bar's grid, so it starts a new grid row.
      const phone = css.slice(css.indexOf('@media (max-width: 699px)'));
      expect(phone).toMatch(/\.box\[data-first='true'\] \{\s*grid-column: 1;/);
    });
  });

  describe('the player orders the boxes (§14)', () => {
    it('keeps a swipe on a box scrolling (the drag handler blocks it only once a box is picked up)', () => {
      const box = /\n\.box \{[^}]*\}/.exec(css)?.[0] ?? '';
      expect(box).toMatch(/touch-action: pan-y;/);
      expect(css).not.toMatch(/touch-action: none/);
      expect(css.match(/\n\.box \{/g)?.length).toBe(2); // the base rule and this one, never a third
    });
    it('shows the grab cursor only where a box can be dragged', () => {
      expect(css).toMatch(/\.box\[data-pinned='true'\] \{\s*cursor: default;/);
    });
    it('marks the picked-up box with an outline, which never changes its size', () => {
      const dragging = /\.box\.dragging \{[^}]*\}/.exec(css)?.[0] ?? '';
      expect(dragging).toMatch(/outline: 2px dashed/);
      expect(dragging).not.toMatch(/transform|position|width|height|margin/);
    });
    it('keeps Reset order out of the width of the New game column and in its own phone cell', () => {
      expect(css).toMatch(/\.reset-order \{\s*width: 0;\s*min-width: 100%;/);
      const phone = css.slice(css.indexOf('@media (max-width: 699px)'));
      expect(phone).toMatch(/\.status-tools \{\s*display: contents;/);
      expect(phone).toMatch(/\.new-game-button \{\s*grid-column: 3;\s*grid-row: 1;/);
    });
  });

  describe('the mood box shows its whole line (§14)', () => {
    it('is three boxes wide with a note that wraps, is never cut and has two lines of room', () => {
      expect(css).toMatch(/\.box\.mood \{\s*width: calc\(3 \* var\(--box-w\)/);
      const note = /\.box\.mood \.box-note \{[^}]*\}/.exec(css)?.[0] ?? '';
      expect(note).toMatch(/white-space: normal;/);
      expect(note).toMatch(/overflow: visible;/);
      expect(note).toMatch(/height: calc\(2em \* var\(--lh\)\);/);
    });
    it('does not clamp or ellipsize the mood note on a phone', () => {
      const phone = css.slice(css.indexOf('@media (max-width: 699px)'));
      const note = /\.box\.mood \.box-note \{[^}]*\}/.exec(phone)?.[0] ?? '';
      expect(note).not.toMatch(/line-clamp|ellipsis/);
      expect(note).toMatch(/height: 20px;/);
    });
  });

  describe('the Train button shows its whole reason (§14)', () => {
    it('wraps and is never cut with an ellipsis or kept on one line', () => {
      const order = /\.units \.order \{[^}]*\}/.exec(css)?.[0] ?? '';
      expect(order).toMatch(/white-space: normal;/);
      expect(order).toMatch(/min-height: calc\(2lh \+ 10px\);/);
      // A floor on the text box (the longest reason on two lines), plus the padding and border.
      expect(order).toMatch(/min-width: calc\(18ch \+ 22px\);/);
      expect(order).not.toMatch(/text-overflow|nowrap|overflow: hidden/);
    });
  });

  describe('the 700 to 719 px trim', () => {
    const block =
      /@media \(min-width: 700px\) and \(max-width: 719px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ??
      '';
    const px = (re: RegExp): number[] => {
      const m = re.exec(block);
      if (!m) throw new Error(`no match for ${String(re)}`);
      return m.slice(1).map(Number);
    };
    it('keeps --box-x equal to the padding and border of an unmarked and of a marked box', () => {
      const [boxX] = px(/--box-x: (\d+)px;/);
      // An unmarked box has a 1px border (the base rule); a marked one a 3px border and less padding.
      const [pad] = px(/\.box \{\s*padding: \d+px (\d+)px;/);
      const [markedPad] = px(/\.box:not\(\[data-state='ok'\]\) \{\s*padding: \d+(?:px)? (\d+)px;/);
      expect(2 * pad! + 2 * 1).toBe(boxX);
      expect(2 * markedPad! + 2 * 3).toBe(boxX);
    });
  });

  describe('contrast (WCAG 2.1 AA)', () => {
    const root = css.indexOf(':root');
    const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
    const darkEnd = css.indexOf('/* Elements given');
    it('finds both colour blocks in the CSS', () => {
      expect(root).toBeGreaterThanOrEqual(0);
      expect(darkAt).toBeGreaterThan(root);
      expect(darkEnd).toBeGreaterThan(darkAt);
    });
    const light = css.slice(root, darkAt);
    const dark = css.slice(darkAt, darkEnd);
    const colour = (block: string, name: string): string => {
      const m = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block);
      if (!m) throw new Error(`no --${name}`);
      return m[1]!;
    };
    const lum = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string): number => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };

    for (const [mode, block] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      it(`${mode}: every text colour is at least 4.5:1 and every state border at least 3:1`, () => {
        const bg = colour(block, 'bg');
        for (const text of ['ink', 'muted', 'negative']) {
          expect(ratio(colour(block, text), bg)).toBeGreaterThanOrEqual(4.5);
        }
        // The Full and Low borders are the ink colour and the Out border the alert colour.
        expect(ratio(colour(block, 'ink'), bg)).toBeGreaterThanOrEqual(3);
        expect(ratio(colour(block, 'negative'), bg)).toBeGreaterThanOrEqual(3);
      });
    }
  });
});
