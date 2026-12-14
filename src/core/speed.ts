/**
 * The player's game speed (docs/design.md §11): a multiplier on how fast game time runs while the
 * game is open. 0 is Pause. It scales live play only; time away is always wall-clock time.
 */
export const SPEEDS = [0, 0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export const DEFAULT_SPEED: Speed = 1;

/**
 * Reads a saved speed. Only the exact strings "0", "0.5", "1", "2" and "4" are accepted;
 * anything else (missing, padded, "2.0", "1e0", huge, hostile) gives the default.
 */
export function parseSpeed(value: string | null): Speed {
  return SPEEDS.find((s) => String(s) === value) ?? DEFAULT_SPEED;
}

/** A speed's button label: "Pause", "0.5×", "1×". */
export function speedLabel(speed: Speed): string {
  return speed === 0 ? 'Pause' : `${speed}×`;
}

/** The current speed in words, beside the buttons: "Paused" or "Speed 2×". */
export function speedStatus(speed: Speed): string {
  return speed === 0 ? 'Paused' : `Speed ${speed}×`;
}

/** The speed `delta` places along SPEEDS from `speed`, stopping at either end (arrow keys). */
export function stepSpeed(speed: Speed, delta: number): Speed {
  const i = SPEEDS.indexOf(speed) + delta;
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i))]!;
}
