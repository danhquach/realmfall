import { describe, expect, it } from 'vitest';
import { CHRONICLE_KINDS } from '../core/realm.ts';
import type { KeyValueStore } from './autosave.ts';
import {
  LOG_FILTER_KEY,
  LOG_TOGGLES,
  defaultLogFilters,
  loadLogFilters,
  parseLogFilters,
  saveLogFilters,
  serializeLogFilters,
} from './logFilters.ts';
import { PREF_MAX_CHARS } from './prefs.ts';

function fake(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const allOn = defaultLogFilters();

describe('the Log toggles (§13, §14)', () => {
  it('has Event cards first, then every kind of line, in the order the design lists them', () => {
    expect([...LOG_TOGGLES]).toEqual([
      'cards',
      'petitions',
      'commands',
      'buildings',
      'events',
      'army',
      'away',
      'realm',
    ]);
    for (const kind of CHRONICLE_KINDS) expect(LOG_TOGGLES).toContain(kind);
  });

  it('starts with every toggle on', () => {
    expect(Object.values(allOn).every((v) => v === true)).toBe(true);
    expect(parseLogFilters(null)).toEqual(allOn);
  });

  it('survives a reload: what was saved is what loads', () => {
    const store = fake();
    const off = { ...allOn, cards: false, away: false };
    saveLogFilters(off, store);
    expect(loadLogFilters(store)).toEqual(off);
    expect(parseLogFilters(serializeLogFilters(off))).toEqual(off);
  });

  it('keeps unsaved toggles on and ignores unknown keys', () => {
    expect(parseLogFilters('{"army":false,"nonsense":false}')).toEqual({ ...allOn, army: false });
  });

  it('ignores hostile payloads: wrong types, prototype keys, non-objects, bad JSON', () => {
    const hostile = [
      '',
      'not json',
      'null',
      '[]',
      '[false,false,false]',
      '"cards"',
      '7',
      'true',
      '{"cards":"false"}',
      '{"cards":0}',
      '{"cards":null,"army":{},"away":[],"realm":1e999}',
      '{"cards":NaN}',
      '{"__proto__":{"cards":false}}',
      '{"constructor":{"prototype":{"cards":false}}}',
      '{"toString":false,"hasOwnProperty":false}',
      String.fromCharCode(0x202e) + '{"cards":false}',
    ];
    for (const raw of hostile) expect(parseLogFilters(raw)).toEqual(allOn);
    // Parsing never pollutes the shared prototype.
    expect(({} as Record<string, unknown>).cards).toBeUndefined();
  });

  it('reads only booleans of the allow-listed names from a mixed payload', () => {
    const raw = '{"cards":false,"petitions":"no","commands":false,"__proto__":{"x":1},"x":false}';
    const parsed = parseLogFilters(raw);
    expect(parsed).toEqual({ ...allOn, cards: false, commands: false });
    expect(Object.keys(parsed)).toEqual([...LOG_TOGGLES]);
  });

  it('ignores a huge value before it is parsed, and a blocked or odd store', () => {
    const huge = fake({
      [LOG_FILTER_KEY]: '{"cards":false,"pad":"' + 'x'.repeat(PREF_MAX_CHARS) + '"}',
    });
    expect(loadLogFilters(huge)).toEqual(allOn);
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadLogFilters(blocked)).toEqual(allOn);
    expect(() => saveLogFilters(allOn, blocked)).not.toThrow();
    const odd = { ...fake(), getItem: () => ({}) as unknown as string };
    expect(loadLogFilters(odd)).toEqual(allOn);
  });
});
