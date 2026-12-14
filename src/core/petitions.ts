/** Petitions: people ask the lord for a building while a shortage holds (docs/design.md §8). */
import {
  atMax,
  CONSTRUCTION_INFO,
  housingCap,
  nextLabel,
  orderCost,
  queued,
  unmetNeeds,
} from './buildings.ts';
import { chronicle } from './chronicle.ts';
import { FACTION_INFO, factionOf, factionsEverySecond, strikesEverySecond } from './factions.ts';
import {
  type Construction,
  CONSTRUCTIONS,
  type Cost,
  type Petition,
  type Realm,
  RESOURCES,
  YEAR_SECONDS,
} from './model.ts';
import {
  BAKERY_COVERS,
  BREWERY_COVERS,
  CHAPEL,
  chapelShare,
  MILL_COVERS,
  PEOPLE,
  PLACES,
  places,
  population,
  TAVERN,
  tavernShare,
  toolsInUse,
  toolUsers,
} from './people.ts';
import { storehouseLevel, storeCaps } from './stores.ts';
import { TOOLS } from './tools.ts';

/** The numbers of docs/design.md §7 and §8. */
export const PETITION = {
  /** A petition opens with one backer per this many people, rounded up: ⌈10%⌉ of the population (§8). */
  openPer: 10,
  /** Seconds between a backer gained or lost (§8). */
  backerEvery: 4,
  /** A waiting petition lowers the mood target by this × the backer share (§7). */
  waitingDrop: 20,
  /** The Tavern petition needs mood under this for a whole year (§8). */
  lowMood: 50,
} as const;

/** The share of the realm's people who back a petition of `backers`; 0 for an empty realm. */
export function backerShare(realm: Realm, backers: number): number {
  const people = population(realm);
  return people > 0 ? Math.min(1, backers / people) : 0;
}

/** When a building is petitioned for, and what it gives (§8). */
interface PetitionRule {
  /** Why the people want it, for the petition's row (§8, §14). */
  why: string;
  /** True while the shortage holds (§8); checked once a second. */
  shortage: (realm: Realm) => boolean;
  /** What the building would give, for the petition's card. */
  gives: (realm: Realm) => string;
}

/**
 * The petition table of docs/design.md §8, keyed by building. A building can be
 * petitioned for exactly when it has an entry; each later ticket that adds a
 * building adds its rule here.
 */
export const PETITION_RULES: Partial<Record<Construction, PetitionRule>> = {
  house: {
    why: 'Housing is nearly full: there is no room for more people.',
    // Housing is nearly full (§8): the people ask before the last homes fill, as they once raised Houses themselves.
    shortage: (realm) => population(realm) >= housingCap(realm) - HOUSE_PETITION.slack,
    gives: () => `Room for ${PEOPLE.houseHousing} more people`,
  },
  wheatFarm: {
    why: 'Every farm place is filled and the food store is falling.',
    // Every farm place is filled and grain plus bread plus apples fell over the last second (§8).
    shortage: (realm) =>
      realm.jobs.farmer >= places(realm, 'farmer') &&
      realm.stores.grain + realm.stores.bread + realm.stores.apples < realm.foodBefore,
    gives: () => `Farmers grow grain (${PLACES.wheatFarm} farmer places)`,
  },
  camp: {
    why: 'Every camp place is filled and wood is running low.',
    // Every camp place is filled and wood is under 30% of its cap (§8).
    shortage: (realm) =>
      realm.jobs.woodcutter >= places(realm, 'woodcutter') &&
      realm.stores.wood < storeCaps(realm).wood * CAMP_PETITION.woodUnder,
    gives: () => `Woodcutters cut wood (${PLACES.camp} woodcutter places)`,
  },
  mill: {
    why: 'Too few Mills to grind flour for everyone.',
    // Each Mill makes flour for 30 people; people outgrow them as the realm grows (§8).
    shortage: (realm) =>
      population(realm) >= MILL_PETITION.people &&
      population(realm) - MILL_COVERS * realm.buildings.mill >= MILL_PETITION.uncovered,
    gives: () =>
      `Millers grind flour for ${MILL_COVERS} people's bread (${PLACES.mill} miller places)`,
  },
  bakery: {
    why: 'Flour is piling up unbaked and no bread is in store.',
    // Flour piles up unbaked while no bread is in store and the Bakeries don't cover everyone: someone must bake it (§8).
    shortage: (realm) =>
      realm.stores.flour >= BAKERY_PETITION.flour &&
      realm.stores.bread < BAKERY_PETITION.breadUnder &&
      population(realm) >= BAKERY_PETITION.people &&
      population(realm) - BAKERY_COVERS * realm.buildings.bakery >= BAKERY_PETITION.uncovered,
    gives: () =>
      `Bakers turn flour into bread, worth 5 food, for ${BAKERY_COVERS} people (${PLACES.bakery} baker place)`,
  },
  mine: {
    why: 'The people want ore: it is scarce, or the Mines dig for too few.',
    // The people want ore once they are many or the wood piles up unused; no mine place may sit empty (§8).
    shortage: (realm) =>
      realm.jobs.miner >= places(realm, 'miner') &&
      (((population(realm) >= MINE_PETITION.people || realm.atCap.wood >= YEAR_SECONDS) &&
        realm.stores.ore < MINE_PETITION.oreUnder) ||
        (realm.buildings.mine >= 1 &&
          population(realm) - MINE_PETITION.covers * realm.buildings.mine >=
            MINE_PETITION.uncovered)),
    gives: () => `Miners dig ore (${PLACES.mine} miner places)`,
  },
  blacksmith: {
    why: 'Workers are going without tools and the smiths have none in store.',
    // Workers go without tools while the smiths keep none in store and have no empty place (§8).
    shortage: (realm) =>
      realm.buildings.mine >= 1 &&
      toolUsers(realm) - toolsInUse(realm) >= TOOLS.petitionToolless &&
      realm.stores.tools < TOOLS.petitionStoreUnder &&
      realm.jobs.smith >= places(realm, 'smith'),
    gives: () => `Smiths make tools from ore and wood (${PLACES.blacksmith} smith place)`,
  },
  brewery: {
    why: 'Hops are piling up unbrewed and no ale is in store.',
    // Hops pile up unbrewed while no ale is in store and the Breweries don't keep every Tavern in ale: someone must brew them.
    // No Brewery place may sit empty (§8), so a realm too small to staff one isn't asked for more.
    shortage: (realm) =>
      realm.jobs.brewer >= places(realm, 'brewer') &&
      realm.stores.hops >= BREWERY_PETITION.hops &&
      realm.stores.ale < BREWERY_PETITION.aleUnder &&
      realm.buildings.tavern - BREWERY_COVERS * realm.buildings.brewery >= 1,
    gives: () =>
      `Brewers turn hops into ale, which Taverns serve for more mood, for ${BREWERY_COVERS} Taverns (${PLACES.brewery} brewer place)`,
  },
  tavern: {
    why: 'Mood has sat low for a year and some people have no Tavern.',
    // Mood has sat under 50 for a year and some people are not served by a supplied Tavern (§8). No Tavern place may sit
    // empty (as for the Mine): another copy would not cure a shortage that an unkept one leaves.
    shortage: (realm) =>
      realm.jobs.keeper >= places(realm, 'keeper') &&
      realm.lowMood >= YEAR_SECONDS &&
      tavernShare(realm) < 1,
    gives: () =>
      `Mood for up to ${TAVERN.serves} people while supplied with food (${PLACES.tavern} keeper place)`,
  },
  chapel: {
    why: 'Mood has sat low for a year though the Taverns serve everyone.',
    // Mood has sat under 50 for a year even though the Taverns serve everyone, and the Chapels cover fewer than everyone (§8).
    shortage: (realm) =>
      realm.lowMood >= YEAR_SECONDS && tavernShare(realm) >= 1 && chapelShare(realm) < 1,
    gives: () => `Mood for up to ${CHAPEL.covers} people, and a plague halved`,
  },
  storehouse: {
    why: 'Wood or ore has sat at its cap for a year.',
    // Grain and flour don't count: spare farmers fill them anyway (§8).
    shortage: (realm) => realm.atCap.wood >= YEAR_SECONDS || realm.atCap.ore >= YEAR_SECONDS,
    gives: (realm) => {
      const caps = storehouseLevel(realm.storehouse + queued(realm, 'storehouse') + 1).caps;
      return `Raises every store's cap (wood to ${caps.wood}, ore to ${caps.ore})`;
    },
  },
};

/** The House petition's threshold (§8): population at least housing minus `slack`. */
const HOUSE_PETITION = { slack: 2 } as const;

/** The Woodcutter's camp petition's threshold (§8): wood under this share of its cap. */
const CAMP_PETITION = { woodUnder: 0.3 } as const;

/** The Mill petition's thresholds (§8): population at least `people`, and `uncovered` people not covered by the Mills. */
const MILL_PETITION = { people: 20, uncovered: 10 } as const;

/** The Bakery petition's thresholds (§8): flour in store at least `flour`, bread under `breadUnder` and at least `uncovered` people not covered by the Bakeries. */
const BAKERY_PETITION = { flour: 30, breadUnder: 1, people: 40, uncovered: 10 } as const;

/** The Brewery petition's thresholds (§8): hops in store at least `hops` and ale under `aleUnder`, with a Tavern the Breweries don't keep in ale and every brewer place filled. */
const BREWERY_PETITION = { hops: 30, aleUnder: 1 } as const;

/**
 * The Mine petition's thresholds (§8): population at least `people` (or wood at its cap for a year) and ore under
 * `oreUnder`; or, once a Mine stands, at least `uncovered` people past the `covers` each Mine's miners dig for.
 */
export const MINE_PETITION = { people: 30, oreUnder: 20, covers: 60, uncovered: 10 };

/** The buildings people can petition for, in building order. */
export const PETITIONABLE: readonly Construction[] = CONSTRUCTIONS.filter((c) => PETITION_RULES[c]);

/** The open petition for `c`, if any. */
function open(realm: Realm, c: Construction): Petition | undefined {
  return realm.petitions.find((p) => p.building === c);
}

/** True while `c`'s shortage holds; false for a building no one petitions for. */
function shortage(realm: Realm, c: Construction): boolean {
  return PETITION_RULES[c]?.shortage(realm) ?? false;
}

/**
 * Counts, for every store, the whole seconds it has sat at its cap, up to a
 * year (§8); a store below its cap starts over. Checked once a second, also
 * while away, since the economy is replayed in full (§11).
 */
function trackCaps(realm: Realm): Realm {
  const caps = storeCaps(realm);
  const atCap = { ...realm.atCap };
  for (const k of RESOURCES)
    atCap[k] = realm.stores[k] >= caps[k] ? Math.min(YEAR_SECONDS, realm.atCap[k] + 1) : 0;
  return { ...realm, atCap };
}

/**
 * Counts the whole seconds mood has been under 50, up to a year (§8); at 50 or more it starts
 * over. Checked once a second, but not while away: mood is held then (§11), so no time under 50
 * has been lived, and the count waits for the player like the petitions do.
 */
function trackMood(realm: Realm): Realm {
  const low = realm.mood < PETITION.lowMood;
  return { ...realm, lowMood: low ? Math.min(YEAR_SECONDS, realm.lowMood + 1) : 0 };
}

/**
 * Backers move every 4 s (§8): +1 while the shortage lasts, up to the
 * population; −1 once it has ended, and a petition left with none is withdrawn
 * with no mood change.
 */
function moveBackers(realm: Realm): Realm {
  const people = population(realm);
  let next = realm;
  const petitions: Petition[] = [];
  for (const p of realm.petitions) {
    let backers = Math.min(p.backers, people);
    let timer = p.timer + 1;
    if (timer >= PETITION.backerEvery) {
      timer -= PETITION.backerEvery;
      backers = Math.min(people, backers + (shortage(realm, p.building) ? 1 : -1));
    }
    if (backers >= 1) {
      petitions.push({ ...p, backers, timer });
      continue;
    }
    const { name } = CONSTRUCTION_INFO[p.building];
    next = chronicle(next, 'petitions', `The ${name} petition is withdrawn: no one backs it now.`);
  }
  return { ...next, petitions };
}

/**
 * Opens the petitions whose shortage holds (§8): the building's requirement is
 * met, no petition for it is open, it is not queued or being built and it can still be built. It opens with
 * ⌈10%⌉ of the population as backers, at least 1.
 */
function openPetitions(realm: Realm): Realm {
  let next = realm;
  for (const c of PETITIONABLE) {
    if (
      open(next, c) ||
      queued(next, c) > 0 ||
      atMax(next, c) ||
      unmetNeeds(next, c).length > 0 ||
      !shortage(next, c)
    )
      continue;
    const people = population(next);
    const backers = Math.max(1, Math.ceil(people / PETITION.openPer));
    const petitions = [...next.petitions, { building: c, backers, timer: 0, waited: 0 }];
    next = chronicle(
      { ...next, petitions },
      'petitions',
      `People petition for ${nextLabel(next, c)}: ${backers} of ${people} ask for it.`,
    );
  }
  return next;
}

/**
 * The petitions' part of the once-a-second checks (§8): the counts (stores at their cap, mood
 * under 50), then backers move, then new petitions open. While `away` (§11) only the store
 * counts move: no petition opens, open ones keep their backers, the mood count waits, and a strike under way runs down.
 */
export function petitionsEverySecond(realm: Realm, away = false): Realm {
  const counted = trackCaps(realm);
  return away
    ? strikesEverySecond(counted)
    : openPetitions(factionsEverySecond(moveBackers(trackMood(counted))));
}

/** The mood reason a waiting petition for `c` gives (§7): "<Building> petition waiting". */
export function petitionReason(c: Construction): string {
  // The camp's short name keeps the mood line's two reasons on its two lines (§14).
  return `${c === 'camp' ? 'Camp' : CONSTRUCTION_INFO[c].name} petition waiting`;
}

/**
 * The waiting petitions as the one reason that ranks (§7): their terms summed, read "N petitions waiting",
 * or "<Building> petition waiting" for one. Null while none costs anything.
 */
export function petitionsTerm(realm: Realm): { reason: string; value: number } | null {
  const terms = petitionTerms(realm).filter((t) => t.value !== 0);
  if (terms.length === 0) return null;
  return {
    reason: terms.length === 1 ? terms[0]!.reason : petitionsReason(terms.length),
    value: terms.reduce((s, t) => s + t.value, 0),
  };
}

/** The reason for `n` petitions waiting together (§7): "3 petitions waiting". */
export function petitionsReason(n: number): string {
  return `${n} petitions waiting`;
}

/** Mood's target is lowered by 20 × backer share for each open petition (§7), reason "<Building> petition waiting". */
export function petitionTerms(realm: Realm): { reason: string; value: number }[] {
  return realm.petitions.map((p) => ({
    reason: petitionReason(p.building),
    value: -PETITION.waitingDrop * backerShare(realm, p.backers),
  }));
}

/** The name of the faction `c`'s petition belongs to; "" for a building no faction petitions for. */
function factionName(c: Construction): string {
  const f = factionOf(c);
  return f ? FACTION_INFO[f].name : '';
}

/** One open petition as the Build tab shows it (§8). */
export interface PetitionView {
  building: Construction;
  /** "Storehouse". */
  name: string;
  /** What it asks for: "Storehouse level 2". */
  label: string;
  backers: number;
  people: number;
  /** "3 of 12 back it". */
  asks: string;
  /** Backer share, backers ÷ population, 0 to 1: the petition's urgency (§8). */
  share: number;
  cost: Cost;
  /** What it gives. */
  gives: string;
  /** The faction it belongs to: "Farmers" (§8). */
  faction: string;
  /** Why they ask for it (§8). */
  why: string;
}

/** The open petitions, highest backers first (§8; the earlier opened first on a tie). */
export function petitionView(realm: Realm): PetitionView[] {
  const people = population(realm);
  return realm.petitions
    .map((p) => {
      // People can leave between two checks; backers are trimmed to them at the next second.
      const backers = Math.min(p.backers, people);
      return {
        building: p.building,
        name: CONSTRUCTION_INFO[p.building].name,
        label: nextLabel(realm, p.building),
        backers,
        people,
        asks: `${backers} of ${people} back it`,
        share: people > 0 ? backers / people : 0,
        cost: orderCost(realm, p.building),
        gives: PETITION_RULES[p.building]?.gives(realm) ?? '',
        faction: factionName(p.building),
        why: PETITION_RULES[p.building]?.why ?? '',
      };
    })
    .sort((a, b) => b.backers - a.backers);
}
