/** Factions: the people split by trade, and what their petitions cost the lord (docs/design.md §8). */
import { chronicle } from './chronicle.ts';
import {
  type Construction,
  type Faction,
  FACTIONS,
  type Petition,
  type Realm,
  YEAR_SECONDS,
} from './model.ts';

/** The stocks two petitions can both lean on (§8): the wood in store and the one crew of builders. */
export type Stock = 'wood' | 'builders';

// TODO(#163 RF-431 Chapel): add the third faction, the faithful, with the Chapel's petitions (design §8 *Factions*): an entry in FACTIONS (model.ts), its name and weight here, the Chapel in PETITION_SIDE, and a line in the save's faction record (save.ts); then re-run the balance check (`npm run sim`, §8 *Balance*).
/**
 * A faction's name and its weight (§8): the share of all the realm's work its people do, which stops
 * while they strike. The rest of the work, woodcutting and the soldiers', belongs to no faction.
 */
export const FACTION_INFO: Record<Faction, { name: string; weight: number }> = {
  farmers: { name: 'Farmers', weight: 0.5 },
  craftsmen: { name: 'Craftsmen', weight: 0.3 },
};

/**
 * Test-only switches for the ablation in sim.test.ts: each turns one faction effect off (§8 *Balance*).
 * Never changed by the game.
 */
export const FACTION_EFFECTS = { demands: true, conflicts: true, strikes: true };

/** The numbers of docs/design.md §8 for demands and strikes. */
export const DEMAND = {
  /** Demand never rises past this level. */
  max: 3,
  /** Each level lowers the mood target by this many points (§7, §8). */
  moodPerLevel: 1,
  /** A faction left alone this long, 10 years, asks for one level less. */
  calm: 10 * YEAR_SECONDS,
  /** A petition left open this long, 20 years, sends its faction on strike. */
  strikeAfter: 20 * YEAR_SECONDS,
  /** A strike lasts this long, 2 years. */
  strike: 2 * YEAR_SECONDS,
} as const;

/** Which faction each petition belongs to and the stocks it leans on (§8). Only petitioned buildings appear. */
export const PETITION_SIDE: Partial<
  Record<Construction, { faction: Faction; claims: readonly Stock[] }>
> = {
  mill: { faction: 'farmers', claims: ['builders'] },
  bakery: { faction: 'farmers', claims: ['wood'] },
  tavern: { faction: 'farmers', claims: ['wood'] },
  mine: { faction: 'craftsmen', claims: ['builders'] },
  blacksmith: { faction: 'craftsmen', claims: ['wood'] },
  storehouse: { faction: 'craftsmen', claims: ['wood'] },
};

/** The faction a building's petition belongs to, or undefined for a building no one petitions for. */
export function factionOf(c: Construction): Faction | undefined {
  return PETITION_SIDE[c]?.faction;
}

/**
 * The buildings among open whose petitions conflict with c's (§8): another faction's, leaning on a
 * stock c's petition leans on. Granting c refuses each of them.
 */
export function conflictsWith(open: readonly Construction[], c: Construction): Construction[] {
  const mine = PETITION_SIDE[c];
  if (!mine || !FACTION_EFFECTS.conflicts) return [];
  return open.filter((o) => {
    const theirs = PETITION_SIDE[o];
    return (
      o !== c &&
      theirs !== undefined &&
      theirs.faction !== mine.faction &&
      theirs.claims.some((s) => mine.claims.includes(s))
    );
  });
}

/** Moves a building's faction's demand by some levels, kept from 0 to the maximum; its calm count starts over (§8). */
export function moveDemand(realm: Realm, building: Construction, by: number): Realm {
  const f = factionOf(building);
  if (!f || !FACTION_EFFECTS.demands) return realm;
  const was = realm.factions[f];
  const demand = Math.min(DEMAND.max, Math.max(0, was.demand + by));
  return { ...realm, factions: { ...realm.factions, [f]: { ...was, demand, calm: 0 } } };
}

/** What a strike does to every job's speed (§8): 1 with no one on strike, less each striking faction's weight. */
export function strikeFactor(realm: Realm): number {
  let out = 1;
  for (const f of FACTIONS) if (realm.factions[f].strike > 0) out -= FACTION_INFO[f].weight;
  return out;
}

/** The mood target's terms for demands (§7, §8): each faction asking for more lowers it by 1 per level (DEMAND.moodPerLevel). */
export function demandTerms(realm: Realm): { reason: string; value: number }[] {
  return FACTIONS.map((f) => ({
    reason: FACTION_INFO[f].name + ' demand more',
    value: -DEMAND.moodPerLevel * realm.factions[f].demand,
  }));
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
 * strike runs down, a faction left alone for 10 years asks for one level less, and a petition
 * waits one more second; at 20 years unanswered its faction goes on strike and the count starts over.
 */
export function factionsEverySecond(realm: Realm): Realm {
  let next = strikesEverySecond(realm);
  for (const f of FACTIONS) {
    let { demand, calm } = next.factions[f];
    calm = demand > 0 ? calm + 1 : 0;
    if (calm >= DEMAND.calm) {
      demand -= 1;
      calm = 0;
    }
    next = {
      ...next,
      factions: { ...next.factions, [f]: { ...next.factions[f], demand, calm } },
    };
  }
  const petitions: Petition[] = [];
  for (const p of next.petitions) {
    const f = factionOf(p.building);
    const waited = p.waited + 1;
    if (
      f &&
      FACTION_EFFECTS.strikes &&
      waited >= DEMAND.strikeAfter &&
      next.factions[f].strike === 0
    )
      next = chronicle(
        {
          ...next,
          factions: { ...next.factions, [f]: { ...next.factions[f], strike: DEMAND.strike } },
        },
        'petitions',
        'The ' + FACTION_INFO[f].name + ' stop working: their petition has waited too long.',
      );
    petitions.push({ ...p, waited: waited >= DEMAND.strikeAfter ? 0 : waited });
  }
  return { ...next, petitions };
}
