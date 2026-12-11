import type { SpriteName } from '../art/sprites.ts';

/** The sprite files, bundled by Vite. */
const urls = import.meta.glob<string>('../art/sprites/*.png', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** The bundled URL of a sprite's PNG (§15). */
export function spriteUrl(name: SpriteName): string {
  const url = urls[`../art/sprites/${name}.png`];
  if (!url) throw new Error(`sprite missing: ${name}`);
  return url;
}
