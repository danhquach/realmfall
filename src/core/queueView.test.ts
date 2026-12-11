import { describe, expect, it } from 'vitest';
import { createRealm, order, peopleBuild, queueView, type Realm } from './realm.ts';

describe('the queue as shown (§6, §14)', () => {
  it('says who asked for each site', () => {
    const base = createRealm(4);
    const rich: Realm = { ...base, stores: { ...base.stores, wood: 200 } };
    // Housing nearly full: the people plan a House of their own (§6).
    const crowded: Realm = { ...rich, idle: rich.idle + 3 };
    const planned = peopleBuild(crowded);
    expect(queueView(planned).map((o) => o.by)).toEqual(['people']);
    const ordered = order(planned, 'camp');
    expect(queueView(ordered).map((o) => [o.label, o.by])).toEqual([
      ["Woodcutter's camp", 'command'],
      ['House', 'people'],
    ]);
    const granted: Realm = {
      ...ordered,
      queue: ordered.queue.map((o, i) => (i === 1 ? { ...o, by: 'petition' as const } : o)),
    };
    expect(queueView(granted)[1]!.by).toBe('petition');
  });
});
