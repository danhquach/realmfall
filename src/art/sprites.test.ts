import { describe, expect, it } from 'vitest';
import { CONSTRUCTIONS } from '../core/realm.ts';
import { PALETTE, SPRITE_NAMES, TILE, encodeSprite, spritePixels } from './sprites.ts';

/** The committed PNGs, as data URLs. */
const files = import.meta.glob<string>('./sprites/*.png', {
  query: '?inline',
  import: 'default',
  eager: true,
});
const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

/** The bytes of a committed sprite. */
function png(name: string): Uint8Array {
  const url = files[`./sprites/${name}.png`];
  if (!url) throw new Error(`no ${name}.png`);
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
}

interface Chunk {
  type: string;
  data: Uint8Array;
  crcOk: boolean;
}

/** CRC-32 written independently of the encoder (table-driven). */
const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = ~0;
  for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8);
  return ~c >>> 0;
};

function chunks(bytes: Uint8Array): Chunk[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Chunk[] = [];
  for (let at = 8; at < bytes.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    const crcOk = view.getUint32(at + 8 + length) === crc(bytes.subarray(at + 4, at + 8 + length));
    out.push({ type, data, crcOk });
    at += 12 + length;
  }
  return out;
}

/**
 * Inflates a zlib stream of stored blocks, which is all the encoder writes. A
 * compressed block fails the "stored block" check below: if the encoder ever
 * compresses, decode with a real inflater here.
 */
function inflateStored(z: Uint8Array): Uint8Array {
  expect(z[0]! & 0x0f).toBe(8); // deflate
  const out: number[] = [];
  let at = 2;
  for (;;) {
    const head = z[at]!;
    expect(head >> 1).toBe(0); // stored block
    const len = z[at + 1]! | (z[at + 2]! << 8);
    out.push(...z.subarray(at + 5, at + 5 + len));
    at += 5 + len;
    if (head & 1) break;
  }
  return Uint8Array.from(out);
}

/** The RGBA pixels a committed PNG decodes to. */
function decode(bytes: Uint8Array): Uint8Array {
  const raw = inflateStored(chunks(bytes).find((c) => c.type === 'IDAT')!.data);
  const stride = 1 + TILE * 4;
  const px = new Uint8Array(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    expect(raw[y * stride]).toBe(0); // filter: none
    px.set(raw.subarray(y * stride + 1, (y + 1) * stride), y * TILE * 4);
  }
  return px;
}

const hex = (px: Uint8Array, i: number) =>
  '#' + [...px.subarray(i, i + 3)].map((b) => b.toString(16).padStart(2, '0')).join('');

describe('sprite set (design §15)', () => {
  it('has a sprite for every row of the Buildings tile (§14)', () => {
    for (const c of CONSTRUCTIONS) expect(SPRITE_NAMES).toContain(c);
  });

  it('has a sprite for everything the village shows, and nothing else', () => {
    expect([...SPRITE_NAMES].sort()).toEqual(
      [
        'house',
        'wheatFarm',
        'orchard',
        'hopFarm',
        'horsePasture',
        'camp',
        'mill',
        'bakery',
        'brewery',
        'mine',
        'blacksmith',
        'quarry',
        'storehouse',
        'tavern',
        'chapel',
        'market',
        'well',
        'barracks',
        'fletcher',
        'armory',
        'stable',
        'wall',
        'site',
        'villager',
        'ground',
        'tree',
      ].sort(),
    );
    expect(Object.keys(files).sort()).toEqual(SPRITE_NAMES.map((n) => `./sprites/${n}.png`).sort());
  });

  it("uses the design's 16-colour palette", () => {
    const listed = design.match(/^- \*\*One palette\*\*[\s\S]*?(?=^- )/m)![0];
    expect(listed.match(/#[0-9a-f]{6}/g)).toEqual([...PALETTE]);
  });

  it.each(SPRITE_NAMES)('%s.png matches its grid (run npm run sprites after a change)', (name) => {
    expect(png(name)).toEqual(encodeSprite(name));
  });

  it.each(SPRITE_NAMES)('%s.png is a 16 × 16 RGBA PNG with no metadata', (name) => {
    const bytes = png(name);
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const list = chunks(bytes);
    // Only the image itself: no text, time, physical-size or software chunk.
    expect(list.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    expect(list.every((c) => c.crcOk)).toBe(true);
    const ihdr = new DataView(list[0]!.data.buffer, list[0]!.data.byteOffset, 13);
    expect([ihdr.getUint32(0), ihdr.getUint32(4)]).toEqual([TILE, TILE]);
    expect([...list[0]!.data.subarray(8)]).toEqual([8, 6, 0, 0, 0]);
  });

  it.each(SPRITE_NAMES)('%s.png draws only palette colours, fully opaque or clear', (name) => {
    const px = decode(png(name));
    expect(px).toEqual(spritePixels(name));
    for (let i = 0; i < px.length; i += 4) {
      expect([0, 255]).toContain(px[i + 3]);
      if (px[i + 3] === 255) expect(PALETTE).toContain(hex(px, i));
      else expect([...px.subarray(i, i + 3)]).toEqual([0, 0, 0]);
    }
  });

  it.each(SPRITE_NAMES.filter((n) => n !== 'ground'))(
    '%s stands on a transparent background',
    (name) => {
      const px = decode(png(name));
      const alpha = (x: number, y: number) => px[(y * TILE + x) * 4 + 3];
      for (const [x, y] of [
        [0, 0],
        [TILE - 1, 0],
        [0, TILE - 1],
        [TILE - 1, TILE - 1],
      ] as const)
        expect(alpha(x, y)).toBe(0);
      const clear = px.filter((_, i) => i % 4 === 3 && px[i] === 0).length;
      expect(clear).toBeGreaterThan(TILE * 2);
    },
  );

  it('fills the whole ground tile: it is the background the others stand on', () => {
    const px = decode(png('ground'));
    expect(px.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  });
});
