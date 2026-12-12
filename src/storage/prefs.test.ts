import { describe, expect, it } from 'vitest';
import { PREF_MAX_CHARS, loadPref, readPref, savePref } from './prefs.ts';
import type { KeyValueStore } from './autosave.ts';

function fake(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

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

describe('UI preferences storage', () => {
  it('reads back what it saved', () => {
    const s = fake();
    savePref('k', '{"a":1}', s);
    expect(readPref('k', s)).toBe('{"a":1}');
  });
  it('reads null for a missing key', () => {
    expect(readPref('k', fake())).toBeNull();
  });
  it('ignores a value over the cap, before any parse sees it', () => {
    const s = fake({ k: 'x'.repeat(PREF_MAX_CHARS + 1) });
    expect(readPref('k', s)).toBeNull();
    let parsed: string | null | undefined;
    loadPref('k', (raw) => (parsed = raw), s);
    expect(parsed).toBeNull();
    expect(readPref('k', fake({ k: 'x'.repeat(PREF_MAX_CHARS) }))).toHaveLength(PREF_MAX_CHARS);
  });
  it('refuses to save a value over the cap', () => {
    const s = fake();
    savePref('k', 'x'.repeat(PREF_MAX_CHARS + 1), s);
    expect(s.data.size).toBe(0);
  });
  it('passes the raw text to parse, whatever it holds', () => {
    const odd = String.fromCharCode(0x202e) + '{"__proto__":{}}' + String.fromCharCode(0x200b);
    expect(loadPref('k', (raw) => raw, fake({ k: odd }))).toBe(odd);
  });
  it('treats blocked storage as nothing saved and drops a save quietly', () => {
    expect(readPref('k', blocked)).toBeNull();
    expect(loadPref('k', (raw) => raw ?? 'default', blocked)).toBe('default');
    expect(() => savePref('k', 'v', blocked)).not.toThrow();
  });
  it('treats a store that returns a non-string as nothing saved', () => {
    const odd = { ...fake(), getItem: () => ({}) as unknown as string };
    expect(readPref('k', odd)).toBeNull();
  });
});
