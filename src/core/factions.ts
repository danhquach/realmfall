/** Factions: the people split by trade, and the strike an ignored petition brings (docs/design.md §8). */
import { chronicle } from './chronicle.ts';
import {
  type Construction,
  type Faction,
  FACTIONS,
  type Petition,
  type Realm,
  YEAR_SECONDS,
} from './model.ts';

/**
 * A faction's name and its weight (§8): the share of all the realm's work its people do, which stops
 * while they strike. The rest of the work, woodcutting and the soldiers', belongs to no faction.
 */
export const FACTION_INFO: Record<Faction, { name: string; weight: number }> = {
  farmers: { name: 'Farmers', weight: 0.5 },
  craftsmen: { name: 'Craftsmen', weight: 0.3 },
  faithful: { name: 'Faithful', weight: 0.1 },
};

/** The numbers of docs/design.md §8 for strikes. */
export const STRIKE = {
  /** A petition left open this long, 20 years, sends its faction on strike. */
  after: 20 * YEAR_SECONDS,
  /** A strike lasts this long, 2 years. */
  lasts: 2 * YEAR_SECONDS,
} as const;

/** Which faction each petition belongs to (§8). Only petitioned buildings appear. */
export const PETITION_FACTION: Partial<Record<Construction, Faction>> = {
  mill: 'farmers',
  bakery: 'farmers',
  brewery: 'farmers',
  tavern: 'farmers',
  chapel: 'faithful',
  wheatFarm: 'farmers',
  house: 'craftsmen',
  camp: 'craftsmen',
  mine: 'craftsmen',
  blacksmith: 'craftsmen',
  storehouse: 'craftsmen',
};

/** The faction a building's petition belongs to, or undefined for a building no one petitions for. */
export function factionOf(c: Construction): Faction | undefined {
  return PETITION_FACTION[c];
}

/** What a strike does to every job's speed (§8): 1 with no one on strike, less each striking faction's weight. */
export function strikeFactor(realm: Realm): number {
  let out = 1;
  for (const f of FACTIONS) if (realm.factions[f].strike > 0) out -= FACTION_INFO[f].weight;
  return out;
}

/**
 * A strike in progress runs down one second (§8), in play and away alike (§11): being away never
 * keeps the realm slowed, and the Chronicle says when a faction goes back to work.
 */
export function strikesEverySecond(realm: Realm): Realm {
  let next = realm;
  for (const f of FACTIONS) {
    const was = realm.factions[f];
    if (was.strike === 0) continue;
    const strike = was.strike - 1;
    next = { ...next, factions: { ...next.factions, [f]: { ...next.factions[f], strike } } };
    if (strike === 0)
      next = chronicle(next, 'petitions', 'The ' + FACTION_INFO[f].name + ' go back to work.');
  }
  return next;
}

/**
 * The factions' part of the once-a-second checks while you play (§8; never while away, §11, except the strike's countdown, above): a
 * strike runs down and a petition waits one more second; at 20 years unanswered its faction goes on strike and the count starts over.
 */
export function factionsEverySecond(realm: Realm): Realm {
  let next = strikesEverySecond(realm);
  const petitions: Petition[] = [];
  for (const p of next.petitions) {
    const f = factionOf(p.building);
    const waited = p.waited + 1;
    if (f && waited >= STRIKE.after && next.factions[f].strike === 0)
      next = chronicle(
        { ...next, factions: { ...next.factions, [f]: { strike: STRIKE.lasts } } },
        'petitions',
        'The ' + FACTION_INFO[f].name + ' stop working: their petition has waited too long.',
      );
    petitions.push({ ...p, waited: waited >= STRIKE.after ? 0 : waited });
  }
  return { ...next, petitions };
}
