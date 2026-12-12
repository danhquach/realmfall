/** The simulation's public face: createRealm(), tick() and every core module re-exported, so callers import from here. */
export * from './model.ts';
export * from './goals.ts';
export * from './events.ts';
export * from './cards.ts';
export * from './timed.ts';
export * from './disasters.ts';
export * from './chronicle.ts';
export * from './stores.ts';
export * from './storeBoxes.ts';
export * from './buildings.ts';
export * from './tools.ts';
export * from './units.ts';
export * from './wall.ts';
export * from './army.ts';
export * from './petitionSlots.ts';
export * from './invasion.ts';
export * from './rivals.ts';
export * from './people.ts';
export * from './fallen.ts';
export * from './mood.ts';
export * from './moodTerms.ts';
export * from './refusal.ts';
export * from './petitions.ts';
export * from './factions.ts';

import { pick } from './rng.ts';
import {
  activeSite,
  buildRate,
  construct,
  housingCap,
  peopleBuild,
  siteWaits,
} from './buildings.ts';
import {
  applyEvent,
  type Away,
  awayEventDue,
  EVENT,
  eventRng,
  AWAY_EVENTS,
  possibleEvents,
  randomEvent,
} from './events.ts';
import { isFallen, markFallen } from './fallen.ts';
import { cardsStep } from './cards.ts';
import { timedStep } from './disasters.ts';
import { petitionsEverySecond } from './petitions.ts';
import { trainingStep, upkeep, upkeepCharged } from './army.ts';
import { invasionSlots } from './invasion.ts';
import { growRivals, startingRivals } from './rivals.ts';
import { reachGoals } from './goals.ts';
import { type Realm, RESOURCES, YEAR_SECONDS } from './model.ts';
import { growthSpeed, MOOD, moodBand } from './mood.ts';
import { updateMood } from './moodTerms.ts';
import {
  decideTaverns,
  loseOne,
  PEOPLE,
  population,
  rates,
  shortfall,
  sortJobs,
} from './people.ts';
import { storeCaps } from './stores.ts';

/** The starting state (docs/design.md §3), its 10 people already sorted into places (§4). */
export function createRealm(seed: number): Realm {
  return everySecond({
    seed: seed >>> 0,
    name: 'Hearthmoor',
    time: 0,
    year: 1,
    stores: {
      grain: 100,
      flour: 0,
      bread: 0,
      wood: 60,
      ore: 0,
      stone: 0,
      tools: 0,
      gold: 0,
      hops: 0,
      ale: 0,
      apples: 0,
      horses: 0,
      spears: 0,
      bows: 0,
      crossbows: 0,
      halberds: 0,
      swords: 0,
      shields: 0,
      armour: 0,
    },
    idle: 10,
    jobs: {
      farmer: 0,
      miller: 0,
      baker: 0,
      woodcutter: 0,
      miner: 0,
      quarryman: 0,
      hopper: 0,
      brewer: 0,
      orchardist: 0,
      herder: 0,
      smith: 0,
      keeper: 0,
      builder: 0,
      fletcher: 0,
      armourer: 0,
    },
    growth: 0,
    hunger: 0,
    mood: MOOD.start,
    unrest: 0,
    sortBand: moodBand(MOOD.start),
    buildings: {
      house: 3,
      wheatFarm: 2,
      orchard: 0,
      hopFarm: 0,
      horsePasture: 0,
      camp: 1,
      mill: 0,
      bakery: 0,
      mine: 0,
      blacksmith: 0,
      quarry: 0,
      brewery: 0,
      tavern: 0,
      chapel: 0,
      market: 0,
      well: 0,
      barracks: 0,
      fletcher: 0,
      armory: 0,
      stable: 0,
    },
    storehouse: 0,
    wall: 0,
    queue: [],
    // Set by the everySecond() call below to the grain, bread and apples in store.
    foodBefore: 0,
    petitions: [],
    cards: [],
    timed: [],
    factions: {
      farmers: { demand: 0, calm: 0, strike: 0 },
      craftsmen: { demand: 0, calm: 0, strike: 0 },
      faithful: { demand: 0, calm: 0, strike: 0 },
    },
    refusedUntil: {
      house: 0,
      wheatFarm: 0,
      orchard: 0,
      hopFarm: 0,
      horsePasture: 0,
      camp: 0,
      mill: 0,
      bakery: 0,
      mine: 0,
      blacksmith: 0,
      quarry: 0,
      brewery: 0,
      tavern: 0,
      chapel: 0,
      market: 0,
      well: 0,
      barracks: 0,
      fletcher: 0,
      armory: 0,
      stable: 0,
      storehouse: 0,
      wall: 0,
    },
    atCap: {
      grain: 0,
      flour: 0,
      bread: 0,
      wood: 0,
      ore: 0,
      stone: 0,
      tools: 0,
      gold: 0,
      hops: 0,
      ale: 0,
      apples: 0,
      horses: 0,
      spears: 0,
      bows: 0,
      crossbows: 0,
      halberds: 0,
      swords: 0,
      shields: 0,
      armour: 0,
    },
    lowMood: 0,
    tavernSupply: { flour: 0, grain: 0, ale: 0 },
    goals: [],
    chronicle: [],
    army: { spearman: 0, archer: 0, crossbowman: 0, halberdier: 0, swordsman: 0, cavalry: 0 },
    training: [],
    unpaid: 0,
    invasions: { repelled: 0, lost: 0, live: 0 },
    scouted: null,
    rivals: startingRivals(seed >>> 0),
    conquests: 0,
    rivalBattles: 0,
  });
}

/**
 * The checks made once a second, in order: stores at their cap are counted and
 * petitions move and open (§8; while `away` only the counts move, §11); people
 * queue their own basic buildings (§6); the first site says if it waits for its cost (§6); people
 * re-sort into places, builders only while a site is being worked or can
 * start (§4); the Taverns to supply this second are decided from the stores (§7); and grain plus bread plus apples is noted to tell next second whether food fell.
 */
export function everySecond(realm: Realm, away = false): Realm {
  const next = siteWaits(peopleBuild(petitionsEverySecond(realm, away)));
  const sorted = decideTaverns(sortJobs(next, activeSite(next) >= 0));
  return {
    ...sorted,
    foodBefore: sorted.stores.grain + sorted.stores.bread + sorted.stores.apples,
  };
}

/**
 * Advances the realm by `dt` seconds. Pure: returns a new realm and leaves the
 * input untouched, so the same function drives live play and offline catch-up.
 * It copies only what it changes and shares the rest with the input, so treat
 * every Realm as immutable: build a new one rather than editing in place.
 * Stores never go below zero, and anything over a store's cap is lost (§3).
 *
 * Eating (§3): people eat bread first, then apples, and grain once both run out.
 *
 * Starvation (§4): while grain, bread and apples are all at 0, hunger builds at s per
 * second and one person leaves per 4 hunger; hunger resets once s is 0 again
 * (grain, bread or apples above 0, or production covering what is eaten). Growth needs
 * grain plus bread plus apples > 5, so a starving realm never grows.
 *
 * Rates, eating included, are read at the start of each step and held for it,
 * so hunger that begins when bread runs out mid-step counts from the next step.
 *
 * Growth (§4): while grain plus bread plus apples > 5 and population is under the housing
 * cap, one idle peasant arrives per 4 s banked. The bank empties whenever either
 * condition fails, so a freshly opened house waits a full 4 s. Rates are
 * fixed for the whole step, so keep `dt` small (the loop uses STEP).
 *
 * Years (§11): year n begins at (n − 1) × 8 s of game time.
 *
 * Every second (§4): a step that crosses a whole second of game time is split
 * there, and at each one people re-sort into places (everySecond()). So a big
 * step (offline catch-up) plays out second by second, as live play does.
 *
 * Events (§11): event number n lands at n × 25 s (a whole second), rolled on
 * eventRng(seed, n), before that second's re-sort.
 *
 * Mood (§7): moves toward its target, read at the start of each step; a
 * change of band is written to the Chronicle, and while Angry one person
 * leaves every 8 s. Its band scales growth and every job's work.
 *
 * Construction (§5): the queue gets buildRate() × dt of work, with the builders
 * and shortfall at the start of the step.
 *
 * Fallen (§4): once no one is left, the step ends there, the Chronicle gets
 * one "has fallen" line, and every later tick returns the realm unchanged.
 *
 * Invasions (§22): the scout report lands 30 s before each invasion and the invasion itself at n × 60 s, on
 * invasionRng(seed, n); while away only the first one after each full hour is fought.
 *
 * Rivals (§23): each rival grows once as every year begins, also while away.
 *
 * Army (§21): recruits train (also while away), and the upkeep step runs only when
 * upkeepCharged() says so (once a Market stands, §21); the Markets bring in gold with the other goods (§3).
 *
 * Event cards (§12): open cards count down their 15 years of play and take their default at 0. A drought or a plague
 * running counts down its time too, in play and away alike, and a plague's sick are back idle when it ends.
 *
 * Away (§11): while `away` is set, the economy runs as above but what needs a
 * decision waits: only events, at most one per hour away, a disaster taking its default at once (§12); event cards open none and stop their clocks; mood and hunger
 * are held where they were, so no one leaves from them and the realm can't fall (a disaster never takes the last person). A
 * shortfall still slows work and stops growth.
 */
export function tick(realm: Realm, dt: number, away: Away | null = null): Realm {
  // A fallen realm stands still: no clock, growth or events (§4 Fallen realm).
  if (isFallen(realm)) return markFallen(realm);
  // An infinite step would split at events forever; NaN would poison every store.
  if (!Number.isFinite(dt)) return realm;
  let next = realm;
  let left = dt;
  for (;;) {
    const second = Math.floor(next.time) + 1;
    const toNext = second - next.time;
    // `!(>=)` also ends on NaN; toNext ≤ 0 only at float limits, where no split can help.
    if (!(left >= toNext) || !(toNext > 0)) return markFallen(step(next, left, away));
    next = step(next, toNext, away, second);
    // The step the last person left in is the realm's last: the rest of `dt` is dropped.
    if (isFallen(next)) return markFallen(next);
    next = everySecond(next, away !== null);
    left -= toNext;
    if (!(left > 0)) return next;
  }
}

/** An event landing at game time `at`. */
interface Happening {
  at: number;
  run: (realm: Realm) => Realm;
}

/** Every event and invasion in (from, to], in time order. While `away`, only the hourly events and invasions (§11). */
function happenings(seed: number, from: number, to: number, away: Away | null): Happening[] {
  const list: Happening[] = [];
  for (let n = Math.floor(from / EVENT.every) + 1; n <= Math.floor(to / EVENT.every); n++) {
    const at = n * EVENT.every;
    if (!away) list.push({ at, run: (r) => randomEvent(r, eventRng(seed, n)) });
    else if (awayEventDue(away, at))
      list.push({
        at,
        run: (r) => {
          const rng = eventRng(seed, n);
          // Only the events that can happen now: a vein needs a Mine, a disaster its condition (§12).
          const possible = possibleEvents(r, true);
          return applyEvent(
            r,
            pick(
              rng,
              AWAY_EVENTS.filter((e) => possible.includes(e)),
            ),
            true,
          );
        },
      });
  }
  // Events come before an invasion landing the same second (a stable sort keeps their order).
  return [...list, ...invasionSlots(from, to, away)].sort((a, b) => a.at - b.at);
}

/**
 * One stretch of tick() that ends on or before the next whole second, at
 * `end` when given (so summed steps can't drift off the second).
 */
function step(realm: Realm, dt: number, away: Away | null, end = realm.time + dt): Realm {
  const r = rates(realm, dt);
  const caps = storeCaps(realm);
  const stores = { ...realm.stores };
  for (const k of RESOURCES) stores[k] = Math.min(caps[k], Math.max(0, stores[k] + r[k] * dt));

  let idle = realm.idle;
  // Mood speeds growth up or slows it, and an Angry realm doesn't grow (§7).
  const speed = growthSpeed(realm);
  let growth = realm.growth + dt * speed;
  const cap = housingCap(realm);
  const others = population(realm) - realm.idle;
  const canGrow = () =>
    speed > 0 &&
    stores.grain + stores.bread + stores.apples > PEOPLE.growthMinFood &&
    idle + others < cap;
  while (canGrow() && growth >= PEOPLE.growthEvery) {
    idle += 1;
    growth -= PEOPLE.growthEvery;
  }
  if (!canGrow()) growth = 0;

  let next: Realm = { ...realm, time: end, stores, idle, growth };

  const s = shortfall(realm);
  // While away hunger is held, not built up, so no one leaves from it and the
  // realm can't fall (§4, §11); food coming back still resets it.
  let hunger = s > 0 ? realm.hunger + (away ? 0 : s * dt) : 0;
  while (!away && hunger >= PEOPLE.hungerPerLeaver && population(next) > 0) {
    next = loseOne(next);
    hunger -= PEOPLE.hungerPerLeaver;
  }

  // Recruits train also while away; soldiers draw upkeep and desert only once gold exists (§21).
  next = trainingStep(next, dt);
  if (upkeepCharged(next)) next = upkeep(next, dt, away !== null);
  next = updateMood(realm, { ...next, hunger }, dt, away !== null);
  next = construct(next, buildRate(realm) * dt);
  // Open event cards wait, and take their default after 15 years of play, never while away (§12).
  next = cardsStep(next, dt, away !== null);
  // A disaster's effect runs down in play and while away alike: the economy is replayed in full (§11, §12).
  next = timedStep(next, dt);
  // Years and events run in time order, so each event meets the year of its moment.
  const toYear = (at: number) => {
    const year = 1 + Math.floor(at / YEAR_SECONDS);
    // Rivals grow once for each year that passes, also while away (§23).
    while (year > next.year) next = growRivals({ ...next, year: next.year + 1 });
  };
  for (const h of happenings(next.seed, realm.time, next.time, away)) {
    toYear(h.at);
    next = h.run(next);
  }
  toYear(next.time);
  return reachGoals(next);
}
