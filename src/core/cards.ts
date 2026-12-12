/** Event cards: events that ask the lord to choose between two options (docs/design.md §12). */
import { chronicle, amount } from './chronicle.ts';
import { housingCap } from './buildings.ts';
import {
  type CardId,
  type Cost,
  type OpenCard,
  type Realm,
  RESOURCES,
  YEAR_SECONDS,
} from './model.ts';
import { loseOne, population } from './people.ts';
import { shiftMood } from './refusal.ts';
import { addStore, canAfford, pay } from './stores.ts';

/** Event card numbers (§12). */
export const CARD = {
  /** Cards open at once, at most. */
  maxOpen: 2,
  /** Years a card waits before its default happens. */
  years: 15,
} as const;

/** What an option does besides its cost: goods lost (negative) or gained, people, mood (§12). */
export interface CardEffect {
  /** Whole people who arrive idle (positive) or leave (negative). */
  people?: number;
  /** Mood points gained or lost. */
  mood?: number;
  /** Goods gained (positive) or lost (negative); a loss stops at 0, a gain at the cap. */
  stores?: Partial<Record<(typeof RESOURCES)[number], number>>;
}

export interface CardOption {
  /** The button's name. */
  label: string;
  /** What was done, for the Chronicle: "took the travellers in". */
  did: string;
  /** Goods taken when it is chosen; empty for the default. */
  cost: Cost;
  effect: CardEffect;
}

/** One kind of card (§12): data, so a new card is a new row. */
export interface CardDef {
  title: string;
  /** What is happening, in a line. */
  text: string;
  /** When the card can open now, besides the limits on open cards. */
  when: (realm: Realm) => boolean;
  options: readonly [CardOption, CardOption];
  /** The option that happens if the card goes unanswered: index into `options`; it costs nothing. */
  default: 0 | 1;
}

/** Free housing, for the card that brings people. */
function room(realm: Realm): number {
  return housingCap(realm) - population(realm);
}

/**
 * The cards of docs/design.md §12.
 *
 * TODO(#39 RF-204 Late-game sinks): options that spend late-game sink goods belong here, as new
 * options or cards with those goods in `cost` (design §12). The model needs no change: a cost is
 * any good in RESOURCES, and optionBlock() already says which one is missing.
 */
export const CARDS: Record<CardId, CardDef> = {
  travellers: {
    title: 'Travellers at the gate',
    text: 'Travellers ask to settle.',
    when: (r) => room(r) >= 3,
    options: [
      {
        label: 'Take them in',
        did: 'took the travellers in',
        cost: { grain: 30 },
        effect: { people: 3 },
      },
      {
        label: 'Turn them away',
        did: 'turned the travellers away',
        cost: {},
        effect: { mood: -3 },
      },
    ],
    default: 1,
  },
  plague: {
    title: 'Plague',
    text: 'Sickness spreads through the village.',
    when: (r) => population(r) >= 7,
    options: [
      {
        label: 'Tend the sick',
        did: 'tended the sick',
        cost: { grain: 40 },
        effect: { people: -1 },
      },
      { label: 'Let it run', did: 'let the plague run', cost: {}, effect: { people: -3 } },
    ],
    default: 1,
  },
  festival: {
    title: 'Festival',
    text: 'The people ask for a feast.',
    when: () => true,
    options: [
      { label: 'Hold a feast', did: 'held a feast', cost: { grain: 40 }, effect: { mood: 10 } },
      { label: 'No feast', did: 'held no feast', cost: {}, effect: { mood: -2 } },
    ],
    default: 1,
  },
  merchant: {
    title: 'Merchant',
    text: 'A merchant offers tools for grain.',
    when: () => true,
    options: [
      {
        label: 'Buy tools',
        did: 'bought tools',
        cost: { grain: 60 },
        effect: { stores: { tools: 6 } },
      },
      { label: 'Send him away', did: 'sent the merchant away', cost: {}, effect: {} },
    ],
    default: 1,
  },
  drought: {
    title: 'Drought',
    text: 'The fields are drying out.',
    when: (r) => r.buildings.wheatFarm >= 1,
    options: [
      { label: 'Dig channels', did: 'dug channels', cost: { wood: 30 }, effect: {} },
      {
        label: 'Wait for rain',
        did: 'waited for rain',
        cost: {},
        effect: { stores: { grain: -40 } },
      },
    ],
    default: 1,
  },
};

/** Whether card `id` is open. */
export function cardOpen(realm: Realm, id: CardId): boolean {
  return realm.cards.some((c) => c.id === id);
}

/** Whether card `id` can open now (§12): its own condition, fewer than 2 open, and not open already. */
export function cardAvailable(realm: Realm, id: CardId): boolean {
  return realm.cards.length < CARD.maxOpen && !cardOpen(realm, id) && CARDS[id].when(realm);
}

/** Opens card `id` if it can open, writing it to the Chronicle (§12); otherwise returns the realm unchanged. */
export function openCard(realm: Realm, id: CardId): Realm {
  if (!cardAvailable(realm, id)) return realm;
  const card: OpenCard = { id, left: CARD.years * YEAR_SECONDS };
  const def = CARDS[id];
  return chronicle(
    { ...realm, cards: [...realm.cards, card] },
    'events',
    `${def.title}: ${def.text}`,
  );
}

/** "-30 grain, +3 people" or "mood -3": what an option costs and does, or "no effect". */
export function optionText(option: CardOption): string {
  const sign = (n: number) => `${n > 0 ? '+' : '-'}${amount(Math.abs(n))}`;
  const parts: string[] = [];
  for (const k of RESOURCES) {
    const n = (option.effect.stores?.[k] ?? 0) - (option.cost[k] ?? 0);
    if (n !== 0) parts.push(`${sign(n)} ${k}`);
  }
  if (option.effect.people) {
    const n = Math.abs(option.effect.people);
    parts.push(`${sign(option.effect.people)} ${n === 1 ? 'person' : 'people'}`);
  }
  if (option.effect.mood) parts.push(`mood ${sign(option.effect.mood)}`);
  return parts.length > 0 ? parts.join(', ') : 'no effect';
}

/** Why option `i` of open card `id` can't be chosen, or null when it can (§12, §14). */
export function optionBlock(realm: Realm, id: CardId, i: 0 | 1): string | null {
  const option = CARDS[id].options[i];
  for (const k of RESOURCES) {
    const need = option.cost[k] ?? 0;
    if (realm.stores[k] < need) return `needs ${need} ${k}`;
  }
  const people = option.effect.people ?? 0;
  if (people > 0 && room(realm) < people) return `needs room for ${people}`;
  return null;
}

/** Applies `option`'s effect to the realm (its cost is already paid). */
function applyEffect(realm: Realm, effect: CardEffect): Realm {
  let next = realm;
  const stores = { ...next.stores };
  for (const k of RESOURCES) {
    const n = effect.stores?.[k];
    if (!n) continue;
    stores[k] = n > 0 ? addStore(next, k, n) : Math.max(0, stores[k] + n);
  }
  next = { ...next, stores };
  const people = effect.people ?? 0;
  // Arrivals take places at the next re-sort (§4).
  if (people > 0) next = { ...next, idle: next.idle + people };
  for (let n = 0; n < -people; n++) next = loseOne(next);
  return effect.mood ? shiftMood(next, effect.mood).realm : next;
}

/** Closes card `id` and does option `i`, writing the Chronicle line; `why` is added before the option's name. */
function close(realm: Realm, id: CardId, i: 0 | 1, why: string): Realm {
  const def = CARDS[id];
  const option = def.options[i];
  const noted = chronicle(
    { ...realm, cards: realm.cards.filter((c) => c.id !== id) },
    'events',
    `${def.title}: ${why}${option.did} (${optionText(option)}).`,
  );
  return applyEffect(noted, option.effect);
}

/**
 * The player's answer (§12): option `i` of open card `id`, its cost taken and its effect done at once.
 * Returns the realm unchanged when the card isn't open or the option can't be chosen.
 */
export function answerCard(realm: Realm, id: CardId, i: 0 | 1): Realm {
  if (!cardOpen(realm, id) || (i !== 0 && i !== 1) || optionBlock(realm, id, i) !== null)
    return realm;
  const option = CARDS[id].options[i];
  if (!canAfford(realm, option.cost)) return realm;
  return close(pay(realm, option.cost), id, i, '');
}

/**
 * Live play for `dt` seconds (§12): each open card's clock runs down, and a card that reaches 0 takes its
 * default, at no cost. While `away` nothing runs (§11), so away time never answers a card.
 */
export function cardsStep(realm: Realm, dt: number, away: boolean): Realm {
  if (away || realm.cards.length === 0) return realm;
  let next: Realm = {
    ...realm,
    cards: realm.cards.map((c) => ({ ...c, left: c.left - dt })),
  };
  for (const c of next.cards.filter((x) => x.left <= 0)) {
    next = close(
      next,
      c.id,
      CARDS[c.id].default,
      `no answer in ${CARD.years} years, so the default stands: `,
    );
  }
  return next;
}

/** One option as the card shows it (§14). */
export interface OptionView {
  label: string;
  /** What it costs and does. */
  effect: string;
  /** Why it can't be chosen, or null. */
  block: string | null;
  /** True for the option that happens if the card goes unanswered. */
  isDefault: boolean;
}

/** An open card as the tile shows it (§14). */
export interface CardView {
  id: CardId;
  title: string;
  text: string;
  /** Whole years left before the default happens. */
  years: number;
  options: [OptionView, OptionView];
}

/** The open cards, in the order opened. */
export function cardViews(realm: Realm): CardView[] {
  return realm.cards.map(({ id, left }) => {
    const def = CARDS[id];
    const view = (i: 0 | 1): OptionView => ({
      label: def.options[i].label,
      effect: optionText(def.options[i]),
      block: optionBlock(realm, id, i),
      isDefault: def.default === i,
    });
    return {
      id,
      title: def.title,
      text: def.text,
      years: Math.ceil(left / YEAR_SECONDS),
      options: [view(0), view(1)],
    };
  });
}
