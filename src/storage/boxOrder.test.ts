import { describe, expect, it } from 'vitest';
import { defaultOrder, placeBox } from '../ui/boxOrder.ts';
import { SAVE_KEY, type KeyValueStore } from './autosave.ts';
import { BOX_ORDER_KEY, loadBoxOrder, saveBoxOrder } from './boxOrder.ts';
import { startGame } from './game.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const store: KeyValueStore = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
  return { store, items };
}

const MOVED = placeBox(defaultOrder(), 'wood', 0);

describe('the saved box order (§14)', () => {
  it('is saved and loaded again', () => {
    const { store, items } = memoryStorage();
    saveBoxOrder(MOVED, store);
    expect(items.has(BOX_ORDER_KEY)).toBe(true);
    expect(loadBoxOrder(store)).toEqual(MOVED);
  });
  it('is not stored at all when it is the default, so a reset removes the saved one', () => {
    const { store, items } = memoryStorage();
    saveBoxOrder(MOVED, store);
    saveBoxOrder(defaultOrder(), store);
    expect(items.has(BOX_ORDER_KEY)).toBe(false);
    expect(loadBoxOrder(store)).toEqual(defaultOrder());
  });
  it('loads an order saved with separate People and Mood ids into the cluster, losing no box', () => {
    const old = {
      kingdom: ['wood', 'people', 'grain', 'mood'],
      military: ['army', 'horses'],
    };
    const { store } = memoryStorage({ [BOX_ORDER_KEY]: JSON.stringify(old) });
    const order = loadBoxOrder(store);
    expect(order.kingdom.slice(0, 3)).toEqual(['wood', 'realm', 'grain']);
    expect([...order.kingdom].sort()).toEqual([...defaultOrder().kingdom].sort());
    expect(order.military[0]).toBe('army');
    // Saved again, it is written with the cluster's own id.
    saveBoxOrder(order, store);
    expect(store.getItem(BOX_ORDER_KEY)).toContain('"realm"');
    expect(store.getItem(BOX_ORDER_KEY)).not.toMatch(/"(people|mood)"/);
  });
  it('has a key of its own, apart from the save', () => {
    expect(BOX_ORDER_KEY).not.toBe(SAVE_KEY);
  });
  it('survives a new game', () => {
    const { store, items } = memoryStorage();
    saveBoxOrder(MOVED, store);
    const game = startGame({ store, now: () => 1_800_000_000_000, newSeed: () => 5 });
    game.newGame();
    expect(items.has(SAVE_KEY)).toBe(true);
    expect(loadBoxOrder(store)).toEqual(MOVED);
  });
  it.each([
    ['not JSON', '{oops'],
    ['prototype pollution', '{"__proto__":{"kingdom":["wood"]},"kingdom":["__proto__"]}'],
    ['a huge string', 'x'.repeat(5_000_000)],
    ['a huge array', JSON.stringify({ kingdom: Array.from({ length: 100_000 }, () => 'wood') })],
    ['wrong types', '{"kingdom":7,"military":{"a":1}}'],
    ['bidi and zero-width ids', JSON.stringify({ kingdom: ['\u{202e}wood', 'grain\u{200b}'] })],
  ])('loads the default from hostile storage: %s', (_name, value) => {
    const { store } = memoryStorage({ [BOX_ORDER_KEY]: value });
    expect(loadBoxOrder(store)).toEqual(defaultOrder());
  });
  it('plays on when storage is blocked or full', () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadBoxOrder(blocked)).toEqual(defaultOrder());
    expect(() => saveBoxOrder(MOVED, blocked)).not.toThrow();
    expect(() => saveBoxOrder(defaultOrder(), blocked)).not.toThrow();
  });
});
