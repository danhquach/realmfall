import { describe, expect, it } from 'vitest';
import { DEFER_MAX_MS, emptySlots, slotPetitions } from './petitionSlots.ts';
import type { Construction } from './model.ts';

// Two groups as in the Petitions tile: Civil (tavern, storehouse), Industrial (mill, mine, blacksmith).
const GROUP: Partial<Record<Construction, number>> = {
  tavern: 0,
  storehouse: 0,
  mill: 1,
  bakery: 0,
  mine: 1,
  blacksmith: 1,
};
const groupOf = (c: Construction) => GROUP[c]!;
const start = () => emptySlots([2, 3]);
const seat = (open: Construction[], settle = true, prev = start(), now = 0) =>
  slotPetitions(prev, open, groupOf, settle, now);

describe('slotPetitions (§14)', () => {
  it('seats each petition on the first free card of its own group', () => {
    const s = seat(['mine', 'tavern']);
    expect(s.slots).toEqual([
      ['tavern', null],
      ['mine', null, null],
    ]);
    expect(s.shown).toEqual([1, 1]);
  });

  it('shows nothing when nothing is open', () => {
    expect(seat([])).toEqual(start());
  });

  it('keeps a petition on its card while others close and open', () => {
    const a = seat(['mill', 'mine']);
    const b = seat(['mine', 'blacksmith'], false, a);
    // Mine keeps its card; the new petition takes the first free one, the closed Mill's.
    expect(b.slots[1]).toEqual(['blacksmith', 'mine', null]);
    expect(b.shown[1]).toBe(2);
  });

  it('closes the gap of a closed card only once the pointer leaves', () => {
    const a = seat(['mill', 'mine']);
    const held = seat(['mine'], false, a);
    expect(held.slots[1]).toEqual([null, 'mine', null]);
    expect(held.shown[1]).toBe(2);
    const settled = seat(['mine'], true, held);
    expect(settled.slots[1]).toEqual(['mine', null, null]);
    expect(settled.shown[1]).toBe(1);
  });

  it('keeps a trailing closed card on show while the pointer is in the list', () => {
    const a = seat(['tavern', 'storehouse', 'mill']);
    const held = seat(['tavern', 'mill'], false, a);
    expect(held.shown).toEqual([2, 1]);
    expect(seat(['tavern', 'mill'], true, held).shown).toEqual([1, 1]);
  });

  it('defers a new group in front of a card on show while the pointer is in the list', () => {
    const a = seat(['mill']);
    const held = seat(['mill', 'tavern'], false, a);
    expect(held.slots[0]).toEqual([null, null]);
    expect(held.shown).toEqual([0, 1]);
    // It is seated once the pointer leaves, and the card behind it moves then.
    const settled = seat(['mill', 'tavern'], true, held);
    expect(settled.slots[0]).toEqual(['tavern', null]);
    expect(settled.shown).toEqual([1, 1]);
  });

  it('seats a deferred petition after DEFER_MAX_MS even while the pointer stays in the list', () => {
    const a = seat(['mill']);
    const held = seat(['mill', 'tavern'], false, a, 1000);
    expect(held.waitingSince).toBe(1000);
    const still = seat(['mill', 'tavern'], false, held, 1000 + DEFER_MAX_MS - 1);
    expect(still.slots[0]).toEqual([null, null]);
    expect(still.waitingSince).toBe(1000);
    const late = seat(['mill', 'tavern'], false, still, 1000 + DEFER_MAX_MS);
    expect(late.slots[0]).toEqual(['tavern', null]);
    expect(late.shown).toEqual([1, 1]);
    expect(late.waitingSince).toBeNull();
  });

  it('starts the wait over for a petition that waits after the last one was seated', () => {
    const a = seat(['mill']);
    const first = seat(['mill', 'tavern'], false, a, 0);
    const seated = seat(['mill', 'tavern'], false, first, DEFER_MAX_MS);
    const next = seat(['mill', 'tavern', 'storehouse'], false, seated, DEFER_MAX_MS + 10);
    expect(next.slots[0]).toEqual(['tavern', null]);
    expect(next.waitingSince).toBe(DEFER_MAX_MS + 10);
  });

  it('clears the wait once the pointer leaves', () => {
    const a = seat(['mill']);
    const held = seat(['mill', 'tavern'], false, a, 5);
    expect(seat(['mill', 'tavern'], true, held, 6).waitingSince).toBeNull();
  });

  it('defers a card that would extend a group in front of a card on show', () => {
    const a = seat(['tavern', 'mill']);
    const held = seat(['tavern', 'mill', 'storehouse'], false, a);
    expect(held.slots[0]).toEqual(['tavern', null]);
    expect(held.shown).toEqual([1, 1]);
  });

  it('seats a card into a gap inside what is shown, even while the pointer is in the list', () => {
    const a = seat(['tavern', 'storehouse', 'mill']);
    const gap = seat(['storehouse', 'mill'], false, a);
    const filled = seat(['storehouse', 'mill', 'tavern'], false, gap);
    expect(filled.slots[0]).toEqual(['tavern', 'storehouse']);
    expect(filled.shown).toEqual([2, 1]);
  });

  it('seats a new group at once while nothing sits behind it', () => {
    const a = seat(['tavern']);
    const held = seat(['tavern', 'mill'], false, a);
    expect(held.slots[1]).toEqual(['mill', null, null]);
    expect(held.shown).toEqual([1, 1]);
  });

  it('leaves the state it was given unchanged', () => {
    const a = seat(['mill']);
    const copy = JSON.stringify(a);
    seat(['tavern'], true, a);
    expect(JSON.stringify(a)).toBe(copy);
  });
});
