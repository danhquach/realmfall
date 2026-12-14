/**
 * A just-enough DOM for the UI wiring tests: Node's own EventTarget stands in for the page, so no
 * DOM library is needed. Moving a node that holds focus drops focus, as a browser does.
 */
export class FakeEl extends EventTarget {
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classes = new Set<string>();
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  textContent = '';
  className = '';
  hidden = false;
  tabIndex = 0;
  type = '';
  style = { setProperty: () => {} };
  offsetHeight = 0;
  classList = { add: (c: string) => void this.classes.add(c) };
  readonly tag: string;
  private readonly doc: FakeDoc | null;
  constructor(tag = 'div', doc: FakeDoc | null = null) {
    super();
    this.tag = tag;
    this.doc = doc;
  }
  append(...nodes: FakeEl[]): void {
    for (const n of nodes) {
      this.detach(n);
      n.parent = this;
      this.children.push(n);
    }
  }
  after(...nodes: FakeEl[]): void {
    const p = this.parent!;
    for (const n of nodes) {
      this.detach(n);
      n.parent = p;
      p.children.splice(p.children.indexOf(this) + 1, 0, n);
    }
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((c) => c.contains(node));
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  focus(): void {
    if (this.doc) this.doc.activeElement = this;
  }
  /** Removes `n` from where it is; a node holding focus loses it. */
  private detach(n: FakeEl): void {
    n.parent?.children.splice(n.parent.children.indexOf(n), 1);
    n.parent = null;
    if (this.doc?.activeElement && n.contains(this.doc.activeElement))
      this.doc.activeElement = null;
  }
}

export class FakeDoc {
  activeElement: FakeEl | null = null;
  createElement(tag: string): FakeEl {
    return new FakeEl(tag, this);
  }
}

export const keydown = (key: string): Event =>
  Object.assign(new Event('keydown', { cancelable: true }), { key });
