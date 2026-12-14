/** Commands: the lord orders any building (docs/design.md §9). */
import { describe, expect, it } from 'vitest';
import {
  CONSTRUCTION_INFO,
  QUEUE_MAX,
  STOREHOUSE,
  YEAR_SECONDS,
  cancelOrder,
  canOrder,
  commandSlot,
  construct,
  createRealm,
  order,
  orderBlock,
  type Petition,
  type Realm,
} from './realm.ts';

const NOBODY = {
  farmer: 0,
  miller: 0,
  baker: 0,
  woodcutter: 0,
  miner: 0,
  quarryman: 0,
  hopper: 0,
  brewer: 0,
  orchardist: 0,
  herder: 0,
  smith: 0,
  keeper: 0,
  builder: 0,
  fletcher: 0,
  armourer: 0,
};
const WOOD_CAP = STOREHOUSE[0]!.caps.wood;

/** 24 people (so a petition of 6 is a share of 0.25), mood 50, wood at its cap for a year (§8). */
const town = (fields: Partial<Realm> = {}): Realm => {
  const base = createRealm(1);
  return {
    ...base,
    idle: 24,
    jobs: NOBODY,
    mood: 50,
    stores: { ...base.stores, wood: WOOD_CAP, ore: 50 },
    atCap: { ...base.atCap, wood: YEAR_SECONDS },
    ...fields,
  };
};

const asked = (backers: number): Petition => ({
  building: 'storehouse',
  backers,
  timer: 0,
  waited: 0,
});

const lines = (r: Realm, kind: 'petitions' | 'commands' | 'buildings') =>
  r.chronicle.filter((c) => c.kind === kind).map((c) => c.text);

const whats = (r: Realm) => r.queue.map((o) => `${o.building}:${o.by}`);

describe('ordering goes to the front (§6, §9)', () => {
  it('puts each new command first, so the newest is ahead of the older ones', () => {
    let r = town();
    r = order(r, 'camp');
    r = order(r, 'wheatFarm');
    r = order(r, 'house');
    expect(whats(r)).toEqual(['house:command', 'wheatFarm:command', 'camp:command']);
  });

  it('goes behind a site already started, never in front of it', () => {
    let r = order(town(), 'house');
    r = construct(r, 1);
    expect(r.queue[0]!.started).toBe(true);
    expect(commandSlot(r, 'wheatFarm')).toBe(1);
    r = order(r, 'wheatFarm');
    expect(whats(r)).toEqual(['house:command', 'wheatFarm:command']);
    r = order(r, 'camp');
    expect(whats(r)).toEqual(['house:command', 'camp:command', 'wheatFarm:command']);
  });

  it("goes ahead of the people's own sites", () => {
    const base = town({ petitions: [asked(6)] });
    const people = { ...order(base, 'house').queue[0]!, by: 'people' as const };
    const next = order({ ...base, queue: [people] }, 'storehouse');
    expect(whats(next)).toEqual(['storehouse:command', 'house:people']);
    expect(whats(order(next, 'wheatFarm'))).toEqual([
      'wheatFarm:command',
      'storehouse:command',
      'house:people',
    ]);
  });

  it('puts a Storehouse level behind a lower level still queued', () => {
    const rich = town({
      storehouse: 3,
      buildings: { ...town().buildings, mine: 1 },
      stores: { ...town().stores, wood: 4000, ore: 1500 },
    });
    let r = order(rich, 'house');
    r = order(r, 'storehouse'); // level 4, ahead of the House
    expect(whats(r)).toEqual(['storehouse:command', 'house:command']);
    // The next level can't be built before level 4, so it would go behind it; a House goes in front.
    expect(commandSlot(r, 'storehouse')).toBe(1);
    expect(commandSlot(r, 'wheatFarm')).toBe(0);
  });

  it('holds at most the queue limit, and a full queue refuses with its reason', () => {
    let r = town();
    for (let i = 0; i < QUEUE_MAX; i++) r = order(r, 'house');
    expect(r.queue).toHaveLength(QUEUE_MAX);
    expect(orderBlock(r, 'wheatFarm')).toBe('Queue full');
    expect(canOrder(r, 'wheatFarm')).toBe(false);
    expect(order(r, 'wheatFarm')).toBe(r);
  });
});

describe('an order with no petition behind it (§9)', () => {
  it('has no mood effect', () => {
    const r = order(town({ mood: 40 }), 'house');
    expect(r.mood).toBe(40);
    expect(r.queue[0]).toMatchObject({ by: 'command' });
    expect(cancelOrder(r, 0).mood).toBe(40);
  });

  it("leaves another building's petition open", () => {
    const r = order(town({ petitions: [asked(6)] }), 'house');
    expect(r.petitions).toEqual([asked(6)]);
    expect(r.mood).toBe(50);
  });
});

describe('ordering a building that has an open petition (§9)', () => {
  it('fulfils it: the petition closes with no mood change', () => {
    const base = town({ petitions: [asked(6)] });
    const r = order(base, 'storehouse');
    expect(r.petitions).toEqual([]);
    expect(r.mood).toBe(base.mood);
    expect(r.queue[0]).toMatchObject({ building: 'storehouse', by: 'command' });
  });

  it('sits at the front like any command, behind a started site', () => {
    const base = town({ petitions: [asked(6)] });
    const house = order(base, 'house');
    expect(whats(order(house, 'storehouse'))).toEqual(['storehouse:command', 'house:command']);
    const started = construct(house, 1);
    expect(whats(order(started, 'storehouse'))).toEqual(['house:command', 'storehouse:command']);
  });

  it('is written as a command and as a fulfilled petition', () => {
    const r = order(town({ petitions: [asked(6)] }), 'storehouse');
    expect(lines(r, 'commands')).toEqual(['Ordered Storehouse level 1.']);
    expect(lines(r, 'petitions')).toEqual([
      'The Storehouse petition is fulfilled: it was ordered.',
    ]);
    expect(lines(r, 'buildings')).toEqual([]);
  });

  it('is not undone by cancelling: mood stays and the petition stays closed', () => {
    const base = town({ petitions: [asked(6)] });
    const r = cancelOrder(order(base, 'storehouse'), 0);
    expect(r.queue).toEqual([]);
    expect(r.mood).toBe(base.mood);
    expect(r.petitions).toEqual([]);
    expect(lines(r, 'commands').at(-1)).toBe('Cancelled Storehouse level 1.');
    expect(lines(r, 'petitions')).toEqual([
      'The Storehouse petition is fulfilled: it was ordered.',
    ]);
  });

  it('changes nothing while the order is blocked: the petition stays open', () => {
    const full = town({ petitions: [asked(6)] });
    let r = full;
    for (let i = 0; i < QUEUE_MAX; i++)
      r = { ...r, queue: [...r.queue, order(town(), 'house').queue[0]!] };
    expect(order(r, 'storehouse')).toBe(r);
    expect(orderBlock(r, 'storehouse')).toBe('Queue full');
    expect(order({ ...full, idle: 0 }, 'storehouse').petitions).toEqual(full.petitions);
  });
});

describe('cancelling an order (§9)', () => {
  it('gives back what a started site took, up to the cap, and writes it as a command', () => {
    const base = town();
    const started = construct(order(base, 'house'), 1);
    expect(started.stores.wood).toBe(base.stores.wood - 25);
    const topped = { ...started, stores: { ...started.stores, wood: WOOD_CAP } };
    const back = cancelOrder(topped, 0);
    expect(back.stores.wood).toBe(WOOD_CAP);
    expect(lines(back, 'commands')).toEqual(['Ordered a House.', 'Cancelled a House.']);
  });

  it('cancels a queued order that took nothing', () => {
    const r = order(order(town(), 'house'), 'wheatFarm');
    const back = cancelOrder(r, 0);
    expect(back.queue.map((o) => o.building)).toEqual(['house']);
    expect(back.stores).toEqual(r.stores);
  });
});

describe('why an order is greyed (§9)', () => {
  it('names the requirement that is missing', () => {
    const info = CONSTRUCTION_INFO.wheatFarm;
    const was = info.needs;
    try {
      info.needs = [{ people: 99 }];
      expect(orderBlock(town(), 'wheatFarm')).toBe('Needs: 99 people');
      expect(canOrder(town(), 'wheatFarm')).toBe(false);
    } finally {
      info.needs = was;
    }
  });

  it('says a cost over a cap blocks it', () => {
    const level = STOREHOUSE[1]!;
    const was = level.cost;
    try {
      level.cost = { wood: WOOD_CAP + 1 };
      expect(orderBlock(town(), 'storehouse')).toBe('Costs more than a cap');
    } finally {
      level.cost = was;
    }
  });

  it('says a fallen realm cannot be commanded, and a top level cannot be ordered again', () => {
    expect(orderBlock({ ...town(), idle: 0 }, 'house')).toBe('The realm has fallen');
    expect(order({ ...town(), idle: 0 }, 'house').queue).toEqual([]);
    expect(orderBlock({ ...town(), storehouse: 500 }, 'storehouse')).toBe(
      'Already at its top level',
    );
  });

  it('is null for an order that can be taken', () => {
    expect(orderBlock(town(), 'house')).toBeNull();
    expect(orderBlock(town(), 'house', 3)).toBeNull();
    expect(orderBlock(town(), 'house', 0)).toBe('Not a whole number to build');
    expect(orderBlock(town(), 'house', 1.5)).toBe('Not a whole number to build');
  });
});

describe('cancelling in a fallen realm (§4)', () => {
  it('changes nothing: queue, mood and Chronicle stay as they were', () => {
    const r = order(town({ petitions: [asked(6)] }), 'storehouse');
    const fallen = { ...r, idle: 0 };
    expect(cancelOrder(fallen, 0)).toBe(fallen);
  });
});

describe('ordering Storehouse levels by command (§5, §9)', () => {
  const withRoom = (run: (r: Realm) => void) => {
    const caps = STOREHOUSE[0]!.caps;
    const was = caps.wood;
    try {
      caps.wood = 1000;
      // Storehouse level 2 needs a Mine (§5).
      run(
        town({
          buildings: { ...town().buildings, mine: 1 },
          stores: { ...town().stores, wood: 1000, ore: 50 },
        }),
      );
    } finally {
      caps.wood = was;
    }
  };

  it('queues level 1 then level 2 in that order', () => {
    withRoom((rich) => {
      const r = order(order(rich, 'storehouse'), 'storehouse');
      expect(r.queue.map((o) => o.cost)).toEqual([{ wood: 120 }, { wood: 360, ore: 40 }]);
      expect(r.chronicle.map((c) => c.text)).toEqual([
        'Ordered Storehouse level 1.',
        'Ordered Storehouse level 2.',
      ]);
    });
  });

  it('cancelling level 1 cancels both, refunding the started level once', () => {
    withRoom((rich) => {
      const started = construct(order(order(rich, 'storehouse'), 'storehouse'), 1);
      expect(started.stores.wood).toBe(rich.stores.wood - 120);
      const back = cancelOrder(started, 0);
      expect(back.queue).toEqual([]);
      expect(back.stores).toEqual(rich.stores);
      expect(lines(back, 'commands').slice(-2)).toEqual([
        'Cancelled Storehouse level 1.',
        'Cancelled Storehouse level 2.',
      ]);
    });
  });

  it('cancelling level 2 keeps level 1', () => {
    withRoom((rich) => {
      const r = order(order(rich, 'storehouse'), 'storehouse');
      const back = cancelOrder(r, 1);
      expect(back.queue).toHaveLength(1);
      expect(back.queue[0]!.cost).toEqual({ wood: 120 });
    });
  });
});

describe('ordering several of a petitioned building (§9)', () => {
  it('fulfils the petition once, with one line', () => {
    const house: Petition = { building: 'house', backers: 6, timer: 0, waited: 0 };
    const r = order(town({ petitions: [house] }), 'house', 3);
    expect(r.petitions).toEqual([]);
    expect(r.queue).toHaveLength(1);
    expect(r.queue[0]).toMatchObject({ count: 3, by: 'command' });
    expect(r.mood).toBe(50);
    expect(lines(r, 'petitions')).toEqual(['The House petition is fulfilled: it was ordered.']);
  });
});
