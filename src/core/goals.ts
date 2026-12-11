/** Goals: an optional list of suggested next steps (docs/design.md §10). Nothing is locked behind one and reaching one gives no reward. */
import { chronicle } from './chronicle.ts';
import { GOALS, type Goal, type Realm } from './model.ts';
import { moodBand } from './mood.ts';
import { population, toolsInUse } from './people.ts';

/** A goal's text and the count that must reach `target`. */
export interface GoalInfo {
  text: string;
  target: number;
  count: (r: Realm) => number;
}

/** What each goal asks, in the design's order (§10). */
export const GOAL_INFO: Record<Goal, GoalInfo> = {
  people20: { text: '20 people', target: 20, count: population },
  mill: { text: 'A Mill stands', target: 1, count: (r) => r.buildings.mill },
  storehouse1: { text: 'Storehouse level 1', target: 1, count: (r) => r.storehouse },
  mine: { text: 'A Mine stands', target: 1, count: (r) => r.buildings.mine },
  tools10: { text: '10 workers with tools', target: 10, count: toolsInUse },
  tavern: { text: 'A Tavern stands', target: 1, count: (r) => r.buildings.tavern },
  people50: { text: '50 people', target: 50, count: population },
  storehouse2: { text: 'Storehouse level 2', target: 2, count: (r) => r.storehouse },
  // Joyful is mood 80 or more (§7); the count is the mood, so progress reads "64 / 80".
  joyful: {
    text: 'Mood Joyful (80 or more)',
    target: 80,
    count: (r) => (moodBand(r.mood) === 'joyful' ? 80 : r.mood),
  },
  people100: { text: '100 people', target: 100, count: population },
};

/** One row of the Goals panel: a goal and how close the realm is to it. */
export interface GoalProgress {
  goal: Goal;
  text: string;
  count: number;
  target: number;
  reached: boolean;
}

/**
 * Every goal in order with its progress. One already reached stays reached even
 * if its count later drops; an open one's count is a whole number capped at its target.
 */
export function goalProgress(realm: Realm): GoalProgress[] {
  return GOALS.map((goal) => {
    const { text, target, count } = GOAL_INFO[goal];
    const n = Math.min(Math.max(Math.floor(count(realm)), 0), target);
    return { goal, text, count: n, target, reached: realm.goals.includes(goal) };
  });
}

/** "Next: 50 people (37 / 50)." for the first goal not reached; "Every goal reached." once all are. */
export function nextGoal(realm: Realm): string {
  const open = goalProgress(realm).find((p) => !p.reached);
  return open ? `Next: ${open.text} (${open.count} / ${open.target}).` : 'Every goal reached.';
}

/** The Chronicle line for reaching `goal` (§10). */
export function goalLine(goal: Goal): string {
  return `Goal reached: ${GOAL_INFO[goal].text}.`;
}

/** Records each newly reached goal once, with one Chronicle line (kind Realm). */
export function reachGoals(realm: Realm): Realm {
  let next = realm;
  for (const goal of GOALS) {
    const { target, count } = GOAL_INFO[goal];
    if (next.goals.includes(goal) || !(count(next) >= target)) continue;
    next = { ...next, goals: [...next.goals, goal] };
    next = chronicle(next, 'realm', goalLine(goal));
  }
  return next;
}
