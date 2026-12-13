import { describe, expect, it } from 'vitest';
import {
  MOUSE_SLOP,
  OPEN_BAR_TEXT,
  TOUCH_SLOP,
  blockedText,
  finishPlan,
  keyAction,
  moveDecision,
  nextAnnouncement,
} from './boxGesture.ts';
import { defaultOrder, placeBox, type BoxId } from './boxOrder.ts';

const BEFORE = defaultOrder();
const MOVED = placeBox(BEFORE, 'wood', 0);
const key = (
  k: string,
  mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {},
) => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...mods,
});

describe('pointer moves', () => {
  it('a mouse picks a box up once it has moved past the slop, and not before', () => {
    expect(moveDecision({ mouse: true, active: false }, MOUSE_SLOP)).toBe('wait');
    expect(moveDecision({ mouse: true, active: false }, MOUSE_SLOP + 1)).toBe('begin');
  });
  it('a finger that drifts before the long press gives up (it is scrolling)', () => {
    expect(moveDecision({ mouse: false, active: false }, TOUCH_SLOP)).toBe('wait');
    expect(moveDecision({ mouse: false, active: false }, TOUCH_SLOP + 1)).toBe('cancel');
  });
  it('a picked-up box follows the pointer whatever the distance', () => {
    expect(moveDecision({ mouse: false, active: true }, 500)).toBe('drag');
    expect(moveDecision({ mouse: true, active: true }, 0)).toBe('drag');
  });
});

describe('ending a drag', () => {
  it('a release that changed the order saves and announces', () => {
    expect(finishPlan(true, true, BEFORE, MOVED)).toEqual({
      kind: 'drop',
      restore: null,
      save: true,
    });
  });
  it('a release that left the order as it was does nothing: no save, no announcement', () => {
    expect(finishPlan(true, true, BEFORE, BEFORE).kind).toBe('none');
    expect(finishPlan(true, true, BEFORE, BEFORE).save).toBe(false);
    expect(finishPlan(true, true, BEFORE, defaultOrder()).save).toBe(false);
  });
  it('a press that never became a drag does nothing, released or cancelled', () => {
    expect(finishPlan(false, true, BEFORE, MOVED).kind).toBe('none');
    expect(finishPlan(false, false, BEFORE, MOVED)).toEqual({
      kind: 'none',
      restore: null,
      save: false,
    });
  });
  it('Escape, a release outside the window, blur or a hidden tab (all a cancel) put the old order back and save nothing', () => {
    const plan = finishPlan(true, false, BEFORE, MOVED);
    expect(plan).toEqual({ kind: 'cancel', restore: BEFORE, save: false });
  });
  it('a cancel before anything moved restores nothing but is still announced', () => {
    expect(finishPlan(true, false, BEFORE, BEFORE)).toEqual({
      kind: 'cancel',
      restore: null,
      save: false,
    });
  });
});

describe('key presses', () => {
  it('Escape cancels only while a drag is on', () => {
    expect(keyAction(key('Escape'), true)).toEqual({ kind: 'cancel-drag' });
    expect(keyAction(key('Escape'), false)).toEqual({ kind: 'none' });
  });
  it('arrows do nothing while a box is held', () => {
    expect(keyAction(key('ArrowLeft', { altKey: true }), true)).toEqual({ kind: 'none' });
    expect(keyAction(key('ArrowRight'), true)).toEqual({ kind: 'none' });
  });
  it('Alt+arrow moves, a plain arrow walks, other combinations do nothing', () => {
    expect(keyAction(key('ArrowLeft', { altKey: true }), false)).toEqual({
      kind: 'move',
      step: -1,
    });
    expect(keyAction(key('ArrowRight', { altKey: true }), false)).toEqual({
      kind: 'move',
      step: 1,
    });
    expect(keyAction(key('ArrowRight'), false)).toEqual({ kind: 'walk', step: 1 });
    expect(keyAction(key('ArrowRight', { ctrlKey: true }), false).kind).toBe('none');
    expect(keyAction(key('ArrowRight', { metaKey: true, altKey: true }), false).kind).toBe('none');
    expect(keyAction(key('ArrowRight', { shiftKey: true }), false).kind).toBe('none');
    expect(keyAction(key('a'), false).kind).toBe('none');
  });
});

describe('why a key press could not move a box', () => {
  const none = () => false;
  const all = () => true;
  const phonePinned = (id: BoxId) => id === 'realm';
  it('says "already" only at a real end of the line', () => {
    expect(blockedText(BEFORE, 'realm', -1, { shown: all, pinned: none })).toBe(
      'People and Mood is already first on the kingdom line.',
    );
    expect(blockedText(BEFORE, 'army', 1, { shown: all, pinned: none })).toBe(
      'Soldiers is already last on the military line.',
    );
  });
  it('treats boxes that are not shown as no box', () => {
    const lastShown = (id: BoxId) => id !== 'realm';
    expect(blockedText(BEFORE, 'apples', 1, { shown: lastShown, pinned: none })).toBe(
      'Apples is already last on the kingdom line.',
    );
  });
  it('names pinned People and Mood instead of claiming an end', () => {
    const text = blockedText(BEFORE, 'grain', -1, { shown: all, pinned: phonePinned });
    expect(text).not.toMatch(/already/);
    expect(text).toBe("Grain can't move past People and Mood, which keep their place on a phone.");
  });
  it('says to open the bar when the boxes that follow are only cut off', () => {
    expect(blockedText(BEFORE, 'flour', 1, { shown: all, pinned: none })).toBe(OPEN_BAR_TEXT);
    expect(OPEN_BAR_TEXT).not.toMatch(/already/);
  });
  it('prefers the open-the-bar hint when cut-off boxes lie before the pinned ones', () => {
    expect(blockedText(BEFORE, 'bread', 1, { shown: all, pinned: phonePinned })).toBe(
      OPEN_BAR_TEXT,
    );
  });
  it('says a pinned box keeps its place', () => {
    expect(blockedText(BEFORE, 'realm', -1, { shown: all, pinned: phonePinned })).toBe(
      'People and Mood keeps its place on a phone.',
    );
  });
});

describe('announcements', () => {
  it('a repeat of the last text is changed so it is spoken, and changed back the time after', () => {
    const first = nextAnnouncement('Wood moved.', '');
    expect(first).toBe('Wood moved.');
    const second = nextAnnouncement('Wood moved.', first);
    expect(second).not.toBe(first);
    expect(second.trim()).toBe(first);
    expect(nextAnnouncement('Wood moved.', second)).toBe(first);
  });
  it('a new text is left as it is', () => {
    expect(nextAnnouncement('Flour moved.', 'Wood moved.')).toBe('Flour moved.');
  });
});
