import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TAB, TABS, loadTab, parseTab, saveTab } from './tabPref.ts';

/** A stand-in localStorage over a Map. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  } as Storage;
}

function throwing(): Storage {
  const fail = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  return { getItem: fail, setItem: fail } as unknown as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseTab', () => {
  it('accepts every tab exactly as written', () => {
    for (const tab of TABS) expect(parseTab(tab)).toBe(tab);
  });

  it.each([
    ['nothing stored', null],
    ['an empty string', ''],
    ['another case', 'Build'],
    ['padding', ' build'],
    ['a trailing newline', 'build\n'],
    ['a JSON string', '"build"'],
    ['a removed tab', 'army'],
    ['another removed tab', 'rivals'],
    ['a removed tab, traits', 'traits'],
    ['a prototype key', '__proto__'],
    ['an inherited name', 'constructor'],
    ['an Object method', 'toString'],
    ['markup', '<img src=x onerror=alert(1)>'],
    ['a bidi override', '‮build'],
    ['a zero-width space', 'bu​ild'],
    ['a look-alike letter', 'bu\u{456}ld'],
    ['an oversized value', 'build'.repeat(1_000_000)],
    ['a number', 1],
    ['an object', { toString: () => 'army' }],
    ['an array', ['army']],
  ])('falls back to the default tab for %s', (_, value) => {
    expect(parseTab(value)).toBe(DEFAULT_TAB);
  });
});

describe('loadTab and saveTab', () => {
  it('restores the tab saved last', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    saveTab('chronicle');
    expect(loadTab()).toBe('chronicle');
  });

  it.each(['army', 'rivals', 'traits'])('falls back to build for a stored %s tab', (old) => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem('realmfall.tab', old);
    expect(loadTab()).toBe('build');
  });

  it('opens on the default tab when nothing is stored', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    expect(loadTab()).toBe(DEFAULT_TAB);
  });

  it('opens on the default tab when the stored value is bad', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    for (const bad of ['__proto__', '<img src=x onerror=alert(1)>', '‮build']) {
      storage.setItem('realmfall.tab', bad);
      expect(loadTab()).toBe(DEFAULT_TAB);
    }
  });

  it('plays on when storage is blocked', () => {
    vi.stubGlobal('localStorage', throwing());
    expect(loadTab()).toBe(DEFAULT_TAB);
    expect(() => saveTab('chronicle')).not.toThrow();
  });
});
