/** What the realm works towards: milestones and the "Next" hint (docs/design.md §10). */
import { atMax, built, CONSTRUCTION_INFO, type Need, queued, unmetNeeds } from './buildings.ts';
import { chronicle } from './chronicle.ts';
import { CONSTRUCTIONS, type Milestone, MILESTONES, type Realm, UPGRADES } from './model.ts';
import { population } from './people.ts';

/** A milestone's goal text and the count that must reach `target`. */
export interface MilestoneInfo {
  goal: string;
  target: number;
  count: (r: Realm) => number;
  reached: (r: Realm) => boolean;
}

export function milestone(
  goal: string,
  target: number,
  count: (r: Realm) => number,
): MilestoneInfo {
  return { goal, target, count, reached: (r) => count(r) >= target };
}

/**
 * What each milestone asks. Reaching one gives no reward.
 *
 * TODO(#112 Goals for the new game): replace with the design's goal list (§10).
 */
export const MILESTONE_INFO: Record<Milestone, MilestoneInfo> = {
  people: milestone('50 people', 50, population),
  storehouse: milestone('Storehouse level 3', 3, (r) => r.storehouse),
};

/** One row of the Goals panel: a milestone and how close the realm is to it. */
export interface MilestoneProgress {
  milestone: Milestone;
  goal: string;
  count: number;
  target: number;
  reached: boolean;
}

/**
 * Every milestone with its progress. One already reached stays reached even
 * if its count later drops; an open one's count is capped at its target.
 */
export function milestoneProgress(realm: Realm): MilestoneProgress[] {
  return MILESTONES.map((m) => {
    const { goal, target, count } = MILESTONE_INFO[m];
    const n = Math.min(Math.max(Math.floor(count(realm)), 0), target);
    return { milestone: m, goal, count: n, target, reached: realm.milestones.includes(m) };
  });
}

/**
 * "reach 15 people" or "build the Hut"; once the building is queued,
 * "finish the Hut" (levels: "raise the X to level n", "finish X level n").
 */
function needGoal(realm: Realm, need: Need): string {
  if ('people' in need) return `reach ${need.people} people`;
  const { name, levelled } = CONSTRUCTION_INFO[need.building];
  const ordered = built(realm, need.building) + queued(realm, need.building) >= need.level;
  if (ordered) return levelled ? `finish ${name} level ${need.level}` : `finish the ${name}`;
  return levelled ? `raise the ${name} to level ${need.level}` : `build the ${name}`;
}

/**
 * The "Next" hint in the Goals panel: the first locked building's first unmet
 * requirement, in build-list order (upgrades left out); then the first
 * milestone not yet reached, with its progress; once all are reached, says so.
 */
export function nextGoal(realm: Realm): string {
  for (const c of CONSTRUCTIONS) {
    // An upgrade only waits for its own building, which the build list already shows.
    if (UPGRADES.some((u) => u === c)) continue;
    const [need] = unmetNeeds(realm, c);
    // A building already at its max stays built even if its requirement is lost (§5).
    if (need && !atMax(realm, c))
      return `Next: ${needGoal(realm, need)} to unlock the ${CONSTRUCTION_INFO[c].name}.`;
  }
  const open = milestoneProgress(realm).find((p) => !p.reached);
  return open ? `Next: ${open.goal} (${open.count} / ${open.target}).` : 'Every milestone reached.';
}

/** Records each newly reached milestone once, with one Chronicle line (kind Realm). */
export function reachMilestones(realm: Realm): Realm {
  let next = realm;
  for (const m of MILESTONES) {
    if (next.milestones.includes(m) || !MILESTONE_INFO[m].reached(next)) continue;
    next = { ...next, milestones: [...next.milestones, m] };
    next = chronicle(next, 'realm', `Milestone reached: ${MILESTONE_INFO[m].goal}.`);
  }
  return next;
}
