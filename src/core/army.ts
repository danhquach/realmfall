/** The army: training, upkeep and desertion, and what the Army tile shows (docs/design.md §21). */
import { chronicle } from './chronicle.ts';
import { isFallen } from './fallen.ts';
import {
  CORE_GOODS,
  type Realm,
  type Recruit,
  RESOURCES,
  type Resource,
  type Unit,
  UNITS,
} from './model.ts';
import { civilians, dropRecruit, soldiers, takeCivilian } from './people.ts';
import { pay } from './stores.ts';
import { armourHeld, armyPower, leavingUnit, type Mix, TRAIN, UNIT_INFO } from './units.ts';

/** How much of a step's upkeep the gold may fall short by and still count as paid: floating-point rounding, not a soldier (§21). */
const PAID_WITHIN = 1e-9;

/** Seconds of unpaid upkeep per desertion (§21 Upkeep and desertion). */
export const DESERT_EVERY = 2;

/**
 * Why `unit` can't be ordered now, for the greyed Train button (§14, §21); null when it can: the
 * realm stands, its Barracks stands, the queue has room, its weapons are in store (whole goods) and
 * a civilian can be spared (never the last one, so never the last farmer).
 */
export function trainBlock(realm: Realm, unit: Unit): string | null {
  if (isFallen(realm)) return 'The realm has fallen';
  if (realm.buildings.barracks < 1) return 'Needs: a Barracks';
  if (realm.training.length >= TRAIN.queueMax) return 'Training queue full';
  const needs = UNIT_INFO[unit].needs;
  for (const k of Object.keys(needs) as (keyof typeof needs)[]) {
    if (realm.stores[k] < needs[k]!)
      return `Needs ${k}: ${Math.floor(realm.stores[k])} / ${needs[k]}`;
  }
  // TODO(#170 RF-438 Stable): Cavalry is trained at a Stable, from a horse (the Horse pasture, #169) and a
  // sword, which UNIT_INFO.cavalry.needs checks above. Until the Stable lands it can't be ordered even
  // with both in store; replace this line with a Stable check (and the Stable's own place in the order).
  if (unit === 'cavalry') return 'Needs: a Stable';
  if (civilians(realm) < 2) return 'No one to spare';
  return null;
}

/**
 * Orders one `unit` (§21): its weapons leave the store and one person is taken, an idle one first,
 * else from the job that leaves first. It joins the training queue. Nothing changes if
 * trainBlock() gives a reason. Training is not written to the Chronicle (§13).
 */
export function train(realm: Realm, unit: Unit): Realm {
  if (trainBlock(realm, unit) !== null) return realm;
  const taken = takeCivilian(pay(realm, UNIT_INFO[unit].needs))!;
  return { ...taken, training: [...taken.training, { unit, left: TRAIN.seconds }] };
}

/**
 * Cancels queued recruit `index` (§21): its weapons come back up to the caps and the person goes
 * back to idle. Nothing changes with no such recruit or in a fallen realm.
 */
export function cancelTraining(realm: Realm, index: number): Realm {
  if (isFallen(realm) || !Number.isInteger(index) || !realm.training[index]) return realm;
  const next = dropRecruit(realm, index);
  return { ...next, idle: next.idle + 1 };
}

/**
 * Trains for `dt` seconds (§21): each Barracks trains one recruit at a time, so the first recruits
 * in the queue, as many as there are Barracks, count down together; a recruit whose time is up
 * becomes a soldier. Also while away (§11).
 */
export function trainingStep(realm: Realm, dt: number): Realm {
  const slots = realm.buildings.barracks;
  if (slots === 0 || realm.training.length === 0) return realm;
  const training: Recruit[] = [];
  const army = { ...realm.army };
  realm.training.forEach((r, i) => {
    // The epsilon keeps float noise in summed steps from leaving a sliver of time.
    const left = i < slots ? r.left - dt : r.left;
    if (left <= 1e-9) army[r.unit] += 1;
    else training.push(left === r.left ? r : { ...r, left });
  });
  return { ...realm, training, army };
}

/** Gold per second the soldiers draw (§21 Upkeep and desertion); recruits draw none. */
export function upkeepOwed(realm: Realm): number {
  return UNITS.reduce((sum, u) => sum + realm.army[u] * UNIT_INFO[u].upkeep, 0);
}

/**
 * True once soldiers draw upkeep and desert without gold (§21): while a Market stands, the one building
 * that brings gold in. Everything in upkeep() waits behind this one check.
 */
export function upkeepCharged(realm: Realm): boolean {
  return realm.buildings.market > 0;
}

/** One soldier of the type that deserts first becomes idle, and the Chronicle says so (§21). */
function desert(realm: Realm): Realm {
  const unit = leavingUnit(realm.army);
  if (!unit) return realm;
  const next = {
    ...realm,
    idle: realm.idle + 1,
    army: { ...realm.army, [unit]: realm.army[unit] - 1 },
  };
  return chronicle(next, 'army', `A ${UNIT_INFO[unit].name} deserted: no gold for upkeep.`);
}

/**
 * Pays the upkeep for `dt` seconds out of the gold store (§21). While the gold can't cover it,
 * one soldier deserts every 2 s of it; paid again, the count starts over. While `away` (§11)
 * the gold is still paid but the count waits and no one deserts.
 */
export function upkeep(realm: Realm, dt: number, away = false): Realm {
  const owed = upkeepOwed(realm) * dt;
  if (!(owed > 0)) return realm.unpaid === 0 ? realm : { ...realm, unpaid: 0 };
  // A draw that only differs from the gold by the rounding of 0.1 sums (1.0000000000000002 against 1) is paid.
  const short = realm.stores.gold < owed * (1 - PAID_WITHIN);
  let next: Realm = {
    ...realm,
    stores: { ...realm.stores, gold: Math.max(0, realm.stores.gold - owed) },
  };
  if (away) return next;
  let unpaid = short ? realm.unpaid + dt : 0;
  // However long the step, the count of deserters is worked out at once, never more than the soldiers.
  const leaving = Math.min(Math.floor(unpaid / DESERT_EVERY), soldiers(next));
  for (let i = 0; i < leaving; i++) next = desert(next);
  unpaid = soldiers(next) > 0 ? unpaid - leaving * DESERT_EVERY : 0;
  return { ...next, unpaid };
}

/** How many soldiers wear armour: each whole armour in store equips one, up to the soldiers (§21). */
export function armoured(realm: Realm): number {
  return Math.min(Math.floor(realm.stores.armour), soldiers(realm));
}

/**
 * The gold and weapon goods the stores bar's boxes show only while they matter (§14): a good once its store is over 0 or
 * a building that makes it stands (bows and crossbows with a Fletcher; spears, halberds, swords,
 * shields and armour with an Armory); gold once it is over 0 or a Market stands. In the order of RESOURCES.
 */
export function shownArms(realm: Realm): Resource[] {
  const made: Partial<Record<Resource, boolean>> = {
    bows: realm.buildings.fletcher > 0,
    crossbows: realm.buildings.fletcher > 0,
    spears: realm.buildings.armory > 0,
    halberds: realm.buildings.armory > 0,
    swords: realm.buildings.armory > 0,
    shields: realm.buildings.armory > 0,
    armour: realm.buildings.armory > 0,
    gold: realm.buildings.market > 0,
    apples: realm.buildings.orchard > 0,
    horses: realm.buildings.horsePasture > 0,
    hops: realm.buildings.hopFarm > 0,
    ale: realm.buildings.brewery > 0,
  };
  return RESOURCES.slice(CORE_GOODS.length).filter((k) => realm.stores[k] > 0 || made[k]);
}

/** The Army tile's line (§14): "12 soldiers · 12 armed · 5 armoured". Soldiers are armed when ordered. */
export function armyLine(realm: Realm): string {
  const n = soldiers(realm);
  return `${n} ${n === 1 ? 'soldier' : 'soldiers'} · ${n} armed · ${armoured(realm)} armoured`;
}

/** The army's power against `enemy` (§21 Army power), with the armour in store handed out in table order. */
export function realmPower(realm: Realm, enemy: Mix, defending = false): number {
  const armour = armourHeld(realm.stores.armour, realm.army);
  return armyPower(realm.army, enemy, { defending, armoured: armour });
}

/** One row of the Army tile (§14): a unit type, how many stand, its weapons in store and why it can't be trained. */
export interface UnitRow {
  unit: Unit;
  /** The type's plural, "Spearmen", so the row keeps its name as the count changes. */
  name: string;
  count: number;
  /** The goods it needs and how many are in store: "spears 12". */
  stock: string;
  /** Why Train is greyed; null when it can be pressed. */
  block: string | null;
}

/** The Army tile's rows: every unit type, always in table order. */
export function unitRows(realm: Realm): UnitRow[] {
  return UNITS.map((unit) => {
    const { plural, needs } = UNIT_INFO[unit];
    const count = realm.army[unit];
    const stock = (Object.keys(needs) as (keyof typeof needs)[])
      .map((k) => `${k} ${Math.floor(realm.stores[k])}`)
      .join(', ');
    return {
      unit,
      name: plural,
      count,
      stock,
      block: trainBlock(realm, unit),
    };
  });
}

/** One recruit in the training list (§14). */
export interface RecruitView {
  name: string;
  /** Whole seconds left; null while he waits for a free Barracks. */
  secondsLeft: number | null;
}

/** The training queue as the Army tile shows it. */
export function trainingView(realm: Realm): RecruitView[] {
  return realm.training.map((r, i) => ({
    name: UNIT_INFO[r.unit].name,
    secondsLeft: i < realm.buildings.barracks ? Math.ceil(r.left) : null,
  }));
}
