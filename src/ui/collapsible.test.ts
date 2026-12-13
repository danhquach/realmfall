/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../page.css', import.meta.url), 'utf8');

describe('the collapse toggle (§14)', () => {
  it('gives a touch screen its 44 px target without reaching below the heading', () => {
    const rule = /\.tile-toggle::after \{[^}]*?inset: (-?\d+)px (-?\d+)px (-?\d+)px;/.exec(css);
    expect(rule).not.toBeNull();
    const [top, , bottom] = [Number(rule![1]), Number(rule![2]), Number(rule![3])];
    // The heading is 24 px (1.5 line height at 15 px); the target is 44 px in all.
    expect(24 - top - bottom).toBeGreaterThanOrEqual(44);
    // Above it only as far as the tile's own padding on a touch screen, so a clipping column can't cut it.
    const pad = /\.panel \{\s*padding-top: (\d+)px;/.exec(css);
    expect(pad).not.toBeNull();
    expect(-top).toBeLessThanOrEqual(Number(pad![1]));
    // Below the heading only as far as the 8 px under it, so it never covers the tile's body.
    expect(-bottom).toBeGreaterThanOrEqual(0);
    expect(-bottom).toBeLessThanOrEqual(8);
  });
});
