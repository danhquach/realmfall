import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, mountBoxOrder } from './boxDrag.ts';
import { defaultOrder, type BoxId } from './boxOrder.ts';

/**
 * boxDrag.ts wired to fakes: Node's own EventTarget stands in for the page, so no DOM library is needed.
 * The fakes count every listener added and removed, so a drag that ends must leave none behind.
 */
class Tracked extends EventTarget {
  private readonly registered = new Map<string, Set<unknown>>();
  get listeners(): number {
    let n = 0;
    for (const set of this.registered.values()) n += set.size;
    return n;
  }
  override addEventListener(type: string, fn: EventListenerOrEventListenerObject | null): void {
    if (!fn) return;
    const set = this.registered.get(type) ?? new Set();
    set.add(fn);
    this.registered.set(type, set);
    super.addEventListener(type, fn);
  }
  override removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null): void {
    if (!fn) return;
    this.registered.get(type)?.delete(fn);
    super.removeEventListener(type, fn);
  }
}

class FakeEl extends Tracked {
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classes = new Set<string>();
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  textContent = '';
  className = '';
  hidden = false;
  inert = false;
  title = '';
  type = '';
  id = '';
  classList = {
    add: (c: string) => void this.classes.add(c),
    remove: (c: string) => void this.classes.delete(c),
  };
  get nextSibling(): FakeEl | null {
    const p = this.parent;
    return p ? (p.children[p.children.indexOf(this) + 1] ?? null) : null;
  }
  append(...nodes: FakeEl[]): void {
    for (const n of nodes) this.insertBefore(n, null);
  }
  insertBefore(node: FakeEl, ref: FakeEl | null): void {
    node.parent?.children.splice(node.parent.children.indexOf(node), 1);
    node.parent = this;
    const at = ref ? this.children.indexOf(ref) : -1;
    if (at < 0) this.children.push(node);
    else this.children.splice(at, 0, node);
  }
  after(): void {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  focus(): void {}
  captured: number[] = [];
  setPointerCapture(id: number): void {
    this.captured.push(id);
  }
  getBoundingClientRect() {
    return { left: 0, width: 100, top: 0, bottom: 20 };
  }
  closest(): FakeEl {
    return this;
  }
}

class FakeDoc extends Tracked {
  hidden = false;
  under: FakeEl | null = null;
  createElement(): FakeEl {
    return new FakeEl();
  }
  elementFromPoint(): FakeEl | null {
    return this.under;
  }
}

const ev = (type: string, props: Record<string, unknown> = {}) =>
  Object.assign(new Event(type, { cancelable: true }), props);
const down = (type: string, extra: Record<string, unknown> = {}) =>
  ev('pointerdown', {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    pointerType: type,
    clientX: 0,
    clientY: 0,
    ...extra,
  });
const move = (x: number) => ev('pointermove', { pointerId: 1, clientX: x, clientY: 5 });
const key = (k: string, altKey = false) =>
  ev('keydown', { key: k, altKey, ctrlKey: false, metaKey: false, shiftKey: false });

let win: Tracked;
let doc: FakeDoc;
let lists: { kingdom: FakeEl; military: FakeEl };
let lis: Map<BoxId, FakeEl>;
let live: FakeEl;
const save = vi.fn();
const pinnedIds = new Set<BoxId>();
let sync: () => void;

// The goods in order; the realm cluster stands first on the line and is left out.
const kingdom = () =>
  lists.kingdom.children
    .map((l) => l.dataset.id)
    .filter((id) => id !== 'realm')
    .slice(0, 4);
const total = () =>
  win.listeners + doc.listeners + [...lis.values()].reduce((n, l) => n + l.listeners, 0);

beforeEach(() => {
  vi.useFakeTimers();
  save.mockReset();
  win = new Tracked();
  doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) });
  vi.stubGlobal('addEventListener', (t: string, f: EventListener) => win.addEventListener(t, f));
  vi.stubGlobal('removeEventListener', (t: string, f: EventListener) =>
    win.removeEventListener(t, f),
  );
  lists = { kingdom: new FakeEl(), military: new FakeEl() };
  lis = new Map();
  const order = defaultOrder();
  for (const line of ['kingdom', 'military'] as const) {
    for (const id of order[line]) {
      const li = new FakeEl();
      lis.set(id, li);
      lists[line].append(li);
    }
  }
  live = new FakeEl();
  pinnedIds.clear();
  sync = mountBoxOrder({
    lists: lists as never,
    boxes: lis as never,
    tools: new FakeEl() as never,
    live: live as never,
    initial: order,
    save,
    reachable: () => true,
    pinned: (id) => pinnedIds.has(id),
    clipped: () => false,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Presses wood with a mouse and drags it over grain, so the order has changed and the drag is on. */
function dragWoodOverGrain(): FakeEl {
  const wood = lis.get('wood')!;
  wood.dispatchEvent(down('mouse'));
  doc.under = lis.get('grain')!;
  win.dispatchEvent(move(10));
  return wood;
}

describe('a drag in the page (boxDrag wiring)', () => {
  it('moves the other boxes, never the held one, and a release saves once and leaves no listener', () => {
    const base = total();
    const wood = dragWoodOverGrain();
    expect(wood.classes.has('dragging')).toBe(true);
    expect(wood.captured).toEqual([1]);
    expect(kingdom()).toEqual(['wood', 'grain', 'flour', 'bread']);
    expect(total()).toBeGreaterThan(base);
    win.dispatchEvent(ev('pointerup', { pointerId: 1 }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(kingdom()).toEqual(['wood', 'grain', 'flour', 'bread']);
    expect(wood.classes.has('dragging')).toBe(false);
    expect(total()).toBe(base);
  });

  it('a release that left the order alone saves and announces nothing', () => {
    const grain = lis.get('grain')!;
    grain.dispatchEvent(down('mouse'));
    win.dispatchEvent(move(10));
    const said = live.textContent;
    win.dispatchEvent(ev('pointerup', { pointerId: 1 }));
    expect(save).not.toHaveBeenCalled();
    expect(live.textContent).toBe(said);
  });

  const cancels: [string, () => void][] = [
    ['pointercancel', () => win.dispatchEvent(ev('pointercancel', { pointerId: 1 }))],
    [
      'lostpointercapture (released outside the window)',
      () => lis.get('wood')!.dispatchEvent(ev('lostpointercapture')),
    ],
    ['window blur', () => win.dispatchEvent(ev('blur'))],
    [
      'the tab being hidden',
      () => {
        doc.hidden = true;
        doc.dispatchEvent(ev('visibilitychange'));
      },
    ],
    ['Escape', () => lis.get('wood')!.dispatchEvent(key('Escape'))],
  ];
  it.each(cancels)(
    '%s puts the old order back, saves nothing and removes every listener',
    (_name, cancel) => {
      const base = total();
      const wood = dragWoodOverGrain();
      expect(kingdom()[0]).toBe('wood');
      cancel();
      expect(kingdom()).toEqual(['grain', 'flour', 'bread', 'wood']);
      expect(save).not.toHaveBeenCalled();
      expect(wood.classes.has('dragging')).toBe(false);
      expect(live.textContent.trim()).toBe('Move cancelled.');
      expect(total()).toBe(base);
      // a later release does nothing, and a new drag can start
      win.dispatchEvent(ev('pointerup', { pointerId: 1 }));
      expect(save).not.toHaveBeenCalled();
      dragWoodOverGrain();
      expect(kingdom()[0]).toBe('wood');
    },
  );

  it('ignores Alt+arrow while a box is held: nothing is moved or saved', () => {
    dragWoodOverGrain();
    lis.get('flour')!.dispatchEvent(key('ArrowRight', true));
    expect(save).not.toHaveBeenCalled();
    expect(kingdom()).toEqual(['wood', 'grain', 'flour', 'bread']);
  });

  it('moves a box with Alt+arrow when no drag is on, saving and announcing it', () => {
    lis.get('flour')!.dispatchEvent(key('ArrowRight', true));
    expect(kingdom()).toEqual(['grain', 'bread', 'flour', 'wood']);
    expect(save).toHaveBeenCalledTimes(1);
    expect(live.textContent).toMatch(/^Flour moved to place 4/);
  });

  it('moves the realm cluster as one unit by Alt+arrow, announced by its name', () => {
    lis.get('realm')!.dispatchEvent(key('ArrowRight', true));
    const saved = save.mock.calls[0]![0] as { kingdom: string[] };
    expect(saved.kingdom.slice(0, 3)).toEqual(['grain', 'realm', 'flour']);
    expect(saved.kingdom.filter((id) => id === 'realm')).toHaveLength(1);
    expect(live.textContent).toMatch(/^People and Mood moved to place 2 of /);
    expect(lists.kingdom.children[1]!.dataset.id).toBe('realm');
  });

  it('drags the realm cluster as one unit, and a drop on it moves the box that was dragged', () => {
    const realm = lis.get('realm')!;
    realm.dispatchEvent(down('mouse'));
    doc.under = lis.get('flour')!;
    win.dispatchEvent(move(60));
    expect(realm.classes.has('dragging')).toBe(true);
    expect(lists.kingdom.children.slice(0, 3).map((l) => l.dataset.id)).toEqual([
      'grain',
      'flour',
      'realm',
    ]);
    win.dispatchEvent(ev('pointerup', { pointerId: 1 }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(live.textContent).toMatch(/^People and Mood moved to place 3 of /);
    // Another box dropped over the cluster goes to the cluster's place, never inside it.
    const wood = lis.get('wood')!;
    wood.dispatchEvent(down('mouse'));
    doc.under = realm;
    win.dispatchEvent(move(10));
    expect(lists.kingdom.children.slice(0, 4).map((l) => l.dataset.id)).toEqual([
      'grain',
      'flour',
      'wood',
      'realm',
    ]);
  });

  it.each(['touch', 'pen'])(
    'a %s picks a box up only after a long press, and a small drift cancels it',
    (type) => {
      const base = total();
      const wood = lis.get('wood')!;
      wood.dispatchEvent(down(type));
      win.dispatchEvent(move(3));
      expect(wood.classes.has('dragging')).toBe(false);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      expect(wood.classes.has('dragging')).toBe(true);
      win.dispatchEvent(ev('pointercancel', { pointerId: 1 }));
      expect(total()).toBe(base);
      wood.dispatchEvent(down(type));
      win.dispatchEvent(move(50));
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      expect(wood.classes.has('dragging')).toBe(false);
      expect(total()).toBe(base);
    },
  );

  it('a pen is not picked up by moving, like a mouse is', () => {
    const wood = lis.get('wood')!;
    wood.dispatchEvent(down('pen'));
    // Past a mouse's 4 px pick-up slop, under the 10 px drift that cancels a long press.
    win.dispatchEvent(move(7));
    expect(wood.classes.has('dragging')).toBe(false);
  });

  it('takes the hint and shortcuts off the realm cluster when it becomes pinned (a phone) and puts them back when it is movable again', () => {
    const realm = lis.get('realm')!;
    expect(realm.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowLeft Alt+ArrowRight');
    pinnedIds.add('realm');
    sync();
    expect(realm.hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(realm.hasAttribute('aria-describedby')).toBe(false);
    expect(realm.dataset.pinned).toBe('true');
    pinnedIds.clear();
    sync();
    expect(realm.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowLeft Alt+ArrowRight');
    expect(realm.getAttribute('aria-describedby')).toBe('box-order-hint');
    expect(realm.dataset.pinned).toBeUndefined();
  });
});
