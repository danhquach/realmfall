/** Event cards: events that ask the lord to choose between two options (docs/design.md §12). */
import { chronicle, amount } from './chronicle.ts';
import { housingCap } from './buildings.ts';
import {
  collapse,
  type Damage,
  DISASTER,
  drought,
  fire,
  fireToll,
  FIREABLE,
  flood,
  plague,
} from './disasters.ts';
import {
  CARD_IDS,
  type CardId,
  type Cost,
  type OpenCard,
  type Realm,
  RESOURCES,
  YEAR_SECONDS,
} from './model.ts';
import { loseOne, population } from './people.ts';
import { timedOf } from './timed.ts';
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
  /**
   * What it does beyond `effect`, read from the realm as it stands (§12 Disasters): buildings destroyed, a
   * timed effect begun, goods lost by a share. Returns the realm after it and the amounts as text, "-2 Houses".
   */
  hook?: (realm: Realm) => Damage;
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
  /** True for a disaster (§12): it still happens while away, answered by its default at once. */
  disaster?: true;
  /** A preparation that stops the event outright: the sentence for the Chronicle, or null when it is not stopped. */
  stopped?: (realm: Realm) => string | null;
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
  fire: {
    title: 'Fire',
    text: 'Fire breaks out in the village.',
    when: (r) => FIREABLE.some((b) => r.buildings[b] > 0),
    options: [
      {
        label: 'Fight the fire',
        did: 'fought the fire',
        cost: { wood: DISASTER.fire.fightWood },
        effect: {},
        hook: (r) => fire(r, true),
      },
      {
        label: 'Let it burn',
        did: 'let it burn',
        cost: {},
        effect: {},
        hook: (r) => fire(r, false),
      },
    ],
    default: 1,
    disaster: true,
    stopped: (r) =>
      fireToll(r) === 0 ? 'a spark flares and the Well puts it out; nothing burns.' : null,
  },
  flood: {
    title: 'Flood',
    text: 'The river floods the grain stores.',
    when: (r) => r.stores.grain >= DISASTER.flood.minGrain,
    options: [
      {
        label: 'Raise sandbags',
        did: 'raised sandbags',
        cost: { wood: DISASTER.flood.sandbagWood },
        effect: {},
        hook: (r) => flood(r, true),
      },
      {
        label: 'Let the water rise',
        did: 'let the water rise',
        cost: {},
        effect: {},
        hook: (r) => flood(r, false),
      },
    ],
    default: 1,
    disaster: true,
  },
  drought: {
    title: 'Drought',
    text: 'The fields are drying out.',
    when: (r) => r.buildings.wheatFarm >= 1 && !timedOf(r, 'drought'),
    options: [
      {
        label: 'Dig channels',
        did: 'dug channels',
        cost: { wood: DISASTER.drought.channelWood },
        effect: {},
        hook: (r) => drought(r, true),
      },
      {
        label: 'Wait for rain',
        did: 'waited for rain',
        cost: {},
        effect: {},
        hook: (r) => drought(r, false),
      },
    ],
    default: 1,
    disaster: true,
  },
  plague: {
    title: 'Plague',
    text: 'Sickness spreads through the village.',
    // TODO(#163 RF-431 Chapel): a Chapel (or a healer) prepares against a plague like a Well does (design §12 Plague): halve the sick in plague().
    when: (r) => population(r) >= DISASTER.plague.minPeople && !timedOf(r, 'plague'),
    options: [
      {
        label: 'Tend the sick',
        did: 'tended the sick',
        cost: { grain: DISASTER.plague.tendGrain },
        effect: {},
        hook: (r) => plague(r, true),
      },
      {
        label: 'Let it run',
        did: 'let the plague run',
        cost: {},
        effect: {},
        hook: (r) => plague(r, false),
      },
    ],
    default: 1,
    disaster: true,
  },
  collapse: {
    title: 'Mine collapse',
    text: 'A mine shaft is giving way.',
    when: (r) => r.buildings.mine >= 1,
    options: [
      {
        label: 'Shore it up',
        did: 'shored the shaft up',
        cost: { wood: DISASTER.collapse.shoreWood },
        effect: { stores: { ore: -DISASTER.collapse.shoreOre } },
      },
      {
        label: 'Abandon the shaft',
        did: 'abandoned the shaft',
        cost: {},
        effect: { people: -1 },
        hook: (r) => collapse(r),
      },
    ],
    default: 1,
    disaster: true,
    stopped: (r) =>
      r.buildings.blacksmith > 0
        ? "the Blacksmith's iron props hold the roof; no one is hurt."
        : null,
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

/** Opens card `id` if it can open, writing it to the Chronicle (§12); otherwise returns the realm unchanged. A disaster a preparation stops outright is written and not opened (§12). */
export function openCard(realm: Realm, id: CardId): Realm {
  if (!cardAvailable(realm, id)) return realm;
  const def = CARDS[id];
  const stopped = def.stopped?.(realm);
  if (stopped) return chronicle(realm, 'events', `${def.title}: ${stopped}`);
  const card: OpenCard = { id, left: CARD.years * YEAR_SECONDS };
  return chronicle(
    { ...realm, cards: [...realm.cards, card] },
    'events',
    `${def.title}: ${def.text}`,
  );
}

/** The disasters, in table order (§12). */
export const DISASTER_IDS: readonly CardId[] = CARD_IDS.filter((id) => CARDS[id].disaster);

/** Whether disaster `id` can happen while away (§11): its condition holds and it isn't open; no free card is needed, since it is answered at once. */
export function disasterPossible(realm: Realm, id: CardId): boolean {
  return !!CARDS[id].disaster && !cardOpen(realm, id) && CARDS[id].when(realm);
}

/** The parts of what an option costs and does, apart from its hook: "-30 grain", "+3 people", "mood -3". */
function parts(option: CardOption): string[] {
  const sign = (n: number) => `${n > 0 ? '+' : '-'}${amount(Math.abs(n))}`;
  const out: string[] = [];
  for (const k of RESOURCES) {
    const n = (option.effect.stores?.[k] ?? 0) - (option.cost[k] ?? 0);
    if (n !== 0) out.push(`${sign(n)} ${k}`);
  }
  if (option.effect.people) {
    const n = Math.abs(option.effect.people);
    out.push(`${sign(option.effect.people)} ${n === 1 ? 'person' : 'people'}`);
  }
  if (option.effect.mood) out.push(`mood ${sign(option.effect.mood)}`);
  return out;
}

/** "-30 grain, +3 people" or "mood -3": what an option costs and does, or "no effect". With `realm`, a hook's damage as it would be now is added (§12). */
export function optionText(option: CardOption, realm?: Realm): string {
  const all = [...parts(option), ...(realm && option.hook ? [option.hook(realm).text] : [])];
  return all.length > 0 ? all.join(', ') : 'no effect';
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

/** Applies `option`'s effect to the realm (its cost is already paid). People never fall below 1: a disaster can't end the realm (§4, §12). */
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
  for (let n = 0; n < -people && population(next) > 1; n++) next = loseOne(next);
  return effect.mood ? shiftMood(next, effect.mood).realm : next;
}

/**
 * Closes card `id` and does option `i`, writing the Chronicle line; `why` is added before the option's name and
 * `intro` (the card's text, for a disaster that never opened) before `why`. The hook acts first, on the realm as it
 * stands, so the line says what it did.
 */
function close(realm: Realm, id: CardId, i: 0 | 1, why: string, intro = ''): Realm {
  const def = CARDS[id];
  const option = def.options[i];
  const open = { ...realm, cards: realm.cards.filter((c) => c.id !== id) };
  const hooked = option.hook ? option.hook(open) : { realm: open, text: '' };
  const said = [...parts(option), ...(hooked.text ? [hooked.text] : [])];
  const noted = chronicle(
    hooked.realm,
    'events',
    `${def.title}: ${intro}${why}${option.did} (${said.length > 0 ? said.join(', ') : 'no effect'}).`,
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
 * Open card `id` takes its default at once, at no cost (§12). The Chronicle line says no one answered: after the
 * full wait, or, when `away`, because the player was away (§11).
 */
export function answerByDefault(realm: Realm, id: CardId, away = false): Realm {
  if (!cardOpen(realm, id)) return realm;
  const why = away
    ? 'away, so the default stands: '
    : `no answer in ${CARD.years} years, so the default stands: `;
  return close(realm, id, CARDS[id].default, why);
}

/**
 * A disaster that happens while away (§11, §12): no card opens, its default happens at once, and the Chronicle
 * has one line for it. A preparation that stops it outright is written instead. Unchanged when it can't happen.
 */
export function awayDisaster(realm: Realm, id: CardId): Realm {
  if (!disasterPossible(realm, id)) return realm;
  const def = CARDS[id];
  const stopped = def.stopped?.(realm);
  if (stopped) return chronicle(realm, 'events', `${def.title}: ${stopped}`);
  return close(realm, id, def.default, 'Away, so the default stands: ', `${def.text} `);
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
  for (const c of next.cards.filter((x) => x.left <= 0)) next = answerByDefault(next, c.id);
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
      effect: optionText(def.options[i], realm),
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
