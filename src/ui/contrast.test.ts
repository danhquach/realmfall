/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../page.css', import.meta.url), 'utf8');
const design = readFileSync(new URL('../../docs/design.md', import.meta.url), 'utf8');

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

const root = css.indexOf(':root');
const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
const darkEnd = css.indexOf('/* Elements given');
it('finds the theme blocks and the end of the dark one', () => {
  expect(root).toBeGreaterThanOrEqual(0);
  expect(darkAt).toBeGreaterThan(root);
  expect(darkEnd).toBeGreaterThan(darkAt);
});
const modes = {
  light: css.slice(root, darkAt),
  dark: css.slice(darkAt, darkEnd),
};
const palette = (block: string): Record<string, string> =>
  Object.fromEntries(
    [...block.matchAll(/--([a-z]+): (#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]),
  );

describe('text contrast (WCAG 2.1 AA, §14)', () => {
  it('keeps every theme colour in one place: the two blocks at the top', () => {
    const rest = css.slice(darkEnd);
    expect(rest).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('puts no text colour in the page but a theme variable', () => {
    for (const m of css.matchAll(/(?<![-\w])color:\s*([^;]+);/g)) {
      expect(m[1]!.trim()).toMatch(/^(var\(--(ink|muted|negative|bg)\)|inherit)$/);
    }
  });

  it("never dims text with opacity: only a locked building's sprite is faded", () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*\bopacity:[^{}]*)\}/g)].map((m) =>
      m[1]!.trim(),
    );
    expect(rules).toEqual(['.locked .sprite']);
  });

  for (const [mode, block] of Object.entries(modes)) {
    const p = palette(block);
    it(`${mode}: ink, muted and alert text are at least 4.5:1 on the background`, () => {
      for (const name of ['ink', 'muted', 'negative']) {
        expect(ratio(p[name]!, p.bg!), name).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${mode}: the inverted selection (bg on ink) is at least 4.5:1`, () => {
      expect(ratio(p.bg!, p.ink!)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: every trait tier colour in the design is at least 4.5:1`, () => {
      const col = mode === 'light' ? 1 : 2;
      const tiers = [
        ...design.matchAll(
          /^\| (?:Common|Fine|Noble|Royal|Mythic) \| \w+ `(#[0-9a-f]{6})` \/ `(#[0-9a-f]{6})`/gm,
        ),
      ];
      expect(tiers).toHaveLength(5);
      for (const t of tiers) expect(ratio(t[col]!, p.bg!), t[0]).toBeGreaterThanOrEqual(4.5);
    });
  }
});
