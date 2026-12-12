/** Disasters: fire, flood, drought, plague and a mine collapse (docs/design.md §12 Disasters). */
import { chronicle } from './chronicle.ts';
import { CONSTRUCTION_INFO } from './buildings.ts';
import { type Building, type Realm, type TimedKind, YEAR_SECONDS } from './model.ts';
import { civilians, loseOne, population, takeCivilian } from './people.ts';
import { timedOf } from './timed.ts';

/** The numbers of §12 Disasters. */
export const DISASTER = {
  fire: {
    /** Wood to fight it. */
    fightWood: 30,
    /** Buildings burned: 1, and one more for each this many Houses, at most `maxToll`; each Well saves one. */
    housesPerExtra: 5,
    maxToll: 4,
    /** Fighting the fire saves this many buildings. */
    fightSaves: 2,
  },
  flood: {
    /** Wood for sandbags. */
    sandbagWood: 30,
    /** Percent of the grain ruined with sandbags and without; a Storehouse halves both. */
    sandbagPercent: 20,
    percent: 50,
    /** A flood needs at least this much grain to ruin. */
    minGrain: 20,
  },
  drought: {
    /** Wood to dig channels. */
    channelWood: 30,
    /** Percent farms lose for a year with channels and without; a Well halves both. */
    channelPercent: 25,
    percent: 60,
    seconds: YEAR_SECONDS,
  },
  plague: {
    /** Grain to tend the sick. */
    tendGrain: 40,
    /** Percent of the civilians who fall sick when tended and when not; a Well halves both. */
    tendPercent: 15,
    percent: 30,
    /** Years the sickness lasts when tended and when not. */
    tendYears: 3,
    years: 6,
    /** The plague needs at least this many people. */
    minPeople: 7,
  },
  collapse: {
    /** Wood to shore the shaft up, and the ore lost when it is. */
    shoreWood: 40,
    shoreOre: 15,
  },
} as const;

/** The wooden buildings a fire can burn, in the order a tie is broken (§12 Fire): farms, Mills and Bakeries are spared, so food is safe. */
export const FIREABLE = [
  'house',
  'camp',
  'tavern',
  'fletcher',
] as const satisfies readonly Building[];

/** What a disaster did, as text for the Chronicle and the option, and the realm after it. */
export interface Damage {
  realm: Realm;
  text: string;
}

/** `n` buildings of `b` destroyed, no more than stand (§12): they are removed and can be built again. */
export function destroy(realm: Realm, b: Building, n: number): Realm {
  const lost = Math.min(n, realm.buildings[b]);
  return lost > 0
    ? { ...realm, buildings: { ...realm.buildings, [b]: realm.buildings[b] - lost } }
    : realm;
}

/** True with a Chapel standing: it halves a plague like a Well does, and the two do not stack (§12). */
export function hasChapel(realm: Realm): boolean {
  return realm.buildings.chapel > 0;
}

/** True with a Well standing: each one takes a building off a fire's toll, and any one halves a plague and a drought (§12). */
export function hasWell(realm: Realm): boolean {
  return realm.buildings.well > 0;
}

/** Buildings a fire would burn now (§12): 1 + one per 5 Houses, at most 4, less one for each Well; 0 or more. */
export function fireToll(realm: Realm): number {
  const base = Math.min(
    DISASTER.fire.maxToll,
    1 + Math.floor(realm.buildings.house / DISASTER.fire.housesPerExtra),
  );
  return Math.max(0, base - realm.buildings.well);
}

/** Burns `n` buildings (§12 Fire): each time the most numerous wooden one, a tie to the first of FIREABLE; fewer when none are left. */
export function burn(realm: Realm, n: number): Damage {
  let next = realm;
  const burned: Partial<Record<Building, number>> = {};
  for (let i = 0; i < n; i++) {
    let pick: Building | null = null;
    for (const b of FIREABLE)
      if (next.buildings[b] > 0 && (pick === null || next.buildings[b] > next.buildings[pick]))
        pick = b;
    if (pick === null) break;
    next = destroy(next, pick, 1);
    burned[pick] = (burned[pick] ?? 0) + 1;
  }
  const parts = FIREABLE.filter((b) => burned[b]).map((b) => {
    const count = burned[b]!;
    return `-${count} ${CONSTRUCTION_INFO[b].name}${count === 1 ? '' : 's'}`;
  });
  return { realm: next, text: parts.length > 0 ? parts.join(', ') : 'nothing burns' };
}

/** A fire (§12): the buildings burned when fought (`fight`) or let burn. */
export function fire(realm: Realm, fight: boolean): Damage {
  const toll = fireToll(realm);
  return burn(realm, fight ? Math.max(0, toll - DISASTER.fire.fightSaves) : toll);
}

/** A flood (§12): the percent of the grain it ruins, halved by a Storehouse. */
export function floodPercent(realm: Realm, sandbags: boolean): number {
  const base = sandbags ? DISASTER.flood.sandbagPercent : DISASTER.flood.percent;
  return realm.storehouse > 0 ? base / 2 : base;
}

/** A flood (§12): grain ruined, `percent` of the store rounded down. */
export function flood(realm: Realm, sandbags: boolean): Damage {
  const lost = Math.floor((realm.stores.grain * floodPercent(realm, sandbags)) / 100);
  return {
    realm: { ...realm, stores: { ...realm.stores, grain: realm.stores.grain - lost } },
    text: `-${lost} grain`,
  };
}

/** Starts the timed effect `kind`, or leaves the realm as it is while one of that kind runs (§12: at most one of each). */
function start(realm: Realm, kind: TimedKind, seconds: number, amount: number): Realm {
  return timedOf(realm, kind)
    ? realm
    : { ...realm, timed: [...realm.timed, { kind, left: seconds, amount }] };
}

/** A mine collapse left to fall (§12): the Mine is destroyed and can be built again. */
export function collapse(realm: Realm): Damage {
  return { realm: destroy(realm, 'mine', 1), text: '-1 Mine' };
}

/** A drought (§12): farms lose a share of their grain for a year, less with a Well. */
export function drought(realm: Realm, channels: boolean): Damage {
  const base = channels ? DISASTER.drought.channelPercent : DISASTER.drought.percent;
  const percent = hasWell(realm) ? Math.floor(base / 2) : base;
  return {
    realm: start(realm, 'drought', DISASTER.drought.seconds, percent),
    text: `farms -${percent}% for a year`,
  };
}

/** A plague (§12): a share of the civilians fall sick, at least 1, out of their jobs until it ends; less with a Well or a Chapel. */
export function plague(realm: Realm, tended: boolean): Damage {
  const { tendPercent, percent, tendYears, years } = DISASTER.plague;
  const base = tended ? tendPercent : percent;
  const share = hasWell(realm) || hasChapel(realm) ? base / 2 : base;
  const sick = Math.min(civilians(realm), Math.max(1, Math.ceil((civilians(realm) * share) / 100)));
  const long = tended ? tendYears : years;
  if (sick === 0 || timedOf(realm, 'plague')) return { realm, text: 'no one falls sick' };
  let next = realm;
  for (let i = 0; i < sick; i++) next = takeCivilian(next) ?? next;
  next = start(next, 'plague', long * YEAR_SECONDS, sick);
  // Left to run it kills one of the sick, never the last person in the realm (§12).
  const dies = !tended && population(next) > 1;
  if (dies) next = loseOne(next);
  return {
    realm: next,
    text: `${sick} ${sick === 1 ? 'falls' : 'fall'} sick for ${long} years${dies ? ', 1 dies' : ''}`,
  };
}

/** Runs the timed effects down by `dt` seconds; one that reaches 0 ends with a Chronicle line, and the sick recover as idle people (§12). */
export function timedStep(realm: Realm, dt: number): Realm {
  if (realm.timed.length === 0) return realm;
  let next: Realm = { ...realm, timed: realm.timed.map((t) => ({ ...t, left: t.left - dt })) };
  for (const t of next.timed.filter((x) => x.left <= 0)) {
    next = { ...next, timed: next.timed.filter((x) => x !== t) };
    if (t.kind === 'plague')
      next = chronicle(
        { ...next, idle: next.idle + t.amount },
        'events',
        `The plague ends: ${t.amount} recover.`,
      );
    else next = chronicle(next, 'events', 'The drought ends: the farms recover.');
  }
  return next;
}
