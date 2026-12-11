/** Random events and the good events of time away (docs/design.md §11, §12). */
import { createRng, pick, type Rng } from './rng.ts';
import { chronicle } from './chronicle.ts';
import { type Realm, type Resource } from './model.ts';
import { loseOne, population } from './people.ts';
import { addStore } from './stores.ts';
import { housingCap } from './buildings.ts';
import { shiftMood } from './refusal.ts';

/** Event timing and amounts (docs/design.md §12). */
export const EVENT = {
  every: 25,
  harvestBase: 50,
  harvestPerPerson: 3,
  plagueDeaths: 2,
  plagueMinPopulation: 7,
  veinOre: 15,
  travellers: 3,
  festivalMood: 10,
} as const;

/** The design's events (§12), none touching gold or rivals. */
export const EVENTS = ['harvest', 'plague', 'vein', 'travellers', 'festival'] as const;

export type RandomEvent = (typeof EVENTS)[number];

/**
 * The rng for event number `n` (the one at n × 25 s), from its own stream
 * derived from the run's seed, so offline catch-up replays the same events.
 */
export function eventRng(seed: number, n: number): Rng {
  return createRng((seed ^ 0x45564e54 ^ Math.imul(n, 0x9e3779b9)) >>> 0);
}

/**
 * The events that can happen now (§12): Plague needs population > 6, a Rich
 * vein needs a Mine and Travellers settle need at least 3 free housing.
 */
export function possibleEvents(realm: Realm): RandomEvent[] {
  const free = housingCap(realm) - population(realm);
  return EVENTS.filter(
    (e) =>
      (e !== 'plague' || population(realm) >= EVENT.plagueMinPopulation) &&
      (e !== 'vein' || realm.buildings.mine >= 1) &&
      (e !== 'travellers' || free >= EVENT.travellers),
  );
}

/** Adds `amount` to store `k` up to its cap and writes what was actually gained. */
function windfall(realm: Realm, k: Resource, amount: number, title: string): Realm {
  const value = addStore(realm, k, amount);
  const gained = Math.floor(value - realm.stores[k]);
  const next = { ...realm, stores: { ...realm.stores, [k]: value } };
  return chronicle(next, 'events', `${title}: +${gained} ${k}.`);
}

/** Applies `event` (§12). Gains past a store's cap are lost. */
export function applyEvent(realm: Realm, event: RandomEvent): Realm {
  switch (event) {
    case 'harvest': {
      const grain = EVENT.harvestBase + EVENT.harvestPerPerson * population(realm);
      return windfall(realm, 'grain', grain, 'Bountiful harvest');
    }
    case 'plague': {
      let next = realm;
      for (let i = 0; i < EVENT.plagueDeaths; i++) next = loseOne(next);
      return chronicle(next, 'events', `Plague: ${EVENT.plagueDeaths} people died.`);
    }
    case 'vein':
      return windfall(realm, 'ore', EVENT.veinOre, 'Rich vein');
    case 'travellers': {
      // They arrive idle and take places at the next re-sort (§4).
      const next = { ...realm, idle: realm.idle + EVENT.travellers };
      return chronicle(next, 'events', `Travellers settle: +${EVENT.travellers} people.`);
    }
    case 'festival': {
      // The line comes first, then any band change the lift makes (§7).
      const noted = chronicle(realm, 'events', `Festival: mood +${EVENT.festivalMood}.`);
      return shiftMood(noted, EVENT.festivalMood).realm;
    }
  }
}

/** One random event (§12), each possible one equally likely, written to the Chronicle. */
export function randomEvent(realm: Realm, rng: Rng): Realm {
  return applyEvent(realm, pick(rng, possibleEvents(realm)));
}

/**
 * The events that need no decision, so they still happen while the player is
 * away (§11). Plague and Festival wait: mood is held while away.
 */
export const GOOD_EVENTS = [
  'harvest',
  'vein',
  'travellers',
] as const satisfies readonly RandomEvent[];

/** Game seconds of time away per good event (§11 Away time). */
export const AWAY_EVENT_EVERY = 3600;

/** An absence being replayed (§11 Away time), by offline catch-up or a background tab: the game time it began. */
export interface Away {
  since: number;
}

/** The absence that begins now. */
export function awayFrom(realm: Realm): Away {
  return { since: realm.time };
}

/**
 * Whether slot `at` of a stream with a slot every `every` seconds fires while away: only the
 * first slot after each full hour away does, so there is at most one a hour (§11).
 */
export function awaySlotDue(away: Away, at: number, every: number): boolean {
  const hours = Math.floor((at - away.since) / AWAY_EVENT_EVERY);
  return hours >= 1 && at - every < away.since + hours * AWAY_EVENT_EVERY;
}

/** Whether event slot `at` fires while away: at most one good event per hour away (§11). */
export function awayEventDue(away: Away, at: number): boolean {
  return awaySlotDue(away, at, EVENT.every);
}
