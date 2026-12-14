import { describe, expect, it } from 'vitest';
import { cardsWaitingText, newLinesSummary } from './logText.ts';

describe('Log text (§13, §14)', () => {
  it('says how many cards wait only while the Event cards toggle hides them', () => {
    expect(cardsWaitingText(2, false)).toBe('2 cards waiting');
    expect(cardsWaitingText(1, false)).toBe('1 card waiting');
    expect(cardsWaitingText(0, false)).toBe('');
    expect(cardsWaitingText(2, true)).toBe('');
  });
  it('sums up new lines for screen readers', () => {
    expect(newLinesSummary(6, 'Fire: Fire breaks out.')).toBe(
      'Log: 6 new lines. Latest: Fire: Fire breaks out.',
    );
    expect(newLinesSummary(1, 'Mood falls to Unhappy.')).toBe('Log: Mood falls to Unhappy.');
  });
});
