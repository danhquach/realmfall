/**
 * The pixel sprite set (docs/design.md §15): one 16-colour palette, 16 × 16
 * tiles, transparent backgrounds. Each sprite is drawn here as text, one
 * character per pixel: a palette index in hex (0–f) or "." for transparent.
 * The PNGs in ./sprites/ are encoded from these grids by `npm run sprites`,
 * and a test checks they still match.
 */

/** The design's palette, in order: index 0 is "0", index 15 is "f". */
export const PALETTE = [
  '#1a1c2c',
  '#5d275d',
  '#b13e53',
  '#ef7d57',
  '#ffcd75',
  '#a7f070',
  '#38b764',
  '#257179',
  '#29366f',
  '#3b5dc9',
  '#41a6f6',
  '#73eff7',
  '#f4f4f4',
  '#94b0c2',
  '#566c86',
  '#333c57',
] as const;

/** Tile size in pixels; every sprite is one tile. */
export const TILE = 16;

export const SPRITE_NAMES = [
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
] as const;

export type SpriteName = (typeof SPRITE_NAMES)[number];

/** Each sprite as 16 rows of 16 characters. */
export const SPRITES: Record<SpriteName, readonly string[]> = {
  house: [
    '................',
    '.......22.......',
    '......2222......',
    '.....222222.....',
    '....22222222....',
    '...2222222222...',
    '..222222222222..',
    '.22222222222222.',
    '..f4444444444f..',
    '..f4444444444f..',
    '..f4dd4444ff4f..',
    '..f4dd4444ff4f..',
    '..f4444444ff4f..',
    '..f4444444ff4f..',
    '..ffffffffffff..',
    '................',
  ],
  wheatFarm: [
    '................',
    'eeeeeeeeeeeeeeee',
    'e4.4.4.4.4.4.4.e',
    'e6.6.6.6.6.6.6.e',
    'e11111111111111e',
    'e.4.4.4.4.4.4.4e',
    'e.6.6.6.6.6.6.6e',
    'e11111111111111e',
    'e4.4.4.4.4.4.4.e',
    'e6.6.6.6.6.6.6.e',
    'e11111111111111e',
    'e.4.4.4.4.4.4.4e',
    'e.6.6.6.6.6.6.6e',
    'e11111111111111e',
    'eeeeeeeeeeeeeeee',
    '................',
  ],
  orchard: [
    '................',
    '................',
    '................',
    '..6666....6666..',
    '.656266..662656.',
    '6662656666652666',
    '6566626662666566',
    '.662666..665266.',
    '..6666....6666..',
    '...ff......ff...',
    '...ff......ff...',
    '...ff......ff...',
    '5555555555555555',
    '................',
    '................',
    '................',
  ],
  hopFarm: [
    '................',
    '..e.....e.....e.',
    '.6e6...6e6...6e6',
    '.5e5...5e5...5e5',
    '.6e6...6e6...6e6',
    '.5e5...5e5...5e5',
    '.6e6...6e6...6e6',
    '.5e5...5e5...5e5',
    '.6e6...6e6...6e6',
    '..e.....e.....e.',
    '..e.....e.....e.',
    '1111111111111111',
    '1111111111111111',
    '................',
    '................',
    '................',
  ],
  horsePasture: [
    '................',
    '................',
    '...........33...',
    '..........3333..',
    '.........33f33..',
    '..1.....3333....',
    '.1333333333.....',
    '..333333333.....',
    '..333333333.....',
    '..33.33.33.33...',
    '..11.11.11.11...',
    'e..e..e..e..e..e',
    'eeeeeeeeeeeeeeee',
    'e..e..e..e..e..e',
    '6666666666666666',
    '................',
  ],
  camp: [
    '................',
    '................',
    '.....f..........',
    '....f3f.........',
    '...f333f........',
    '..f33333f.......',
    '.f3333333f......',
    'f333300333f.....',
    'f333000033f.....',
    'fffffffffff.....',
    '................',
    '.....433333334..',
    '...433333334334.',
    '...433333334334.',
    '...ffffffffffff.',
    '................',
  ],
  mill: [
    '..c.........c...',
    '...c.......c....',
    '....c.....c.....',
    '.....c...c......',
    '......c2c.......',
    '......2f2.......',
    '.....cdddc......',
    '....c.ddd.c.....',
    '...c.ddddd.c....',
    '..c..ddddd..c...',
    '.....ddfdd......',
    '....dddfddd.....',
    '....dddfddd.....',
    '...eeeeeeeee....',
    '................',
    '................',
  ],
  bakery: [
    '........c.......',
    '.......c........',
    '.......ff.......',
    '...3333ff3333...',
    '..333333333333..',
    '.33333333333333.',
    '..222222222222..',
    '..44cc4444cc44..',
    '..44cc4444cc44..',
    '..444400004444..',
    '..444403304444..',
    '..444403304444..',
    '..ffffffffffff..',
    '................',
    '................',
    '................',
  ],
  brewery: [
    '......c.........',
    '.....c..........',
    '.....ff.........',
    '...1111ff1111...',
    '..111111111111..',
    '.11111111111111.',
    '..dddddddddddd..',
    '..dd44dd3333dd..',
    '..dd44d300003d..',
    '..dddd333333dd..',
    '..dddddddddddd..',
    '..dddddddddddd..',
    '..ffffffffffff..',
    '................',
    '................',
    '................',
  ],
  mine: [
    '................',
    '................',
    '................',
    '......eeee......',
    '....eeeddeee....',
    '...eeeddeee4e...',
    '..eeee3333eeee..',
    '..eee300003eee..',
    '.e4ee300003eede.',
    '.eeee300003eeee.',
    'eeeee300003ee4ee',
    'eedee300003eeeee',
    'ffffff0000ffffff',
    '................',
    '................',
    '................',
  ],
  quarry: [
    '................',
    '................',
    '................',
    '.........dd.....',
    '........dccd....',
    '..dd...dccccd...',
    '.dccd.dddddddd..',
    '.dddddeeeeeeee..',
    'eeeeeeeeeeeeeeee',
    'eeefffffffffeeee',
    'eefffffffffffeee',
    'efffddfffffffffe',
    'eeeeeeeeeeeeeeee',
    '................',
    '................',
    '................',
  ],
  blacksmith: [
    '................',
    '......dd........',
    '.....dd.........',
    '......ff........',
    '......ff........',
    '.ffffffffff.....',
    'ffffffffffff....',
    '.eeeeeeeeee.....',
    '.e3333eeeee.....',
    '.e3443eedde.....',
    '.e3443eedde.....',
    '.e3443eeeee.ffff',
    '.e3443eeeee..ff.',
    '.ffffffffff.ffff',
    '................',
    '................',
  ],
  storehouse: [
    '................',
    '................',
    '......2222......',
    '....22222222....',
    '..222222222222..',
    '.22222222222222.',
    '..333333333333..',
    '..33ffffffff33..',
    '..33fc4444cf33..',
    '..33f4c44c4f33..',
    '..33f44cc44f33..',
    '..33f44cc44f33..',
    '..33f4c44c4f33..',
    '..33fc4444cf33..',
    '..ffffffffffff..',
    '................',
  ],
  chapel: [
    '.......44.......',
    '......4444......',
    '.......44.......',
    '......2222......',
    '.....222222.....',
    '.....dddddd.....',
    '.....dd88dd.....',
    '.....dddddd.....',
    '..222222222222..',
    '.22222222222222.',
    '..dddddddddddd..',
    '..dd88dddd88dd..',
    '..dd88dddd88dd..',
    '..dddd0000dddd..',
    '..dddd0000dddd..',
    '..ffffffffffff..',
  ],
  market: [
    '................',
    '................',
    '..2c2c2c2c2c2c..',
    '.2c2c2c2c2c2c2c.',
    '.22222222222222.',
    '..4..........4..',
    '..4.66..22...4..',
    '..4.66..22...4..',
    '..333333333333..',
    '..444444444444..',
    '..444444444444..',
    '..444444444444..',
    '..ffffffffffff..',
    '................',
    '................',
    '................',
  ],
  well: [
    '................',
    '.......22.......',
    '......2222......',
    '.....222222.....',
    '....22222222....',
    '...2222222222...',
    '....e..33..e....',
    '....e..33..e....',
    '....e..aa..e....',
    '..dddddddddddd..',
    '..ddedddeddedd..',
    '..dedddedddedd..',
    '..dddddddddddd..',
    '..ffffffffffff..',
    '................',
    '................',
  ],
  barracks: [
    '................',
    '.......f........',
    '.......f3333....',
    '.......f3333....',
    '.......f........',
    '..222222222222..',
    '.22222222222222.',
    '..eeeeeeeeeeee..',
    '..e44eeeeee44e..',
    '..e44ee00ee44e..',
    '..eeeee00eeeee..',
    '..eeeee00eeeee..',
    '..eeeee00eeeee..',
    '..ffffffffffff..',
    '................',
    '................',
  ],
  fletcher: [
    '................',
    '................',
    '......6666......',
    '....66666666....',
    '..666666666666..',
    '.66666666666666.',
    '..444444444444..',
    '..4ff44ddd4444..',
    '..4ff4d4c4d444..',
    '..4ff4d4c4d444..',
    '..4ff44ddd4444..',
    '..444444444444..',
    '..ffffffffffff..',
    '................',
    '................',
    '................',
  ],
  armory: [
    '................',
    '................',
    '..eeeeeeeeeeee..',
    '.eeeeeeeeeeeeee.',
    '..dddddddddddd..',
    '..dddd2222dddd..',
    '..dddd2cc2dddd..',
    '..dddd2cc2dddd..',
    '..dddd2222dddd..',
    '..ddddd22ddddd..',
    '..dddddddddddd..',
    '..dd00dddd00dd..',
    '..dd00dddd00dd..',
    '..ffffffffffff..',
    '................',
    '................',
  ],
  stable: [
    '................',
    '................',
    '.....666666.....',
    '...6666666666...',
    '..666666666666..',
    '.66666666666666.',
    '..eeeeeeeeeeee..',
    '..e44eeeeee44e..',
    '..e44e0000e44e..',
    '..eeee0330eeee..',
    '..eeee0330eeee..',
    '..eeee0330eeee..',
    '..ffffffffffff..',
    '................',
    '................',
    '................',
  ],
  wall: [
    '................',
    '................',
    '................',
    '.dd..dd..dd..dd.',
    '.dd..dd..dd..dd.',
    'dddddddddddddddd',
    'eeeeeeeeeeeeeeee',
    'dddeddddddeddddd',
    'dddeddddddeddddd',
    'eeeeeeeeeeeeeeee',
    'ddddddeddddddedd',
    'ddddddeddddddedd',
    'eeeeeeeeeeeeeeee',
    'ffffffffffffffff',
    '................',
    '................',
  ],
  tavern: [
    '................',
    '................',
    '.....777777.....',
    '....77777777....',
    '...7777777777...',
    '..777777777777..',
    '.77777777777777.',
    '..fccccccccccff.',
    '..fc44cccc44cf44',
    '..fc44cccc44cf33',
    '..fccccffccccf..',
    '..fccccffccccf..',
    '..fccccffccccf..',
    '..ffffffffffff..',
    '................',
    '................',
  ],
  site: [
    '................',
    '................',
    '..3....3....3...',
    '..3333333333333.',
    '..3....3....3...',
    '..3....3....3...',
    '..3333333333333.',
    '..3....3....3...',
    '..3....3....3...',
    '..3333333333333.',
    '..3ddddddddd3...',
    '..3ddddddddd3...',
    '..3ddddddddd3...',
    '.eeeeeeeeeeeee..',
    '................',
    '................',
  ],
  villager: [
    '................',
    '................',
    '................',
    '......fff.......',
    '.....f444f......',
    '.....40404......',
    '.....44444......',
    '......444.......',
    '.....99999......',
    '....4999994.....',
    '....4999994.....',
    '.....99999......',
    '.....88.88......',
    '.....88.88......',
    '.....00.00......',
    '................',
  ],
  ground: [
    '6666666666666666',
    '6666656666666666',
    '6666666666665666',
    '6566666666666666',
    '6666666656666666',
    '6666666666666666',
    '6666666666666566',
    '6665666666666666',
    '6666666666566666',
    '6666666666666666',
    '6656666666666666',
    '6666666566666666',
    '6666666666666656',
    '6666666666666666',
    '6666656666666666',
    '6666666666566666',
  ],
  tree: [
    '................',
    '.......77.......',
    '.....777777.....',
    '....77767677....',
    '...7776777777...',
    '...7767777767...',
    '..777777777777..',
    '..776777776777..',
    '...7777767777...',
    '....76777767....',
    '.....777777.....',
    '.......ff.......',
    '.......ff.......',
    '.......ff.......',
    '......ffff......',
    '................',
  ],
};

/** A sprite's pixels as RGBA bytes, row by row: transparent where ".". */
export function spritePixels(name: SpriteName): Uint8Array {
  const rows = SPRITES[name];
  if (rows.length !== TILE) throw new Error(`${name}: ${rows.length} rows, not ${TILE}`);
  const out = new Uint8Array(TILE * TILE * 4);
  rows.forEach((row, y) => {
    if (row.length !== TILE) throw new Error(`${name} row ${y}: ${row.length} wide, not ${TILE}`);
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const hex = PALETTE[parseInt(ch, 16)];
      if (!/^[0-9a-f]$/.test(ch) || !hex) throw new Error(`${name} row ${y}: bad pixel "${ch}"`);
      const i = (y * TILE + x) * 4;
      out.set(
        [1, 3, 5].map((p) => parseInt(hex.slice(p, p + 2), 16)),
        i,
      );
      out[i + 3] = 255;
    });
  });
  return out;
}

/** CRC-32 of `bytes`, as PNG chunks use it. */
function crc32(bytes: Uint8Array): number {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** One PNG chunk: length, type, data, CRC. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(
    [...type].map((c) => c.charCodeAt(0)),
    4,
  );
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A zlib stream of `raw` in stored (uncompressed) blocks: tiny tiles need no compression. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const parts: number[] = [0x78, 0x01];
  for (let at = 0; at < raw.length || at === 0; at += 0xffff) {
    const block = raw.subarray(at, at + 0xffff);
    const last = at + 0xffff >= raw.length ? 1 : 0;
    parts.push(
      last,
      block.length & 0xff,
      block.length >> 8,
      ~block.length & 0xff,
      (~block.length >> 8) & 0xff,
    );
    parts.push(...block);
  }
  let a = 1;
  let b = 0;
  for (const x of raw) {
    a = (a + x) % 65521;
    b = (b + a) % 65521;
  }
  parts.push((b >> 8) & 0xff, b & 0xff, (a >> 8) & 0xff, a & 0xff);
  return Uint8Array.from(parts);
}

/**
 * The sprite as a PNG: 16 × 16 RGBA with only the IHDR, IDAT and IEND chunks,
 * so the file carries no metadata (no text, time or tool chunk).
 */
export function encodeSprite(name: SpriteName): Uint8Array {
  const pixels = spritePixels(name);
  // Each row starts with filter type 0 (none).
  const raw = new Uint8Array(TILE * (1 + TILE * 4));
  for (let y = 0; y < TILE; y++)
    raw.set(pixels.subarray(y * TILE * 4, (y + 1) * TILE * 4), y * (1 + TILE * 4) + 1);
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, TILE);
  view.setUint32(4, TILE);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, deflate, no filter set, no interlace
  const signature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [
    signature,
    chunk('IHDR', header),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
