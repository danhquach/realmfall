import { describe, expect, it } from 'vitest';
import { createRealm, order, queueView, type Realm } from './realm.ts';

describe('the queue as shown (§6, §14)', () => {
  it('says who asked for each site: only ever the lord', () => {
    const base = createRealm(4);
    const rich: Realm = { ...base, stores: { ...base.stores, wood: 200 } };
    const ordered = order(order(rich, 'house'), 'camp');
    expect(queueView(ordered).map((o) => [o.label, o.by])).toEqual([
      ["Woodcutter's camp", 'command'],
      ['House', 'command'],
    ]);
  });
});
