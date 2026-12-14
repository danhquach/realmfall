import { SPEEDS, speedLabel, speedStatus, stepSpeed, type Speed } from '../core/speed.ts';
import { el, setText } from './dom.ts';
import type { Layout } from './layout.ts';

/**
 * Builds the speed control (docs/design.md §14) in `layout.speed` once: a radio group of
 * Pause, 0.5×, 1×, 2× and 4× with the current speed in text beside it. Mouse, touch, Enter
 * and Space pick a button; Left/Up and Right/Down move to the neighbour and pick it, Home and
 * End the first and last, and only the picked button is in the tab order. `pick` is told each
 * new speed.
 */
export function mountSpeedControl(
  layout: Layout,
  initial: Speed,
  pick: (speed: Speed) => void,
): void {
  const group = layout.speed;
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Game speed');
  const now = el('span', 'speed-now');
  const buttons = SPEEDS.map((s) => {
    const b = el('button', undefined, speedLabel(s));
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => choose(s));
    return b;
  });
  group.append(...buttons, now);

  let current: Speed = initial;
  function show(speed: Speed): void {
    current = speed;
    buttons.forEach((b, i) => {
      const on = SPEEDS[i] === speed;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    setText(now, speedStatus(speed));
  }
  function choose(speed: Speed): void {
    if (speed !== current) {
      show(speed);
      pick(speed);
    }
  }
  group.addEventListener('keydown', (e) => {
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? stepSpeed(current, 1)
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? stepSpeed(current, -1)
          : e.key === 'Home'
            ? SPEEDS[0]
            : e.key === 'End'
              ? SPEEDS[SPEEDS.length - 1]
              : undefined;
    if (to === undefined) return;
    e.preventDefault();
    choose(to);
    buttons[SPEEDS.indexOf(current)]!.focus();
  });
  show(initial);
}
