import { describe, expect, it } from 'vitest';
import type { CardView } from '../core/cards.ts';
import type { PetitionView } from '../core/petitions.ts';
import {
  entryView,
  eventDetails,
  eventLine,
  optionName,
  petitionDetails,
  petitionLine,
  pruneExpanded,
  repaintExpanded,
  toggleExpanded,
} from './entryText.ts';

const petition: PetitionView = {
  building: 'tavern',
  name: 'Tavern',
  label: 'Tavern',
  backers: 11,
  people: 134,
  asks: '',
  share: 0.082,
  cost: {},
  gives: 'Room to drink',
  faction: 'Farmers',
  why: 'Mood has sat low for a year and some people have no Tavern.',
} as unknown as PetitionView;

const event = {
  id: 'x',
  title: 'Refugees',
  text: 'A band asks for shelter.',
  years: 3,
  options: [
    { label: 'Take them in', effect: '-30 grain, +3 people', block: null, isDefault: false },
    { label: 'Turn them away', effect: 'nothing', block: 'needs 30 grain', isDefault: true },
  ],
} as unknown as CardView;

describe('one-line entries (§14)', () => {
  it('writes a petition line on one line: building, faction, backers and why', () => {
    expect(petitionLine(petition)).toBe(
      'Tavern · Farmers · 11 of 134 back it · Mood has sat low for a year and some people have no Tavern.',
    );
  });

  it('puts every detail in the expanded text, and offers no grant or refusal', () => {
    const d = petitionDetails(petition, 'Civil', '10 wood');
    for (const part of [
      'Farmers · Civil',
      '11 of 134',
      '10 wood',
      'Room to drink',
      'Why: Mood has sat low',
    ]) {
      expect(d).toContain(part);
    }
    expect(d).not.toMatch(/grant|refus/i);
    expect(petitionLine(petition)).not.toMatch(/grant|refus/i);
    expect(petitionDetails({ ...petition, gives: '' }, 'Civil', 'free')).not.toContain('Gives');
  });

  it('names option icon buttons in full, and a greyed one says why', () => {
    expect(optionName(event.options[0])).toBe('Take them in: -30 grain, +3 people');
    expect(optionName(event.options[1])).toBe(
      'Turn them away: nothing (default), but needs 30 grain',
    );
  });

  it('writes an event line and details', () => {
    expect(eventLine(event)).toBe('Refugees · 3 years left');
    expect(eventLine({ ...event, years: 1 })).toBe('Refugees · 1 year left');
    const d = eventDetails(event);
    expect(d).toContain('A band asks for shelter.');
    expect(d).toContain('1. Take them in');
    expect(d).toContain('2. Turn them away');
  });

  it('toggles expansion and keeps it until the entry closes', () => {
    const open = new Set<string>();
    expect(toggleExpanded(open, 'p:tavern')).toBe(true);
    pruneExpanded(open, ['p:tavern', 'e:x']);
    expect(open.has('p:tavern')).toBe(true);
    pruneExpanded(open, ['e:x']);
    expect(open.size).toBe(0);
    toggleExpanded(open, 'p:tavern');
    expect(toggleExpanded(open, 'p:tavern')).toBe(false);
  });

  it('paints aria-expanded and the details from the expanded state', () => {
    expect(entryView(true)).toEqual({ ariaExpanded: 'true', detailsHidden: false });
    expect(entryView(false)).toEqual({ ariaExpanded: 'false', detailsHidden: true });
  });

  it('keeps an entry expanded across repaints, and forgets it when it closes', () => {
    const open = new Set<string>();
    const live = ['petition:tavern', 'event:x'];
    expect(repaintExpanded(open, live, 'petition:tavern').ariaExpanded).toBe('false');
    toggleExpanded(open, 'petition:tavern');
    for (let tick = 0; tick < 3; tick++) {
      expect(repaintExpanded(open, live, 'petition:tavern')).toEqual(entryView(true));
      expect(repaintExpanded(open, live, 'event:x')).toEqual(entryView(false));
    }
    // It closes, then opens again: it starts collapsed.
    expect(repaintExpanded(open, ['event:x'], 'event:x').detailsHidden).toBe(true);
    expect(open.size).toBe(0);
    expect(repaintExpanded(open, live, 'petition:tavern').ariaExpanded).toBe('false');
  });
});
