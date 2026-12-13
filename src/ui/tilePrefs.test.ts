import { describe, expect, it } from 'vitest';
import {
  TILE_IDS,
  defaultTileState,
  goalAttention,
  invasionAttention,
  openAttention,
  plagueAttention,
  parseTileState,
  pressTile,
  TILE_PREF_KEY,
  toggleView,
  withTile,
  serializeTileState,
} from './tilePrefs.ts';

const ZERO_WIDTH = String.fromCharCode(0x200b);
const BIDI = String.fromCharCode(0x202e);
const CYRILLIC_PE = String.fromCharCode(0x440, 0x435);

describe('the collapsed-tile preference (§14)', () => {
  it('starts with every tile open except Goals', () => {
    const d = defaultTileState();
    expect(TILE_IDS.filter((id) => d[id])).toEqual(['goals']);
    expect(parseTileState(null)).toEqual(d);
  });

  it('round-trips what it saves', () => {
    const s = { ...defaultTileState(), petitions: true, goals: false, army: true };
    expect(parseTileState(serializeTileState(s))).toEqual(s);
  });

  it('keeps the default for a tile that is missing or not a boolean', () => {
    const got = parseTileState(
      '{"petitions":true,"army":"yes","queue":1,"people":null,"rivals":[true]}',
    );
    expect(got).toEqual({ ...defaultTileState(), petitions: true });
  });

  describe('hostile payloads', () => {
    const d = defaultTileState();
    const same = (raw: string | null) => expect(parseTileState(raw)).toEqual(d);

    it('ignores text that is not an object', () => {
      for (const raw of [
        null,
        '',
        'not json',
        '{',
        '[]',
        '[true,false]',
        'null',
        '7',
        '"x"',
        'true',
      ]) {
        same(raw);
      }
    });
    it('ignores unknown keys', () => {
      same('{"nope":true,"Petitions":true,"petitions ":true,"":true,"0":true}');
    });
    it('ignores prototype keys and leaves the prototypes alone', () => {
      same(
        '{"__proto__":{"petitions":true,"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":true}',
      );
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(({} as Record<string, unknown>).petitions).toBeUndefined();
      // An inherited id is not read either.
      expect(parseTileState('{"__proto__":{"army":true}}').army).toBe(false);
    });
    it('does not copy unknown keys into the state', () => {
      const got = parseTileState('{"evil":true,"__proto__":{"x":1},"army":true}');
      expect(Object.keys(got).sort()).toEqual([...TILE_IDS].sort());
      expect(Object.getPrototypeOf(got)).toBe(Object.prototype);
    });
    it('takes a huge object in one pass and reads only the known ids', () => {
      const big =
        '{' + Array.from({ length: 50_000 }, (_, i) => `"k${i}":true`).join(',') + ',"army":true}';
      expect(parseTileState(big)).toEqual({ ...d, army: true });
    });
    it('copes with huge strings and deep nesting', () => {
      same(JSON.stringify({ petitions: 'x'.repeat(1_000_000) }));
      same('['.repeat(100_000));
      same('{"a":'.repeat(50_000));
    });
    it('ignores bidi, zero-width and look-alike keys and values', () => {
      same(JSON.stringify({ ['pet' + ZERO_WIDTH + 'itions']: true }));
      same(JSON.stringify({ [BIDI + 'petitions']: true }));
      same(JSON.stringify({ [CYRILLIC_PE + 'titions']: true }));
      same(JSON.stringify({ petitions: BIDI + 'true', army: ZERO_WIDTH + 'true' }));
    });
    it('takes the last of a duplicated key, as JSON does, and only a boolean', () => {
      expect(parseTileState('{"army":true,"army":false}').army).toBe(false);
      expect(parseTileState('{"army":true,"army":"x"}').army).toBe(false);
    });
  });

  describe('the toggle', () => {
    it('shows aria-expanded and a mark for each state', () => {
      expect(toggleView(true)).toEqual({ ariaExpanded: 'false', mark: '+' });
      expect(toggleView(false)).toEqual({ ariaExpanded: 'true', mark: '−' });
    });
    it('Goals starts collapsed and one press opens it; the others start open and one press collapses them', () => {
      const d = defaultTileState();
      expect(toggleView(d.goals).ariaExpanded).toBe('false');
      expect(withTile(d, 'goals', !d.goals).goals).toBe(false);
      expect(toggleView(d.petitions).ariaExpanded).toBe('true');
      expect(withTile(d, 'petitions', !d.petitions).petitions).toBe(true);
    });
    it('changes only its own tile and leaves the old state alone', () => {
      const d = defaultTileState();
      const next = withTile(d, 'army', true);
      expect(next).toEqual({ ...d, army: true });
      expect(d.army).toBe(false);
    });
  });

  describe('a press on a toggle', () => {
    const fake = (initial?: string) => {
      const data = new Map<string, string>(initial === undefined ? [] : [[TILE_PREF_KEY, initial]]);
      return {
        data,
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      };
    };
    const saved = (s: ReturnType<typeof fake>) => JSON.parse(s.data.get(TILE_PREF_KEY)!) as unknown;

    it('flips what this tab shows and saves it', () => {
      const s = fake();
      expect(pressTile('army', false, s)).toBe(true);
      expect(saved(s)).toEqual({ ...defaultTileState(), army: true });
      expect(pressTile('goals', true, s)).toBe(false);
      expect(saved(s)).toEqual({ ...defaultTileState(), army: true, goals: false });
    });
    it('keeps what another tab saved for the other tiles', () => {
      const s = fake(JSON.stringify({ ...defaultTileState(), queue: true, people: true }));
      pressTile('army', false, s);
      expect(saved(s)).toEqual({ ...defaultTileState(), queue: true, people: true, army: true });
    });
    it('flips what this tab shows even when the saved value for its tile differs', () => {
      const s = fake(JSON.stringify({ ...defaultTileState(), army: true }));
      expect(pressTile('army', false, s)).toBe(true);
      expect(saved(s)).toEqual({ ...defaultTileState(), army: true });
    });
    it('cleans a hostile saved value: only tile ids with booleans are written back', () => {
      const s = fake(
        '{"__proto__":{"polluted":true},"constructor":{"x":1},"evil":"<img>","army":"yes","queue":true,"people":[1]}',
      );
      pressTile('rivals', false, s);
      const got = saved(s) as Record<string, unknown>;
      expect(Object.keys(got).sort()).toEqual([...TILE_IDS].sort());
      expect(Object.values(got).every((v) => typeof v === 'boolean')).toBe(true);
      expect(got).toEqual({ ...defaultTileState(), queue: true, rivals: true });
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      s.data.set(TILE_PREF_KEY, 'not json');
      pressTile('army', false, s);
      expect(saved(s)).toEqual({ ...defaultTileState(), army: true });
    });
    it('ignores a saved value over the cap and a blocked store', () => {
      const s = fake('x'.repeat(5000));
      pressTile('army', false, s);
      expect(saved(s)).toEqual({ ...defaultTileState(), army: true });
      const blocked = {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
        removeItem: () => {},
      };
      expect(pressTile('army', false, blocked)).toBe(true);
    });
  });

  describe('collapsed-heading notes', () => {
    it('says how many entries wait, nothing when none do', () => {
      expect(openAttention(3)).toBe(' · 3 open');
      expect(openAttention(1)).toBe(' · 1 open');
      expect(openAttention(0)).toBe('');
    });
    it('says when an invasion arrives, nothing without one', () => {
      expect(invasionAttention(24)).toBe(' · invasion in 24 s');
      expect(invasionAttention(null)).toBe('');
    });
    it('carries the sick while a plague runs', () => {
      expect(plagueAttention(113)).toBe(' · plague, 113 sick');
      expect(plagueAttention(0)).toBe('');
    });
    it('carries the next goal', () => {
      expect(goalAttention('Next: 20 people')).toBe(' · Next: 20 people');
    });
  });
});
