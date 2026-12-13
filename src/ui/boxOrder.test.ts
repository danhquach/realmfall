import { describe, expect, it } from 'vitest';
import { GOOD_LINES, RESOURCES } from '../core/model.ts';
import {
  MAX_LINE_IDS,
  MAX_ORDER_TEXT,
  boxName,
  defaultOrder,
  edgeText,
  isDefaultOrder,
  lineOf,
  moveBox,
  moveText,
  normalizeOrder,
  parseOrder,
  placeBox,
  placeOf,
  serializeOrder,
  type BoxId,
} from './boxOrder.ts';

const DEFAULT = defaultOrder();

describe('the default order (§14)', () => {
  it('puts the realm cluster first, then every good on its own line in goods-list order, and the army last on line 2', () => {
    expect(DEFAULT.kingdom[0]).toBe('realm');
    expect(DEFAULT.military.at(-1)).toBe('army');
    expect(DEFAULT.kingdom.slice(1)).toEqual(RESOURCES.filter((g) => GOOD_LINES[g] === 'kingdom'));
    expect(DEFAULT.military.slice(0, -1)).toEqual(
      RESOURCES.filter((g) => GOOD_LINES[g] === 'military'),
    );
  });
  it('holds every box exactly once', () => {
    const all = [...DEFAULT.kingdom, ...DEFAULT.military];
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(RESOURCES.length + 2);
  });
});

describe('a saved order is checked on load', () => {
  it('keeps a valid order as it is', () => {
    const order = placeBox(DEFAULT, 'wood', 0);
    expect(parseOrder(serializeOrder(order))).toEqual(order);
  });
  it('appends a box the saved order lacks at the end of its line (a good added later is never lost)', () => {
    const saved = JSON.stringify({ kingdom: ['wood', 'grain'], military: ['army', 'horses'] });
    const order = parseOrder(saved);
    expect(order.kingdom.slice(0, 2)).toEqual(['wood', 'grain']);
    expect(new Set(order.kingdom)).toEqual(new Set(DEFAULT.kingdom));
    expect(order.kingdom.slice(2)).toEqual(
      DEFAULT.kingdom.filter((x) => x !== 'wood' && x !== 'grain'),
    );
    expect(order.military.slice(0, 2)).toEqual(['army', 'horses']);
    expect(new Set(order.military)).toEqual(new Set(DEFAULT.military));
  });
  it('drops unknown and duplicated ids', () => {
    const order = normalizeOrder({
      kingdom: ['wood', 'wood', 'unicorns', 'wood', 'grain'],
      military: [],
    });
    expect(order.kingdom.slice(0, 2)).toEqual(['wood', 'grain']);
    expect(order.kingdom.filter((x) => x === 'wood')).toHaveLength(1);
    expect(order.kingdom).not.toContain('unicorns' as BoxId);
    expect(order.military).toEqual(DEFAULT.military);
  });
  it('drops a box listed on the wrong line and puts it back on its own', () => {
    const order = normalizeOrder({
      kingdom: ['army', 'horses', 'wood'],
      military: ['mood', 'spears'],
    });
    expect(order.kingdom).not.toContain('army');
    expect(order.kingdom).not.toContain('horses' as BoxId);
    expect(order.kingdom[0]).toBe('wood');
    expect(order.military[0]).toBe('spears');
    expect(order.military).not.toContain('mood');
    expect(order.military.at(-1)).toBe('army');
  });
  it.each([
    ['null', null],
    ['a number', 7],
    ['a string', 'kingdom'],
    ['an array', [['wood']]],
    ['wrong-typed lines', { kingdom: 'wood', military: 5 }],
    [
      'wrong-typed ids',
      { kingdom: [1, null, {}, ['wood'], true, undefined], military: [{ toString: 'army' }] },
    ],
  ])('falls back to the default for %s', (_name, raw) => {
    expect(normalizeOrder(raw)).toEqual(DEFAULT);
  });
  it('ignores prototype keys and does not pollute anything', () => {
    const hostile =
      '{"__proto__":{"polluted":true,"kingdom":["wood"]},"constructor":{"prototype":{"x":1}},"kingdom":["__proto__","constructor","toString","hasOwnProperty","wood"],"military":["__proto__"]}';
    const order = parseOrder(hostile);
    expect(order.kingdom[0]).toBe('wood');
    expect(order.military).toEqual(DEFAULT.military);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).kingdom).toBeUndefined();
    expect(Object.getPrototypeOf(order)).toBe(Object.prototype);
  });
  it('does not read a line from the prototype chain', () => {
    const inherited = Object.create({ kingdom: ['wood', 'grain'] }) as unknown;
    expect(normalizeOrder(inherited)).toEqual(DEFAULT);
  });
  it('ignores a line key that is not its own', () => {
    expect(parseOrder('{"Kingdom":["wood"],"KINGDOM":["wood"]," kingdom":["wood"]}')).toEqual(
      DEFAULT,
    );
  });
  it.each([
    ['nothing', null],
    ['an empty string', ''],
    ['not JSON', '{not json'],
    ['a bare word', 'undefined'],
    ['a truncated object', '{"kingdom":["wood"'],
    ['a deeply nested array', '['.repeat(5000)],
  ])('falls back to the default for %s', (_name, text) => {
    expect(parseOrder(text)).toEqual(DEFAULT);
  });
  it('refuses oversized text without parsing it', () => {
    const huge = JSON.stringify({ kingdom: Array.from({ length: 5000 }, () => 'wood') });
    expect(huge.length).toBeGreaterThan(MAX_ORDER_TEXT);
    expect(parseOrder(huge)).toEqual(DEFAULT);
    expect(parseOrder('x'.repeat(10_000_000))).toEqual(DEFAULT);
  });
  it('caps a long line before reading it: ids past the cap are ignored', () => {
    const ids = [...Array.from({ length: MAX_LINE_IDS }, () => 'junk'), 'wood'];
    expect(JSON.stringify(ids).length).toBeLessThan(MAX_ORDER_TEXT);
    expect(normalizeOrder({ kingdom: ids }).kingdom).toEqual(DEFAULT.kingdom);
  });
  it('drops bidi, zero-width and look-alike ids', () => {
    const tricks = [
      'wood\u{200b}',
      '\u{200b}wood',
      'w\u{43e}od',
      '\u{202e}wood',
      'wood\u{0}',
      'WOOD',
      ' wood',
      'wood\n',
      '\u{ff57}\u{ff4f}\u{ff4f}\u{ff44}',
    ];
    expect(normalizeOrder({ kingdom: tricks }).kingdom).toEqual(DEFAULT.kingdom);
  });
  it('never returns anything but known ids, whatever it is given', () => {
    const known = new Set<string>([...DEFAULT.kingdom, ...DEFAULT.military]);
    for (const raw of [
      { kingdom: ['<img src=x onerror=alert(1)>', '../../etc', 'wood'] },
      { military: ['\u{202e}'] },
    ]) {
      const order = normalizeOrder(raw);
      for (const id of [...order.kingdom, ...order.military]) expect(known.has(id)).toBe(true);
    }
  });
});

describe('moving boxes', () => {
  it('moves a box to a place in its own line', () => {
    const order = placeBox(DEFAULT, 'wood', 0);
    expect(order.kingdom[0]).toBe('wood');
    expect(order.kingdom).toHaveLength(DEFAULT.kingdom.length);
    expect(order.military).toEqual(DEFAULT.military);
  });
  it('clamps a place past the ends and leaves the order alone when nothing moves', () => {
    expect(placeBox(DEFAULT, 'wood', 999).kingdom.at(-1)).toBe('wood');
    expect(placeBox(DEFAULT, 'wood', -5).kingdom[0]).toBe('wood');
    expect(placeBox(DEFAULT, 'realm', 0)).toBe(DEFAULT);
  });
  it('can never put a box on the other line', () => {
    for (const id of [...DEFAULT.kingdom, ...DEFAULT.military]) {
      const order = placeBox(DEFAULT, id, 3);
      expect(order.kingdom.every((x) => lineOf(x) === 'kingdom')).toBe(true);
      expect(order.military.every((x) => lineOf(x) === 'military')).toBe(true);
    }
  });
  it('moves one step with the keyboard and stops at the ends', () => {
    expect(moveBox(DEFAULT, 'flour', -1).kingdom.slice(0, 3)).toEqual(['realm', 'flour', 'grain']);
    expect(moveBox(DEFAULT, 'flour', 1).kingdom.slice(0, 4)).toEqual([
      'realm',
      'grain',
      'bread',
      'flour',
    ]);
    expect(moveBox(DEFAULT, 'realm', -1)).toBe(DEFAULT);
    expect(moveBox(DEFAULT, 'army', 1)).toBe(DEFAULT);
    expect(moveBox(DEFAULT, DEFAULT.kingdom.at(-1)!, 1)).toBe(DEFAULT);
  });
  it('steps past the next box that shows, not past one that is hidden', () => {
    const shown = (id: BoxId) => id !== 'bread';
    expect(moveBox(DEFAULT, 'flour', 1, shown).kingdom.slice(1, 5)).toEqual([
      'grain',
      'bread',
      'wood',
      'flour',
    ]);
    expect(moveBox(DEFAULT, 'wood', -1, shown).kingdom.slice(1, 5)).toEqual([
      'grain',
      'wood',
      'flour',
      'bread',
    ]);
    expect(moveBox(DEFAULT, 'realm', 1, () => false)).toBe(DEFAULT);
  });
  it('moves the army box left over the military goods', () => {
    expect(moveBox(DEFAULT, 'army', -1).military.slice(-2)).toEqual(['army', 'armour']);
  });
  it('says whether an order is the default', () => {
    expect(isDefaultOrder(DEFAULT)).toBe(true);
    expect(isDefaultOrder(placeBox(DEFAULT, 'wood', 0))).toBe(false);
    expect(isDefaultOrder(defaultOrder())).toBe(true);
  });
});

describe('what a screen reader hears', () => {
  it('names the box, its place among the shown boxes and the line', () => {
    const order = moveBox(DEFAULT, 'flour', 1);
    expect(moveText(order, 'flour')).toBe(
      `Flour moved to place 4 of ${DEFAULT.kingdom.length} on the kingdom line.`,
    );
    expect(moveText(DEFAULT, 'army', (id) => id === 'army')).toBe(
      'Soldiers moved to place 1 of 1 on the military line.',
    );
  });
  it('counts only shown boxes in the place', () => {
    expect(placeOf(DEFAULT, 'wood', (id) => id !== 'flour')).toEqual({
      place: 4,
      of: DEFAULT.kingdom.length - 1,
    });
  });
  it('says when a box is already at the end', () => {
    expect(edgeText('grain', -1)).toBe('Grain is already first on the kingdom line.');
    expect(edgeText('army', 1)).toBe('Soldiers is already last on the military line.');
  });
  it('names the army box Soldiers, as the bar does', () => {
    expect(boxName('army')).toBe('Soldiers');
    expect(boxName('realm')).toBe('People and Mood');
    expect(boxName('wood')).toBe('Wood');
  });
});

describe('the realm cluster and an older saved order (§14)', () => {
  it('reads the old People and Mood ids as the one cluster, at the place of the first', () => {
    const order = normalizeOrder({ kingdom: ['wood', 'mood', 'grain', 'people'] });
    expect(order.kingdom.slice(0, 3)).toEqual(['wood', 'realm', 'grain']);
    expect(order.kingdom.filter((x) => x === 'realm')).toHaveLength(1);
    expect(new Set(order.kingdom)).toEqual(new Set(DEFAULT.kingdom));
    expect(order.kingdom).toHaveLength(DEFAULT.kingdom.length);
    expect(order.military).toEqual(DEFAULT.military);
  });
  it('reads an order saved when People and Mood were last on the line without losing a box', () => {
    const old = {
      kingdom: [...RESOURCES.filter((g) => GOOD_LINES[g] === 'kingdom'), 'people', 'mood'],
      military: DEFAULT.military,
    };
    const order = parseOrder(JSON.stringify(old));
    expect(order.kingdom.at(-1)).toBe('realm');
    expect(new Set(order.kingdom)).toEqual(new Set(DEFAULT.kingdom));
    expect(order.kingdom).toHaveLength(DEFAULT.kingdom.length);
  });
  it('reads a mood or people id on its own as the cluster too', () => {
    expect(normalizeOrder({ kingdom: ['mood'] }).kingdom[0]).toBe('realm');
    expect(normalizeOrder({ kingdom: ['people'] }).kingdom[0]).toBe('realm');
  });
  it('still drops an old id on the military line, and lookalike ids', () => {
    expect(normalizeOrder({ military: ['mood', 'people'] }).military).toEqual(DEFAULT.military);
    const zwsp = String.fromCharCode(0x200b);
    const bidi = String.fromCharCode(0x202e);
    const order = normalizeOrder({
      kingdom: ['Mood', 'MOOD', 'mood ', ' people', `peo${zwsp}ple`, `mo${bidi}od`, 'wood'],
    });
    expect(order.kingdom[0]).toBe('wood');
    expect(order.kingdom).toHaveLength(DEFAULT.kingdom.length);
  });
  it('keeps the cluster as one box: no People or Mood id is ever written', () => {
    const text = serializeOrder(placeBox(DEFAULT, 'realm', 3));
    expect(text).toContain('"realm"');
    expect(text).not.toMatch(/"(people|mood)"/);
    expect(placeBox(DEFAULT, 'realm', 3).kingdom[3]).toBe('realm');
    expect(lineOf('realm')).toBe('kingdom');
  });
  it('moves the cluster past one box with the keyboard', () => {
    expect(moveBox(DEFAULT, 'realm', 1).kingdom.slice(0, 3)).toEqual(['grain', 'realm', 'flour']);
    expect(moveText(moveBox(DEFAULT, 'realm', 1), 'realm')).toBe(
      `People and Mood moved to place 2 of ${DEFAULT.kingdom.length} on the kingdom line.`,
    );
  });
});
