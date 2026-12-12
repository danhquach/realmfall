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
