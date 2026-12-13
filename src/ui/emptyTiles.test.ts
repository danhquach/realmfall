/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../page.css', import.meta.url), 'utf8');
const panels = readFileSync(new URL('./realmPanels.ts', import.meta.url), 'utf8');

describe('empty tiles give their room away (§14)', () => {
  it('drops the empty build queue list, which the dashboard grid would otherwise keep as a row', () => {
    expect(css).toMatch(/\n\[hidden\] \{\s*display: none !important;/);
    expect(panels).toContain('queueList.hidden = view.length === 0;');
    // The status line ("Empty. Up to 5 sites.") stays as the tile's one line.
    expect(panels).toContain('`Empty. Up to ${QUEUE_MAX} sites.`');
  });

  it('hides the training list with nobody training, and the warning with no invasion', () => {
    expect(panels).toContain('trainList.hidden = recruits.length === 0;');
    expect(panels).toContain('warnLine.hidden = alert === null;');
  });

  it('moves focus off a control before its list is hidden', () => {
    expect(panels).toContain('if (alert === null) keepFocus(warnLine, trainStatus);');
    expect(panels).toContain('keepFocus(li, queueStatus);');
    expect(panels).toContain('keepFocus(li, trainStatus);');
  });

  it('lets a unit row wrap its Train button instead of running sideways in a narrow column', () => {
    const li = /\.units li \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(li).toMatch(/flex-wrap: wrap;/);
    expect(/\.units \.order \{[^}]*\}/.exec(css)?.[0] ?? '').toMatch(/margin-left: auto;/);
  });

  it('keeps the collapsed-queue room rule off an empty queue, which has nothing to free', () => {
    expect(css.replace(/\s+/g, ' ')).toContain(
      '.app:has(.queue-area .panel.collapsed):not(:has(.queue[hidden])):not( :has(.chronicle-area .panel.collapsed) )',
    );
  });
});
