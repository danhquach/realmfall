/** The Wall's defence bonus (docs/design.md §5, §22). Pure numbers, shared by the building table and battles. */

/** The Wall's top level, and the defence each level gives. */
export const WALL = { max: 5, defence: 0.2 } as const;

/** What the army's defending power is multiplied by at Wall `level` (§22 Battle). */
export function wallFactor(level: number): number {
  return 1 + WALL.defence * level;
}

/** The defence bonus at Wall `level` as a whole percentage: 40 at level 2. */
export function wallPercent(level: number): number {
  return Math.round(WALL.defence * level * 100);
}
