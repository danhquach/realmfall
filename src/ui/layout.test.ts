import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDoc, FakeEl } from './fakeDom.ts';
import { mountLayout } from './layout.ts';

/** A media query the test can flip. */
class FakeQuery extends EventTarget {
  matches = false;
  flip(matches: boolean): void {
    this.matches = matches;
    this.dispatchEvent(Object.assign(new Event('change'), { matches }));
  }
}

let doc: FakeDoc;
let phone: FakeQuery;

beforeEach(() => {
  doc = new FakeDoc();
  phone = new FakeQuery();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('matchMedia', () => phone);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('the phone tabs (§14)', () => {
  it('names the third tab Log and counts waiting petitions and event cards on their own tabs', () => {
    const root = new FakeEl('div', doc);
    const layout = mountLayout(root as never);
    const tabs = root.children.find((c) => c.tag === 'nav')!.children;
    expect(tabs.map((t) => t.dataset.tab)).toEqual(['build', 'realm', 'log']);
    expect(tabs[2]!.textContent).toBe('Log');
    layout.setWaiting(3);
    layout.setCardsWaiting(1);
    expect(tabs[0]!.getAttribute('aria-label')).toBe('Build: 3 decisions wait');
    expect(tabs[2]!.getAttribute('aria-label')).toBe('Log: 1 card waits');
    layout.setCardsWaiting(0);
    expect(tabs[2]!.getAttribute('aria-label')).toBe('Log');
  });
});

describe('the speed control in the layout (§14)', () => {
  it('sits in the stores bar, and under the tab bar on a phone', () => {
    const root = new FakeEl('div', doc);
    const layout = mountLayout(root as never);
    const speed = layout.speed as unknown as FakeEl;
    const header = root.children.find((c) => c.tag === 'header')!;
    const tabs = root.children.find((c) => c.tag === 'nav')!;
    expect(speed.parent).toBe(header);
    phone.flip(true);
    expect(speed.parent).toBe(root);
    expect(root.children[root.children.indexOf(tabs) + 1]).toBe(speed);
    phone.flip(false);
    expect(speed.parent).toBe(header);
  });

  it('keeps focus on a speed button when the window crosses the phone breakpoint', () => {
    const root = new FakeEl('div', doc);
    const layout = mountLayout(root as never);
    const speed = layout.speed as unknown as FakeEl;
    const button = speed.children.find((c) => c.tag === 'button') ?? new FakeEl('button', doc);
    speed.append(button);
    button.focus();
    phone.flip(true);
    expect(doc.activeElement).toBe(button);
    phone.flip(false);
    expect(doc.activeElement).toBe(button);
  });

  it('still shows the tab that holds focus when narrowing to a phone', () => {
    const root = new FakeEl('div', doc);
    const layout = mountLayout(root as never);
    const log = layout.log as unknown as FakeEl;
    const inside = new FakeEl('button', doc);
    log.append(inside);
    inside.focus();
    phone.flip(true);
    expect(root.dataset.tab).toBe('log');
  });
});
