import { describe, expect, it } from 'vitest';
import { SPEEDS } from '../core/speed.ts';
import { PREF_MAX_CHARS } from './prefs.ts';
import { SAVE_KEY, type KeyValueStore } from './autosave.ts';
import { startGame } from './game.ts';
import { SPEED_KEY, loadSpeed, saveSpeed } from './speed.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const store: KeyValueStore = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
  return { store, items };
}

function throwing(): KeyValueStore {
  const fail = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

describe('the saved game speed (§11, §14)', () => {
  it.each(SPEEDS)('keeps %s× across a reload', (speed) => {
    const { store } = memoryStorage();
    saveSpeed(speed, store);
    expect(loadSpeed(store)).toBe(speed);
  });

  it('is 1× when nothing is saved, and 1× is not stored at all', () => {
    const { store, items } = memoryStorage();
    expect(loadSpeed(store)).toBe(1);
    saveSpeed(4, store);
    saveSpeed(1, store);
    expect(items.has(SPEED_KEY)).toBe(false);
  });

  it.each([
    '5',
    '20',
    '',
    'NaN',
    'Infinity',
    '1e1',
    '2.0',
    '-1',
    '__proto__',
    'constructor',
    '{"__proto__":{"speed":0}}',
    '<script>alert(1)</script>',
    '9'.repeat(PREF_MAX_CHARS + 1),
  ])('reads a hostile value %j as 1×', (raw) => {
    expect(loadSpeed(memoryStorage({ [SPEED_KEY]: raw }).store)).toBe(1);
  });

  it('reads a value that is not text as 1×', () => {
    const number = { getItem: () => 2, setItem: () => {}, removeItem: () => {} };
    expect(loadSpeed(number as unknown as KeyValueStore)).toBe(1);
    const object = { getItem: () => ({ toString: () => '4' }) };
    expect(loadSpeed(object as unknown as KeyValueStore)).toBe(1);
  });

  it('plays on at 1× when storage is blocked', () => {
    expect(loadSpeed(throwing())).toBe(1);
    expect(() => saveSpeed(2, throwing())).not.toThrow();
  });

  it('does not pollute prototypes', () => {
    loadSpeed(memoryStorage({ [SPEED_KEY]: '__proto__' }).store);
    expect(({} as Record<string, unknown>)['speed']).toBeUndefined();
  });

  it('is a key of its own that a new game and the save leave alone', () => {
    const { store, items } = memoryStorage();
    saveSpeed(0.5, store);
    const game = startGame({ store, now: () => 1_800_000_000_000, newSeed: () => 5 });
    game.newGame();
    expect(items.get(SPEED_KEY)).toBe('0.5');
    expect(items.has(SAVE_KEY)).toBe(true);
    expect(loadSpeed(store)).toBe(0.5);
  });
});
