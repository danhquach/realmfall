// Writes src/art/sprites/<name>.png from the grids in src/art/sprites.ts
// (docs/design.md §15). Run with `npm run sprites` after changing a sprite; it
// needs Node 22.6 or later, which can run TypeScript. A unit test checks the PNGs match.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SPRITE_NAMES, encodeSprite } from '../src/art/sprites.ts';

const dir = new URL('../src/art/sprites/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const name of SPRITE_NAMES) writeFileSync(new URL(`${name}.png`, dir), encodeSprite(name));
console.log(`Wrote ${SPRITE_NAMES.length} sprites.`);
