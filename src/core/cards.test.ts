import { describe, expect, it } from 'vitest';
import { catchUp, MAX_CATCHUP } from './loop.ts';
import {
  answerCard,
  applyEvent,
  CARD,
  CARD_IDS,
  CARDS,
  cardsStep,
  cardViews,
  CHRONICLE_TEXT_MAX,
  createRealm,
  optionBlock,
  openCard,
  population,
  tick,
  YEAR_SECONDS,
  type Realm,
} from './realm.ts';
import { parse, serialize } from './save.ts';

const design = import.meta.glob<string>('/docs/design.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})['/docs/design.md']!;

/** 10 people (all idle), 15 housing, 100 grain, 60 wood: every card can open. */
const base = (): Realm => ({ ...createRealm(5), storehouse: 1 });
const last = (r: Realm) => r.chronicle.at(-1)!;
const events = (r: Realm) => r.chronicle.filter((c) => c.kind === 'events');
const WAIT = CARD.years * YEAR_SECONDS;

describe('event cards (design §12)', () => {
  it('has at least 5 cards, each with two options that differ in cost and effect', () => {
    expect(CARD_IDS.length).toBeGreaterThanOrEqual(5);
    for (const id of CARD_IDS) {
      const [a, b] = CARDS[id].options;
      expect(a.label).not.toBe(b.label);
      expect(a.cost).not.toEqual(b.cost);
      expect(a.effect).not.toEqual(b.effect);
    }
  });

  it('gives every card a free default option', () => {
    for (const id of CARD_IDS) {
      const def = CARDS[id];
      expect(def.options[def.default].cost).toEqual({});
    }
  });

  it('is described in the design with every card and its numbers', () => {
    for (const id of CARD_IDS) expect(design).toContain(CARDS[id].title);
    expect(design).toContain('At most **2 cards are open at once**');
    expect(design).toContain('waits **15 years**');
  });

  it('opens a card, written to the Chronicle', () => {
    const after = openCard(base(), 'travellers');
    expect(after.cards).toEqual([{ id: 'travellers', left: WAIT }]);
    expect(last(after)).toEqual({
      year: 1,
      kind: 'events',
      text: 'Travellers at the gate: Travellers ask to settle.',
    });
    // The event roll opens it the same way.
    expect(applyEvent(base(), 'travellers').cards).toEqual(after.cards);
  });

  it('never opens a card twice, or a third while two are open, or one whose condition fails', () => {
    const two = openCard(openCard(base(), 'festival'), 'merchant');
    expect(openCard(two, 'festival')).toBe(two);
    expect(openCard(two, 'drought')).toBe(two);
    expect(applyEvent(two, 'plague').cards).toHaveLength(2);
    const small = { ...base(), idle: 0, jobs: { ...base().jobs, farmer: 4, woodcutter: 2 } };
    expect(population(small)).toBe(6);
    expect(openCard(small, 'plague')).toBe(small);
    const full = { ...base(), idle: 20 };
    expect(openCard(full, 'travellers')).toBe(full);
    const noFarm = { ...base(), buildings: { ...base().buildings, wheatFarm: 0 } };
    expect(openCard(noFarm, 'drought')).toBe(noFarm);
  });

  it('never has more than 2 cards open, over 150 years of play with no one answering', () => {
    let most = 0;
    for (const seed of [1, 2, 3, 4]) {
      let realm = createRealm(seed);
      for (let s = 0; s < 150 * YEAR_SECONDS; s++) {
        realm = tick(realm, 1);
        expect(realm.cards.length).toBeLessThanOrEqual(CARD.maxOpen);
        expect(new Set(realm.cards.map((c) => c.id)).size).toBe(realm.cards.length);
        most = Math.max(most, realm.cards.length);
      }
    }
    // The limit is reached, so the test checks something.
    expect(most).toBe(CARD.maxOpen);
  });

  it('Travellers: take them in costs 30 grain and brings 3 idle people', () => {
    const realm = openCard(base(), 'travellers');
    const after = answerCard(realm, 'travellers', 0);
    expect(after.stores.grain).toBe(70);
    expect(after.idle).toBe(realm.idle + 3);
    expect(after.cards).toEqual([]);
    expect(last(after)).toEqual({
      year: 1,
      kind: 'events',
      text: 'Travellers at the gate: took the travellers in (-30 grain, +3 people).',
    });
  });

  it('Travellers: turning them away costs mood 3 and no goods', () => {
    const realm = openCard({ ...base(), mood: 60 }, 'travellers');
    const after = answerCard(realm, 'travellers', 1);
    expect(after.mood).toBe(57);
    expect(after.stores).toEqual(realm.stores);
    expect(after.idle).toBe(realm.idle);
    expect(last(after).text).toBe('Travellers at the gate: turned the travellers away (mood -3).');
  });

  it('Travellers: taking them in needs the room, and says so', () => {
    const realm = openCard(base(), 'travellers');
    // 15 housing: 12 people leave 3 free; 13 leave 2.
    const crowded = { ...realm, idle: realm.idle + 3 };
    expect(optionBlock(crowded, 'travellers', 0)).toBe('needs room for 3');
    expect(answerCard(crowded, 'travellers', 0)).toBe(crowded);
    expect(optionBlock(realm, 'travellers', 0)).toBeNull();
  });

  it('Plague: tending the sick costs 40 grain and 1 person; letting it run costs 3', () => {
    const realm = openCard({ ...base(), stores: { ...base().stores, grain: 100 } }, 'plague');
    const tended = answerCard(realm, 'plague', 0);
    expect(population(tended)).toBe(population(realm) - 1);
    expect(tended.stores.grain).toBe(60);
    expect(last(tended).text).toBe('Plague: tended the sick (-40 grain, -1 person).');
    const run = answerCard(realm, 'plague', 1);
    expect(population(run)).toBe(population(realm) - 3);
    expect(run.stores.grain).toBe(100);
  });

  it('Festival: a feast costs 40 grain and lifts mood 10, within 100, noting a band change', () => {
    const realm = openCard({ ...base(), mood: 45 }, 'festival');
    const after = answerCard(realm, 'festival', 0);
    expect(after.mood).toBe(55);
    expect(after.stores.grain).toBe(60);
    expect(after.chronicle.slice(-2)).toEqual([
      { year: 1, kind: 'events', text: 'Festival: held a feast (-40 grain, mood +10).' },
      { year: 1, kind: 'realm', text: 'Mood rises to Content.' },
    ]);
    expect(answerCard({ ...realm, mood: 95 }, 'festival', 0).mood).toBe(100);
    expect(answerCard(realm, 'festival', 1).mood).toBe(43);
  });

  it('Merchant: 60 grain buys 6 tools, the gain stopping at the cap', () => {
    const realm = openCard(base(), 'merchant');
    const after = answerCard(realm, 'merchant', 0);
    expect(after.stores.grain).toBe(40);
    expect(after.stores.tools).toBe(6);
    expect(last(after).text).toBe('Merchant: bought tools (-60 grain, +6 tools).');
    const capped = answerCard({ ...realm, stores: { ...realm.stores, tools: 1e6 } }, 'merchant', 0);
    expect(capped.stores.tools).toBe(1e6);
    expect(answerCard(realm, 'merchant', 1).stores).toEqual(realm.stores);
  });

  it('Drought: channels cost 30 wood; waiting loses 40 grain but never below 0', () => {
    const realm = openCard(base(), 'drought');
    expect(answerCard(realm, 'drought', 0).stores).toEqual({ ...realm.stores, wood: 30 });
    expect(answerCard(realm, 'drought', 1).stores.grain).toBe(60);
    const poor = { ...realm, stores: { ...realm.stores, grain: 10 } };
    expect(answerCard(poor, 'drought', 1).stores.grain).toBe(0);
  });

  it('says why an option is greyed out, and keeps the card open when it is pressed anyway', () => {
    const realm = openCard({ ...base(), stores: { ...base().stores, grain: 12 } }, 'festival');
    expect(optionBlock(realm, 'festival', 0)).toBe('needs 40 grain');
    expect(optionBlock(realm, 'festival', 1)).toBeNull();
    expect(answerCard(realm, 'festival', 0)).toBe(realm);
    const [view] = cardViews(realm);
    expect(view!.title).toBe('Festival');
    expect(view!.years).toBe(CARD.years);
    expect(view!.options[0]).toEqual({
      label: 'Hold a feast',
      effect: '-40 grain, mood +10',
      block: 'needs 40 grain',
      isDefault: false,
    });
    expect(view!.options[1].isDefault).toBe(true);
  });

  it('ignores an answer for a card that is not open, or an option that is not 0 or 1', () => {
    const realm = base();
    expect(answerCard(realm, 'festival', 0)).toBe(realm);
    const open = openCard(realm, 'festival');
    expect(answerCard(open, 'festival', 2 as 0)).toBe(open);
  });

  it('writes every answer, by the player or by default, to the Chronicle in plain short ASCII', () => {
    for (const id of CARD_IDS) {
      const open = openCard({ ...base(), stores: { ...base().stores, grain: 1e6, wood: 1e6 } }, id);
      for (const i of [0, 1] as const) {
        const answered = answerCard(open, id, i);
        expect(events(answered)).toHaveLength(2);
        const line = events(answered).at(-1)!;
        expect(line.text).toContain(CARDS[id].title);
        expect(line.text.length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
        expect(line.text).toMatch(/^[\x20-\x7e]+$/);
        expect(answered.cards).toEqual([]);
      }
      const byDefault = cardsStep(open, WAIT, false);
      expect(byDefault.cards).toEqual([]);
      const line = events(byDefault).at(-1)!;
      expect(line.text.length).toBeLessThanOrEqual(CHRONICLE_TEXT_MAX);
      expect(line.text).toMatch(/^[\x20-\x7e]+$/);
      expect(line.text).toContain('no answer in 15 years');
      expect(line.text).toContain(CARDS[id].options[CARDS[id].default].did);
      // A save accepts the realm with those lines.
      expect(parse(serialize(byDefault))).toEqual(byDefault);
    }
  });

  it('takes the default after 15 years of play, free of cost, and not a moment before', () => {
    const poor = {
      ...openCard({ ...base(), mood: 60 }, 'travellers'),
      stores: { ...base().stores, grain: 0 },
    };
    const early = cardsStep(poor, WAIT - 1, false);
    expect(early.cards).toHaveLength(1);
    expect(early.cards[0]!.left).toBeCloseTo(1, 5);
    expect(events(early)).toHaveLength(1);
    const late = cardsStep(early, 1, false);
    expect(late.cards).toEqual([]);
    expect(last(late).text).toBe(
      'Travellers at the gate: no answer in 15 years, so the default stands: turned the travellers away (mood -3).',
    );
    expect(late.mood).toBeLessThan(poor.mood);
  });

  it('waits while away: no card opens, no clock runs, and nothing is answered', () => {
    const open = openCard({ ...base(), mood: 60 }, 'festival');
    const away = catchUp(open, MAX_CATCHUP);
    expect(away.cards).toEqual(open.cards);
    expect(away.chronicle.some((c) => /no answer in/.test(c.text))).toBe(false);
    expect(cardsStep(open, 1e9, true)).toBe(open);
    // Back in play, the wait picks up where it stopped.
    const back = cardsStep(away, WAIT - 1, false);
    expect(back.cards).toHaveLength(1);
    expect(cardsStep(back, 1, false).cards).toEqual([]);
    // No card opens during a long absence either.
    const none = catchUp(base(), MAX_CATCHUP);
    expect(none.cards).toEqual([]);
  });

  it('counts the years left on a card, rounded up', () => {
    const open = openCard(base(), 'merchant');
    const ids = (r: Realm) => cardViews(r).map((v) => v.years);
    expect(ids(open)).toEqual([15]);
    expect(ids(tick(open, 1))).toEqual([15]);
    expect(ids(tick(open, 9))).toEqual([14]);
  });
});
