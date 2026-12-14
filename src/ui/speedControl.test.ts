import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEEDS, type Speed } from '../core/speed.ts';
import { FakeDoc, FakeEl, keydown } from './fakeDom.ts';
import { mountSpeedControl } from './speedControl.ts';

let doc: FakeDoc;
let group: FakeEl;
let pick: ReturnType<typeof vi.fn<(speed: Speed) => void>>;

const buttons = () => group.children.filter((c) => c.tag === 'button');
const text = () => group.children.find((c) => c.tag === 'span')!.textContent;
const checked = () => buttons().map((b) => b.getAttribute('aria-checked'));
const tabbable = () => buttons().map((b) => b.tabIndex);
const click = (i: number) => buttons()[i]!.dispatchEvent(new Event('click'));
/** Presses `key` with focus on the picked button; returns the event, to see whether it was handled. */
const press = (key: string): Event => {
  const e = keydown(key);
  group.dispatchEvent(e);
  return e;
};

function mount(initial: Speed): void {
  pick = vi.fn();
  mountSpeedControl({ speed: group } as never, initial, pick);
}

beforeEach(() => {
  doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  group = new FakeEl('div', doc);
});
afterEach(() => vi.unstubAllGlobals());

describe('the speed control (§14)', () => {
  it('is a radio group of Pause, 0.5×, 1×, 2× and 4×, with the speed in text', () => {
    mount(1);
    expect(group.getAttribute('role')).toBe('radiogroup');
    expect(group.getAttribute('aria-label')).toBe('Game speed');
    expect(buttons().map((b) => b.textContent)).toEqual(['Pause', '0.5×', '1×', '2×', '4×']);
    expect(buttons().every((b) => b.getAttribute('role') === 'radio' && b.type === 'button')).toBe(
      true,
    );
    expect(text()).toBe('Speed 1×');
  });

  it('shows the saved speed at once: one checked, only it in the tab order', () => {
    mount(2);
    expect(checked()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(tabbable()).toEqual([-1, -1, -1, 0, -1]);
    expect(text()).toBe('Speed 2×');
    expect(pick).not.toHaveBeenCalled();
  });

  it('says Paused on Pause', () => {
    mount(0);
    expect(text()).toBe('Paused');
    expect(checked()[0]).toBe('true');
  });

  it('picks on a click and updates the checks, the tab order and the text', () => {
    mount(1);
    click(4);
    expect(pick).toHaveBeenCalledExactlyOnceWith(4);
    expect(checked()).toEqual(['false', 'false', 'false', 'false', 'true']);
    expect(tabbable()).toEqual([-1, -1, -1, -1, 0]);
    expect(text()).toBe('Speed 4×');
    click(0);
    expect(pick).toHaveBeenLastCalledWith(0);
    expect(text()).toBe('Paused');
  });

  it('does not call pick when the speed is unchanged', () => {
    mount(1);
    click(2);
    press('Home');
    press('Home');
    expect(pick).toHaveBeenCalledTimes(1);
    expect(pick).toHaveBeenCalledWith(0);
  });

  it.each([
    ['ArrowRight', 1],
    ['ArrowDown', 1],
    ['ArrowLeft', -1],
    ['ArrowUp', -1],
  ])('%s moves to the neighbour, picks it and moves focus', (key, step) => {
    mount(1);
    const e = press(key);
    const to = SPEEDS[SPEEDS.indexOf(1) + step]!;
    expect(pick).toHaveBeenCalledExactlyOnceWith(to);
    expect(doc.activeElement).toBe(buttons()[SPEEDS.indexOf(to)]);
    expect(e.defaultPrevented).toBe(true);
  });

  it('Home and End go to the first and last speed', () => {
    mount(1);
    press('End');
    expect(pick).toHaveBeenLastCalledWith(4);
    expect(doc.activeElement).toBe(buttons()[4]);
    press('Home');
    expect(pick).toHaveBeenLastCalledWith(0);
    expect(doc.activeElement).toBe(buttons()[0]);
  });

  it('stops at either end: no wrap, no pick, focus stays on the picked button', () => {
    mount(4);
    press('ArrowRight');
    expect(pick).not.toHaveBeenCalled();
    expect(doc.activeElement).toBe(buttons()[4]);
    expect(text()).toBe('Speed 4×');
  });

  it('leaves other keys alone', () => {
    mount(1);
    for (const key of ['Tab', 'Enter', ' ', 'a', 'PageDown']) {
      expect(press(key).defaultPrevented).toBe(false);
    }
    expect(pick).not.toHaveBeenCalled();
    expect(doc.activeElement).toBeNull();
  });
});
