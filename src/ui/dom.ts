/** Writes only on change, so the per-frame redraw doesn't churn the DOM. */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function panel(title: string): HTMLElement {
  const section = el('section', 'panel');
  section.append(el('h2', undefined, title));
  return section;
}

/**
 * A button greyed out with aria-disabled rather than `disabled`, so it keeps
 * keyboard focus when a press uses up the last of a cost or fills the queue.
 */
export function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', undefined, label);
  b.type = 'button';
  b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') !== 'true') onClick();
  });
  return b;
}

/** Sets the accessible name, writing only on change. */
export function setLabel(el: HTMLElement, label: string): void {
  if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
}

export function setEnabled(b: HTMLButtonElement, enabled: boolean): void {
  const value = String(!enabled);
  if (b.getAttribute('aria-disabled') !== value) b.setAttribute('aria-disabled', value);
}

/**
 * When focus is inside `gone`, which is about to be emptied or hidden, moves it to `to`, so a
 * keyboard player isn't dropped to the top of the page (§14).
 */
export function keepFocus(gone: HTMLElement, to: HTMLElement): void {
  if (gone.contains(document.activeElement)) to.focus();
}

/** A line cut short on screen keeps its whole text as a tooltip. */
export function fullText(line: HTMLElement): void {
  const text = line.textContent ?? '';
  if (line.title !== text) line.title = text;
}
