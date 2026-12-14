/** The words of the Log tile (docs/design.md §13, §14). */

/** The heading's note while event cards are open but hidden by their toggle; empty with none, so a card is never missed. */
export function cardsWaitingText(open: number, shown: boolean): string {
  return open > 0 && !shown ? `${open} ${open === 1 ? 'card' : 'cards'} waiting` : '';
}

/** What a screen reader hears of the lines that arrived since it last heard: one line alone, or a count and the latest. */
export function newLinesSummary(count: number, latest: string): string {
  return count === 1 ? `Log: ${latest}` : `Log: ${count} new lines. Latest: ${latest}`;
}
