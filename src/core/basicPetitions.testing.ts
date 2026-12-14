/** Test helpers: the three basic buildings' petitions (docs/design.md §8) open in any crowded or woodless fixture; tests of other petitions and of mood set them aside. */
import type { Construction, Realm } from './model.ts';

const BASIC: readonly Construction[] = ['house', 'wheatFarm', 'camp'];

/** `realm` without the open House, Wheat farm and Woodcutter's camp petitions. */
export function withoutBasic(realm: Realm): Realm {
  return { ...realm, petitions: realm.petitions.filter((p) => !BASIC.includes(p.building)) };
}

/** The buildings `realm` has open petitions for, apart from the basic three. */
export function askedFor(realm: Realm): Construction[] {
  return withoutBasic(realm).petitions.map((p) => p.building);
}
