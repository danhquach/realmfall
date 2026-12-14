import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEED, SPEEDS, parseSpeed, speedLabel, speedStatus, stepSpeed } from './speed.ts';

const ZERO_WIDTH = String.fromCodePoint(0x200b);
const BIDI_OVERRIDE = String.fromCodePoint(0x202e);
const FULLWIDTH_FOUR = String.fromCodePoint(0xff14);

describe('parseSpeed', () => {
  it.each([
    ['0', 0],
    ['0.5', 0.5],
    ['1', 1],
    ['2', 2],
    ['4', 4],
  ])('accepts %s', (value, speed) => {
    expect(parseSpeed(value)).toBe(speed);
  });

  it('accepts exactly the speeds of the control', () => {
    expect(SPEEDS.map((s) => parseSpeed(String(s)))).toEqual([...SPEEDS]);
  });

  it.each([
    null,
    '',
    '5', // the old dev speeds are gone
    '20',
    '-1',
    '3',
    '0.50',
    '.5',
    '2.0',
    '+1',
    '-0',
    '00',
    ' 2',
    '2 ',
    '1e0',
    '0x2',
    'Infinity',
    'NaN',
    'true',
    '4' + ZERO_WIDTH,
    BIDI_OVERRIDE + '4',
    FULLWIDTH_FOUR,
    '9'.repeat(100_000),
    '<img src=x onerror=alert(1)>',
    '__proto__',
    'constructor',
    '{"speed":2}',
  ])('falls back to 1× for %j', (value) => {
    expect(parseSpeed(value)).toBe(DEFAULT_SPEED);
    expect(DEFAULT_SPEED).toBe(1);
  });
});

describe('the speed texts', () => {
  it('labels each button', () => {
    expect(SPEEDS.map(speedLabel)).toEqual(['Pause', '0.5×', '1×', '2×', '4×']);
  });
  it('says the current speed in words', () => {
    expect(SPEEDS.map(speedStatus)).toEqual([
      'Paused',
      'Speed 0.5×',
      'Speed 1×',
      'Speed 2×',
      'Speed 4×',
    ]);
  });
});

describe('stepSpeed', () => {
  it('moves along the speeds and stops at either end', () => {
    expect(stepSpeed(1, 1)).toBe(2);
    expect(stepSpeed(1, -1)).toBe(0.5);
    expect(stepSpeed(4, 1)).toBe(4);
    expect(stepSpeed(0, -1)).toBe(0);
    expect(stepSpeed(0, 99)).toBe(4);
  });
});
