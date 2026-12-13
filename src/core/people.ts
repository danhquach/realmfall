/** People, jobs, food and the per-second rates of every store (docs/design.md §3, §4). */
import { ARMS, type Arms, type Job, JOBS, type Realm, type Resource, RESOURCES } from './model.ts';
import { BAND_INFO, heldBand, workSpeed } from './mood.ts';
import { addStore, storeCaps } from './stores.ts';
import { crewFor, equip, equippedFor, strength, TOOLS } from './tools.ts';
import { droughtPercent, sickCount } from './timed.ts';
import { leavingUnit, MAKES, RECIPES, UNIT_INFO } from './units.ts';

/** Per-second values from docs/design.md §3. Starting points for balancing. */
export const RATES = {
  farmerGrain: 1.5,
  woodcutterWood: 0.8,
  minerOre: 0.4,
  /** Stone one quarryman digs per second (§3). */
  quarrymanStone: 0.4,
  /** Apples one orchardist picks per second (§3). */
  orchardistApples: 1,
  /** Hops one hopper grows per second (§3). */
  hopperHops: 0.5,
  /** Horses one herder raises per second (§3). */
  herderHorses: 0.1,
  /** Hops one brewer brews into the same ale per second (§3). */
  brewerHops: 0.5,
  /** Grain one miller grinds into the same flour per second (§3). */
  millerGrain: 1.5,
  /** Flour one baker bakes into the same bread per second (§3). */
  bakerFlour: 1,
  /** Food each person eats, in food units (§3). */
  eats: 0.5,
} as const;

/** Food units in one grain, one apple and one bread (§3). Flour is not eaten raw. */
export const FOOD_VALUE = { grain: 1, apples: 2, bread: 5 } as const;

/** docs/design.md §3 and §4. */
export const PEOPLE = {
  houseHousing: 5,
  /** Housing each rival conquered adds (§23). */
  landHousing: 10,
  growthEvery: 4,
  /** Growth needs grain plus bread over this (§4). */
  growthMinFood: 5,
  hungerPerLeaver: 4,
} as const;

/** Every peasant with a job, builders and Tavern keepers included (§4, §5). */
export function workers(realm: Realm): number {
  return JOBS.reduce((sum, job) => sum + realm.jobs[job], 0);
}

/** Everyone but soldiers and recruits: the people the job sort places (§4). */
export function civilians(realm: Realm): number {
  return realm.idle + workers(realm);
}

/** Soldiers standing, of every unit type (§21). */
export function soldiers(realm: Realm): number {
  return Object.values(realm.army).reduce((sum, n) => sum + n, 0);
}

/** Recruits in training (§21). */
export function recruits(realm: Realm): number {
  return realm.training.length;
}

/** Everyone in the realm: civilians, soldiers, recruits and the sick (§4, §12). */
export function population(realm: Realm): number {
  return civilians(realm) + soldiers(realm) + recruits(realm) + sickCount(realm);
}

/** Worker places per workplace (§5), and the builder places of §4. */
export const PLACES = {
  wheatFarm: 3,
  orchard: 2,
  hopFarm: 2,
  horsePasture: 2,
  brewery: 1,
  camp: 2,
  mill: 2,
  bakery: 1,
  mine: 3,
  quarry: 3,
  blacksmith: 1,
  tavern: 1,
  fletcher: 1,
  armory: 2,
  buildersBase: 2,
  /** One more builder place per this many people. */
  buildersPer: 10,
  /** Farmers grow this many times the grain needed (§4 Jobs). */
  grainMargin: 1.1,
} as const;

/** What a Tavern serves and uses (§5, §7). */
export const TAVERN = {
  /** People one supplied Tavern gives mood to. */
  serves: 30,
  /** Flour a supplied Tavern uses per second. */
  flour: 0.2,
  /** Grain it uses per second when there is no flour: 0.6 grain stands in for 0.2 flour. */
  grain: 0.6,
  /** Ale a Tavern serving it uses per second (§7). */
  ale: 0.25,
} as const;

/** What a Chapel gives (§5, §7): it has no worker places and uses no goods. */
export const CHAPEL = {
  /** People one Chapel gives mood to. */
  covers: 40,
} as const;

/** What a Market gives (§5, §3): it has no worker places and uses no goods. */
export const MARKET = {
  /** Gold per second each Market brings in as tax from trade: 8 a year. */
  gold: 1,
} as const;

/** People one Mill makes flour for, once bakers turn it into bread: its miller places × grain ground × 5 food ÷ food eaten per person (§5): 30. */
export const MILL_COVERS = (PLACES.mill * RATES.millerGrain * FOOD_VALUE.bread) / RATES.eats;

/** People one Apple orchard feeds: its orchardist places × apples picked × 2 food ÷ food eaten per person (§5): 8. */
export const ORCHARD_COVERS =
  (PLACES.orchard * RATES.orchardistApples * FOOD_VALUE.apples) / RATES.eats;

/** People one Bakery feeds: its baker places × flour baked × 5 food ÷ food eaten per person (§5): 10. */
export const BAKERY_COVERS = (PLACES.bakery * RATES.bakerFlour * FOOD_VALUE.bread) / RATES.eats;

/** Taverns one Brewery keeps in ale: its brewer places × hops brewed ÷ ale a Tavern uses (§5): 2. */
export const BREWERY_COVERS = Math.floor((PLACES.brewery * RATES.brewerHops) / TAVERN.ale);

/**
 * Flour the Mill grinds ahead of the first Bakery (§3 Milling): with no Bakery standing it stops here, and only
 * from surplus grain, so the flour a Bakery petition waits for (§8) exists without costing the people any food.
 */
export const FLOUR_STOCK = 30;

/** With no Bakery standing, millers grind only the grain above this share of the grain cap (§3 Milling). */
export const FLOUR_SURPLUS = 0.5;

/**
 * Worker places for `job` (§4, §5): 3 per Wheat farm, 2 per Apple orchard, 2 per Hop farm, 2 per Horse pasture, 1 per Brewery, 2 per Woodcutter's camp, 2 per Mill, 1 per Bakery, 3 per Mine, 3 per Quarry,
 * 1 per Blacksmith, 1 per Tavern, and 2 + ⌊population / 10⌋ builders. Output only ever comes from filled places.
 */
export function places(realm: Realm, job: Job): number {
  switch (job) {
    case 'farmer':
      return realm.buildings.wheatFarm * PLACES.wheatFarm;
    case 'miller':
      return realm.buildings.mill * PLACES.mill;
    case 'baker':
      return realm.buildings.bakery * PLACES.bakery;
    case 'woodcutter':
      return realm.buildings.camp * PLACES.camp;
    case 'miner':
      return realm.buildings.mine * PLACES.mine;
    case 'quarryman':
      return realm.buildings.quarry * PLACES.quarry;
    case 'orchardist':
      return realm.buildings.orchard * PLACES.orchard;
    case 'hopper':
      return realm.buildings.hopFarm * PLACES.hopFarm;
    case 'herder':
      return realm.buildings.horsePasture * PLACES.horsePasture;
    case 'brewer':
      return realm.buildings.brewery * PLACES.brewery;
    case 'smith':
      return realm.buildings.blacksmith * PLACES.blacksmith;
    case 'keeper':
      return realm.buildings.tavern * PLACES.tavern;
    case 'fletcher':
      return realm.buildings.fletcher * PLACES.fletcher;
    case 'armourer':
      return realm.buildings.armory * PLACES.armory;
    case 'builder':
      return PLACES.buildersBase + Math.floor(population(realm) / PLACES.buildersPer);
  }
}

/** Whole tools in the store: each equips one worker (§5 Tools). */
function wholeTools(realm: Realm): number {
  return Math.floor(realm.stores.tools);
}

/** How many workers of each job hold a tool now (§5 Tools): the whole tools, handed out in sort order. */
export function toolsHeld(realm: Realm): Record<Job, number> {
  return equip(realm.stores.tools, realm.jobs);
}

/** Workers holding a tool, so wearing it (§5). */
export function toolsInUse(realm: Realm): number {
  const held = toolsHeld(realm);
  return JOBS.reduce((sum, job) => sum + held[job], 0);
}

/** Workers a tool can speed up (§5 Tools): every worker but the Tavern keepers. */
export function toolUsers(realm: Realm): number {
  return workers(realm) - realm.jobs.keeper;
}

/** The tools line (§5 Tools): "12 of 30 workers have tools". */
export function toolsLine(realm: Realm): string {
  return `${toolsInUse(realm)} of ${toolUsers(realm)} workers have tools`;
}

/** What `job`'s workers do in worker-equivalents: each one, plus 50% for each with a tool (§5 Tools). */
function power(realm: Realm, job: Job): number {
  return strength(realm.jobs[job], equippedFor(realm.stores.tools, realm.jobs, job));
}

/** Grain one farmer without a tool grows per second: 1.5 × the mood work speed, less a drought's loss (§4, §7, §12). */
export function farmerOutput(realm: Realm): number {
  return RATES.farmerGrain * workSpeed(realm) * (1 - droughtPercent(realm) / 100);
}

/** Grain per second all the farmers grow, tools included (§5 Tools). */
function farmed(realm: Realm): number {
  return power(realm, 'farmer') * farmerOutput(realm);
}

/** Grain one miller without a tool grinds into flour per second: 1.5 × the mood work speed (§3, §7). */
export function millerOutput(realm: Realm): number {
  return RATES.millerGrain * workSpeed(realm);
}

/** Bread one baker without a tool bakes from flour per second: 1 × the mood work speed (§3, §7). */
export function bakerOutput(realm: Realm): number {
  return RATES.bakerFlour * workSpeed(realm);
}

/**
 * Apples one orchardist without a tool picks per second: 1 × the mood work speed (§3, §7). Starvation does not slow
 * picking, like farming (§4), so it can't feed on itself.
 */
export function orchardistOutput(realm: Realm): number {
  return RATES.orchardistApples * workSpeed(realm);
}

/** Bread per second that would feed everyone: the food needed ÷ 5 (§3). */
function breadNeeded(realm: Realm): number {
  return foodNeeded(realm) / FOOD_VALUE.bread;
}

/**
 * Millers needed to make the flour the bakers and Taverns use (§4 Jobs step 1): ⌈(the bread
 * everyone needs, up to what the Bakery places can bake, + Tavern flour) ÷ miller output⌉, before the
 * mill places limit it. The tools in store go to millers first (§5), so the first ones work 50% faster.
 * Every Tavern standing counts, 0.2/s each (§7), whether or not its keeper's place is filled yet: keepers
 * are sorted after the millers, so the sort can't depend on its own result.
 */
export function millersNeeded(realm: Realm): number {
  const tools = wholeTools(realm);
  const baked = Math.min(
    breadNeeded(realm),
    strength(places(realm, 'baker'), tools) * bakerOutput(realm),
  );
  const flour = baked + realm.buildings.tavern * TAVERN.flour;
  const crew = crewFor(flour, millerOutput(realm), tools);
  return crew;
}

/** Seconds as a divisor: a zero step still reads the stores as per-second amounts. */
function secs(dt: number): number {
  return Math.max(dt, Number.MIN_VALUE);
}

/**
 * Grain per second the millers grind over a step of `dt` seconds, given `grain` per
 * second of it to grind, with their output scaled by `fed` (§3, §4). The millers
 * work at full output unless something limits them:
 * - the grain: they can't grind more than there is (`grain`);
 * - the flour cap: flour that would be lost over the cap is not made, so at the cap
 *   they grind only what the bakers bake and the Taverns at work use (§3 Caps). With no Bakery
 *   standing the cap is FLOUR_STOCK instead, and only grain above FLOUR_SURPLUS of the grain cap goes into it.
 * Their flour is made grain for grain, so this is also the flour made.
 */
function grindLimit(realm: Realm, dt: number, grain: number, fed: number): number {
  const cap = storeCaps(realm).flour;
  const stock = realm.buildings.bakery > 0 ? cap : Math.min(cap, FLOUR_STOCK);
  const room = Math.max(0, (stock - realm.stores.flour) / secs(dt));
  // With no Bakery, only the grain above half the grain cap is ground into the stock: a realm that
  // needs its grain for people grinds none.
  const surplus =
    realm.buildings.bakery > 0
      ? Infinity
      : Math.max(0, (realm.stores.grain - storeCaps(realm).grain * FLOUR_SURPLUS) / secs(dt));
  const baked = Math.min(breadNeeded(realm), power(realm, 'baker') * bakerOutput(realm));
  const used = baked + tavernsAtWork(realm) * TAVERN.flour;
  return Math.max(
    0,
    Math.min(
      power(realm, 'miller') * millerOutput(realm) * fed,
      grain,
      Math.min(room, surplus) + used,
    ),
  );
}

/**
 * Grain per second the millers grind over a step of `dt` seconds (§3, §4): at full
 * output while fed, × (1 − s) while starving like every job but farming, never more
 * than the grain in store plus what the farmers grow, nor more flour than fits under the cap.
 * Millers take their grain before people do: baked into bread, it is worth 5 food.
 */
export function grinding(realm: Realm, dt = 1): number {
  const grain = realm.stores.grain / secs(dt) + farmed(realm);
  return grindLimit(realm, dt, grain, 1 - shortfall(realm));
}

/**
 * Bakers the sort takes when `millers` millers grind at full output (§4 Jobs step 1): enough to
 * bake the bread everyone needs, or all the flour the millers make if that is less, up to the Bakery
 * places. The tools in store go to the millers, then the bakers (§5).
 */
function bakersFor(realm: Realm, millers: number): number {
  const tools = wholeTools(realm);
  const flour = strength(millers, tools) * millerOutput(realm);
  const crew = crewFor(
    Math.min(breadNeeded(realm), flour),
    bakerOutput(realm),
    tools - Math.min(millers, tools),
  );
  return Math.min(places(realm, 'baker'), crew);
}

/** Bread per second `bakers` bakers bake from the flour `millers` millers grind at full output (§4 Jobs steps 1 and 2). */
function bakedWith(realm: Realm, millers: number, bakers: number): number {
  const tools = wholeTools(realm);
  const ground = strength(millers, tools) * millerOutput(realm);
  const bakeTools = tools - Math.min(millers, tools);
  return Math.min(breadNeeded(realm), ground, strength(bakers, bakeTools) * bakerOutput(realm));
}

/**
 * Orchardists the sort takes when `millers` millers and `bakers` bakers work (§4 Jobs step 3): enough to pick the
 * apples for the food the bread leaves, up to the orchard places. Apples are worth 2 food. Tools go to farmers first
 * (§5), so this counts none. The bread and the picking are both counted at the Content work speed (a strike still slows them), not the mood's:
 * apples change the mood (§7 variety), and a mood on the edge of a band would otherwise change the bread, and so the
 * orchardists, from one second to the next. The farmers make up what the real speed gives or lacks (farmersFor()).
 */
function orchardistsFor(realm: Realm, millers: number, bakers: number): number {
  const room = places(realm, 'orchardist');
  if (room === 0) return 0;
  const steady = { ...realm, mood: BAND_INFO.content.from };
  const left = Math.max(
    0,
    foodNeeded(realm) - bakedWith(steady, millers, bakers) * FOOD_VALUE.bread,
  );
  const crew = crewFor(left / FOOD_VALUE.apples, orchardistOutput(steady), 0);
  return Math.min(room, crew);
}

/**
 * Farmers needed to grow 1.1 × the grain needed each second when `millers` millers
 * grind, `bakers` bakers bake and `orchardists` orchardists pick at full output (§4 Jobs step 4): the grain eaten once the
 * bread they bake and the apples they pick are eaten, plus the grain ground into the flour that is used, before the farm places
 * limit it. It reads no store of food, so the same people always sort the same way. Output includes
 * tools (§4, §5): the whole tools in store go to the millers first, then the bakers, then the farmers, so
 * each grinds, bakes and grows faster by the same 50% on the tools it holds. The grain the Taverns use
 * counts too: each Tavern's flour the millers don't make is 0.6 grain (§7), and flour the bakers
 * take comes before the Taverns'.
 */
function farmersFor(realm: Realm, millers: number, bakers: number, orchardists: number): number {
  const need = foodNeeded(realm);
  const tools = wholeTools(realm);
  const ground = strength(millers, tools) * millerOutput(realm);
  const bakeTools = tools - Math.min(millers, tools);
  const baked = bakedWith(realm, millers, bakers);
  const picked = orchardists * orchardistOutput(realm) * FOOD_VALUE.apples;
  const tavernFlour = realm.buildings.tavern * TAVERN.flour;
  const tavernMade = Math.min(tavernFlour, ground - baked);
  const tavernGrain = ((tavernFlour - tavernMade) / TAVERN.flour) * TAVERN.grain;
  const grain =
    (Math.max(0, need - baked * FOOD_VALUE.bread - picked) / FOOD_VALUE.grain +
      tavernGrain +
      baked +
      tavernMade) *
    PLACES.grainMargin;
  const left = bakeTools - Math.min(bakers, bakeTools);
  return crewFor(grain, farmerOutput(realm), left);
}

/** Farmers needed for the millers, bakers and orchardists the realm has now (see farmersFor()). */
export function farmersNeeded(realm: Realm): number {
  return farmersFor(realm, realm.jobs.miller, realm.jobs.baker, realm.jobs.orchardist);
}

/**
 * The most millers the sort takes (§4 Jobs step 1): the largest number, up to the mill places and the number needed,
 * whose grain the farmers can grow, with `orchardists(millers, bakers)` of the people picking apples.
 */
function millersFor(
  realm: Realm,
  people: number,
  orchardists: (millers: number, bakers: number) => number,
): number {
  const farmPlaces = places(realm, 'farmer');
  let m = Math.min(places(realm, 'miller'), millersNeeded(realm), people);
  // The epsilon keeps float noise from refusing a miller the farmers feed exactly.
  const tools = wholeTools(realm);
  const fed = (k: number) => {
    const bakers = bakersFor(realm, k);
    const pickers = orchardists(k, bakers);
    const room = Math.min(farmPlaces, people - k - bakers - pickers);
    const needed = farmersFor(realm, k, bakers, pickers);
    // Until a Bakery stands the flour is no food, so the farmers must grow the people's grain as well.
    if (realm.buildings.bakery === 0) return needed <= room;
    const left = tools - Math.min(k, tools);
    return (
      strength(k, tools) * millerOutput(realm) <=
      strength(Math.min(needed, room), left - Math.min(bakers, left)) * farmerOutput(realm) + 1e-9
    );
  };
  while (m > 0 && !fed(m)) m--;
  return m;
}

/**
 * People sorted into places (§4 Jobs), food first; each step takes from the
 * people the earlier steps left over:
 * 1. millers: the largest number m, up to the mill places and the number needed, whose
 *    grain the farmers can grow: m × miller grain ≤ min(farmers needed for m millers, farm
 *    places, population − m − bakers) × farmer output, both with the tools they hold (§5). Flour baked
 *    into bread is worth 5 food, so millers are always worth it while farmers can feed them, and a mill
 *    never takes the people who would grow its grain. With no Bakery the flour is no food, so then the
 *    farmers needed for everyone's grain must fit as well. No food store is read, so the sort
 *    can't flap as grain, flour and bread change;
 * 2. bakers: enough to bake the bread everyone needs from the flour those millers make, up to the Bakery places;
 * 3. orchardists, enough to pick the apples for the food the bread leaves, up to the orchard places;
 * 4. farmers, enough for 1.1 × the grain needed (eaten and ground), up to the farm places;
 * 5. builders, every builder place, while `building` (a site can be worked);
 * 6. woodcutters, every camp place; 7. Tavern keepers, every Tavern place, then smiths, every
 *    smithy place, then miners, every mine place, then quarrymen, every quarry place, then brewers, every Brewery place, then hoppers, every hop farm place, then herders, every pasture place, then fletchers and armourers, every place;
 * 8. farmers again, any farm places still empty; 9. the rest idle.
 * The same realm always gives the same assignment.
 */
export function sortJobs(realm: Realm, building: boolean): Realm {
  // Soldiers and recruits keep out of the jobs (§4, §21): only civilians are sorted.
  const people = civilians(realm);
  let left = people;
  const take = (n: number) => {
    const got = Math.max(0, Math.min(left, n));
    left -= got;
    return got;
  };
  const farmPlaces = places(realm, 'farmer');
  // The orchardists come from a sort at the Content speed, so the mood (which apples move, §7 variety) can't change
  // them from one second to the next; the farmers make up what the real speed gives or lacks.
  const steady = { ...realm, mood: BAND_INFO.content.from };
  const picking = (k: number, b: number) => orchardistsFor(steady, k, b);
  let orchards = 0;
  if (places(realm, 'orchardist') > 0) {
    const k = millersFor(steady, people, picking);
    const b = bakersFor(steady, k);
    orchards = Math.min(picking(k, b), Math.max(0, people - k - b));
  }
  // The millers, bakers and farmers are sized from the work speed of the sort's band, which falls with the mood at once and
  // rises only once the mood is 1 point past an edge, so a mood sitting on one can't change them from one second to the next.
  const sortBand = heldBand(realm.sortBand, realm.mood);
  const sized = { ...realm, mood: BAND_INFO[sortBand].from };
  const miller = take(
    millersFor(sized, people, (k, b) => Math.min(orchards, Math.max(0, people - k - b))),
  );
  const baker = take(bakersFor(sized, miller));
  const orchardist = take(orchards);
  let farmer = take(Math.min(farmersFor(sized, miller, baker, orchardist), farmPlaces));
  const builder = building ? take(places(realm, 'builder')) : 0;
  const woodcutter = take(places(realm, 'woodcutter'));
  const keeper = take(places(realm, 'keeper'));
  const smith = take(places(realm, 'smith'));
  const miner = take(places(realm, 'miner'));
  const quarryman = take(places(realm, 'quarryman'));
  const brewer = take(places(realm, 'brewer'));
  const hopper = take(places(realm, 'hopper'));
  const herder = take(places(realm, 'herder'));
  const fletcher = take(places(realm, 'fletcher'));
  const armourer = take(places(realm, 'armourer'));
  // With a Mill but no Bakery and no miller yet, one spare person grinds the surplus grain into the first
  // flour stock (§3 Milling), so a Bakery petition can open (§8). He takes no one off food: he comes
  // before only the spare farmers, whose grain is surplus anyway.
  const seed = realm.buildings.bakery === 0 && miller === 0 && places(realm, 'miller') > 0;
  const seedMiller = seed ? take(1) : 0;
  farmer = Math.min(farmPlaces, farmer + take(farmPlaces - farmer));
  return {
    ...realm,
    sortBand,
    idle: left,
    jobs: {
      farmer,
      miller: miller + seedMiller,
      baker,
      woodcutter,
      miner,
      quarryman,
      hopper,
      brewer,
      orchardist,
      herder,
      smith,
      keeper,
      builder,
      fletcher,
      armourer,
    },
  };
}

/** Each job's name, one and many (§4). */
export const JOB_WORDS: Record<Job, [string, string]> = {
  farmer: ['farmer', 'farmers'],
  miller: ['miller', 'millers'],
  baker: ['baker', 'bakers'],
  woodcutter: ['woodcutter', 'woodcutters'],
  miner: ['miner', 'miners'],
  quarryman: ['quarryman', 'quarrymen'],
  hopper: ['hopper', 'hoppers'],
  brewer: ['brewer', 'brewers'],
  orchardist: ['orchardist', 'orchardists'],
  herder: ['herder', 'herders'],
  smith: ['smith', 'smiths'],
  keeper: ['Tavern keeper', 'Tavern keepers'],
  builder: ['builder', 'builders'],
  fletcher: ['fletcher', 'fletchers'],
  armourer: ['armourer', 'armourers'],
};

/** The People line (§4): who does what, "6 farmers, 2 woodcutters, 2 idle"; jobs no one has are left out. */
export function peopleLine(realm: Realm): string {
  const parts = JOBS.filter((j) => realm.jobs[j] > 0).map(
    (j) => `${realm.jobs[j]} ${JOB_WORDS[j][realm.jobs[j] === 1 ? 0 : 1]}`,
  );
  if (realm.idle > 0) parts.push(`${realm.idle} idle`);
  return parts.length > 0 ? parts.join(', ') : 'No one';
}

/** Idle people over this share of the population earn a hint on the People tile (§14). */
export const IDLE_HINT_SHARE = 0.1;

/** Jobs whose places the sort sizes by need, not by places (§4 steps 1-3): they can stand empty while people are idle. */
const SIZED_JOBS = ['miller', 'baker', 'orchardist'] as const;

/**
 * Why people are idle (§4), or null when no one is. Usually every work place is filled; but millers, bakers and orchardists are
 * taken on only as the food needs, so their places can stand empty (food), and the builder places stand empty while no site is worked.
 */
function idleCause(realm: Realm): { food: boolean; builders: boolean } | null {
  if (realm.idle <= 0) return null;
  return {
    food: SIZED_JOBS.some((job) => realm.jobs[job] < places(realm, job)),
    builders: realm.jobs.builder < places(realm, 'builder'),
  };
}

/** The Idle row's tooltip (§4, §14): why people are idle, or null when no one is. */
export function idleReason(realm: Realm): string | null {
  const cause = idleCause(realm);
  if (!cause) return null;
  const why = cause.food
    ? 'Mills, Bakeries and orchards take only as many as the food needs. More Wheat farms give them work.'
    : 'No free work places.';
  return cause.builders ? `${why} Builders are taken on when a building site is worked.` : why;
}

/** The People tile's one-line hint (§14): set once idle people pass 10% of the population, else null. */
export function idleHint(realm: Realm): string | null {
  const cause = idleCause(realm);
  if (!cause || realm.idle <= population(realm) * IDLE_HINT_SHARE) return null;
  return cause.food
    ? `${realm.idle} idle: Mills, Bakeries and orchards wait on food. Build more Wheat farms.`
    : `${realm.idle} idle: no free work places. Build more.`;
}

/**
 * The People tile's rows (§14): every job in the order of §4, zeros included, then the idle, so
 * each row keeps its place as people change jobs.
 */
export function jobRows(realm: Realm): { name: string; count: number }[] {
  const counts = [
    ...JOBS.map((j) => realm.jobs[j]),
    soldiers(realm),
    recruits(realm),
    realm.idle,
    sickCount(realm),
  ];
  return JOB_ROW_NAMES.map((name, i) => ({ name, count: counts[i]! }));
}

/** The People tile's row names, in jobRows() order: "Farmers" … "Armourers", "Soldiers", "Recruits", "Idle", "Sick". */
export const JOB_ROW_NAMES: readonly string[] = [
  ...JOBS.map((j) => JOB_WORDS[j][1].charAt(0).toUpperCase() + JOB_WORDS[j][1].slice(1)),
  'Soldiers',
  'Recruits',
  'Idle',
  'Sick',
];

/** Food the realm eats per second, in food units (§3). */
export function foodNeeded(realm: Realm): number {
  return population(realm) * RATES.eats;
}

/**
 * Bread per second the bakers bake over a step of `dt` seconds out of `flour` per second of it
 * (§3), with their output scaled by `fed`: at full output unless the flour that exists
 * (`flour`) or the bread cap limits them. At the cap they bake only what people eat, so no
 * bread is lost over it. Bread is made flour for flour.
 */
function bakeLimit(realm: Realm, dt: number, flour: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).bread - realm.stores.bread) / secs(dt));
  return Math.max(
    0,
    Math.min(power(realm, 'baker') * bakerOutput(realm) * fed, flour, room + breadNeeded(realm)),
  );
}

/**
 * Flour per second the bakers bake into bread over a step of `dt` seconds (§3, §4): at full
 * output while fed, × (1 − s) while starving, never more than the flour in store plus what the millers
 * grind that second, nor more bread than fits under the cap. They take their flour before the Taverns.
 */
export function baking(realm: Realm, dt = 1): number {
  const flour = realm.stores.flour / secs(dt) + grinding(realm, dt);
  return bakeLimit(realm, dt, flour, 1 - shortfall(realm));
}

/** What people eat per second (§3): each good's amount, not its food units. */
export interface Eaten {
  grain: number;
  apples: number;
  bread: number;
}

/**
 * What is eaten per second over a step of `dt` seconds when the bakers bake `baked` bread a second and the
 * orchardists pick `picked` apples a second: bread first, as far as the bread in store plus what is baked lasts the
 * step, then apples, as far as the apples in store plus what is picked last it, and the rest from grain.
 */
function eatenWith(realm: Realm, dt: number, baked: number, picked: number): Eaten {
  const need = foodNeeded(realm);
  // A zero step still eats from a non-empty store first.
  const bread = Math.min(need / FOOD_VALUE.bread, realm.stores.bread / secs(dt) + baked);
  const left = need - bread * FOOD_VALUE.bread;
  const apples = Math.min(left / FOOD_VALUE.apples, realm.stores.apples / secs(dt) + picked);
  return { bread, apples, grain: (left - apples * FOOD_VALUE.apples) / FOOD_VALUE.grain };
}

/**
 * Apples per second the orchardists pick over a step of `dt` seconds when `baked` bread a second is baked (§3 Apple
 * picking): their output scaled by `fed` (the mood work speed; starvation does not slow picking), but only apples that
 * fit under the cap, the same rule as the Mill: at the cap they pick just the apples people eat after the bread, so no apple
 * is lost over it.
 */
function pickLimit(realm: Realm, dt: number, fed: number, baked: number): number {
  // No orchardist, no apples: the common case skips the cap and food lookups on the hot path.
  if (realm.jobs.orchardist === 0) return 0;
  const room = Math.max(0, (storeCaps(realm).apples - realm.stores.apples) / secs(dt));
  const bread = Math.min(breadNeeded(realm), realm.stores.bread / secs(dt) + baked);
  const used = Math.max(0, foodNeeded(realm) - bread * FOOD_VALUE.bread) / FOOD_VALUE.apples;
  return Math.max(
    0,
    Math.min(power(realm, 'orchardist') * RATES.orchardistApples * fed, room + used),
  );
}

/** Apples per second the orchardists pick over a step of `dt` seconds (§3 Apple picking). */
export function picking(realm: Realm, dt = 1): number {
  return pickLimit(realm, dt, workSpeed(realm), baking(realm, dt));
}

/** Taverns whose keeper's place is filled (§7): the only ones that serve anyone. */
export function tavernsAtWork(realm: Realm): number {
  return Math.min(realm.buildings.tavern, realm.jobs.keeper);
}

/** What the Taverns use per second and how many of them are supplied (§7). */
export interface TavernUse {
  flour: number;
  grain: number;
  /** Ale the Taverns serving it use per second. */
  ale: number;
  /** Taverns at work that got their food: serving up to 30 people each. */
  supplied: number;
  /** Of those, the Taverns that also serve ale (§7). */
  alesServed: number;
}

/**
 * How many Taverns at work get flour, how many get grain and how many of those serve ale too (§7), decided from the stores at the
 * start of a second: each takes 0.2 flour from the flour left, else 0.6 grain from the grain
 * left, in whole Taverns, after eating, after the bakers' flour and after the millers' grain; then each supplied Tavern takes 0.25 ale
 * from the ale left, the store plus what the brewers brew (`brewed`). "Left" is
 * that second's worth: the store plus what is made (`ground` flour, the farmers' grain), less what the
 * bakers bake (`baked`) and the people eat.
 */
function tavernSupplyFor(
  realm: Realm,
  ground: number,
  baked: number,
  brewed: number,
  picked: number,
): { flour: number; grain: number; ale: number } {
  const open = tavernsAtWork(realm);
  const eatGrain = eatenWith(realm, 1, baked, picked).grain;
  // The epsilon keeps float noise from leaving a Tavern one hair short of its food.
  const flourLeft = Math.max(0, realm.stores.flour + ground - baked);
  const flour = Math.min(open, Math.floor(flourLeft / TAVERN.flour + 1e-9));
  const grainLeft = Math.max(0, realm.stores.grain + farmed(realm) - ground - eatGrain);
  const grain = Math.min(open - flour, Math.floor(grainLeft / TAVERN.grain + 1e-9));
  const aleLeft = Math.max(0, realm.stores.ale + brewed);
  const ale = Math.min(flour + grain, Math.floor(aleLeft / TAVERN.ale + 1e-9));
  return { flour, grain, ale };
}

/**
 * Decides which Taverns are supplied for the coming second (§7), once a second after the re-sort,
 * like the job sort: every step of the second then uses and serves by this one decision, so a
 * Tavern fed at the start of a second can't drop out mid-second and the result doesn't depend
 * on how the second is split into steps.
 */
export function decideTaverns(realm: Realm): Realm {
  const baked = baking(realm, 1);
  const supply = tavernSupplyFor(
    realm,
    grinding(realm, 1),
    baked,
    brewing(realm, 1),
    pickLimit(realm, 1, workSpeed(realm), baked),
  );
  return { ...realm, tavernSupply: supply };
}

/**
 * What the Taverns use per second and how many are supplied (§7): the decision of the last
 * once-a-second check, kept to the Taverns still at work (people can leave mid-second).
 */
export function taverns(realm: Realm): TavernUse {
  const open = tavernsAtWork(realm);
  const flour = Math.min(open, realm.tavernSupply.flour);
  const grain = Math.min(open - flour, realm.tavernSupply.grain);
  const alesServed = Math.min(flour + grain, realm.tavernSupply.ale);
  return {
    flour: flour * TAVERN.flour,
    grain: grain * TAVERN.grain,
    ale: alesServed * TAVERN.ale,
    supplied: flour + grain,
    alesServed,
  };
}

/** The share of people the Chapels cover, 0 to 1 (§7): 40 each; 0 for an empty realm. */
export function chapelShare(realm: Realm): number {
  const people = population(realm);
  return people > 0 ? Math.min(1, (realm.buildings.chapel * CHAPEL.covers) / people) : 0;
}

/** The share of people served by supplied Taverns, 0 to 1 (§7): up to 30 each; 0 for an empty realm. */
export function tavernShare(realm: Realm): number {
  const people = population(realm);
  return people > 0 ? Math.min(1, (taverns(realm).supplied * TAVERN.serves) / people) : 0;
}

/** The share of people served ale by Taverns, 0 to 1 (§7): up to 30 each, only by supplied Taverns; 0 for an empty realm. */
export function aleShare(realm: Realm): number {
  const people = population(realm);
  return people > 0 ? Math.min(1, (taverns(realm).alesServed * TAVERN.serves) / people) : 0;
}

/**
 * Grain, apples and bread eaten per second over a step of `dt` seconds (§3): bread
 * first, as far as the bread in store and the bread the bakers make lasts the
 * step, then apples the same way, and the rest from grain. Flour is not eaten.
 */
export function eating(realm: Realm, dt = 1): Eaten {
  const baked = baking(realm, dt);
  return eatenWith(realm, dt, baked, pickLimit(realm, dt, workSpeed(realm), baked));
}

/**
 * Starvation shortfall s (§4): while grain and bread are both at 0, the share
 * of food needed (in food units) that production doesn't cover, from 0 (fed)
 * to 1 (nothing made). 0 while any grain or bread is left. The food made is
 * what the farmers grow, with the grain the millers grind and the bakers bake (from the
 * flour in store too) worth 5 instead of 1 as bread. The millers and bakers count at full output:
 * their (1 − s) penalty applies to what they actually make, so s never depends on itself.
 */
export function shortfall(realm: Realm): number {
  if (realm.stores.grain > 0 || realm.stores.bread > 0 || realm.stores.apples > 0) return 0;
  const needed = foodNeeded(realm);
  const grain = farmed(realm);
  const ground = grindLimit(realm, 1, grain, 1);
  const baked = bakeLimit(realm, 1, realm.stores.flour + ground, 1);
  const picked = pickLimit(realm, 1, workSpeed(realm), baked);
  const made =
    (grain - ground) * FOOD_VALUE.grain + baked * FOOD_VALUE.bread + picked * FOOD_VALUE.apples;
  return needed > made ? (needed - made) / needed : 0;
}

/** Ore and wood per second that exist over a step of `dt` seconds: the store plus what is dug and cut (§5). */
function existing(realm: Realm, dt: number): { ore: number; wood: number } {
  const fed = (1 - shortfall(realm)) * workSpeed(realm);
  return {
    ore: realm.stores.ore / secs(dt) + power(realm, 'miner') * RATES.minerOre * fed,
    wood: realm.stores.wood / secs(dt) + power(realm, 'woodcutter') * RATES.woodcutterWood * fed,
  };
}

/**
 * Stone per second the quarrymen dig over a step of `dt` seconds (§3): their output scaled by `fed`
 * (the mood work speed and the starvation penalty), but only stone that fits under the cap, the same rule
 * as the Mill, so at the cap they dig none and no stone is lost over it. Nothing else takes stone out of
 * the store between orders, so there is no consumption to keep up with.
 */
function digLimit(realm: Realm, dt: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).stone - realm.stores.stone) / secs(dt));
  return Math.max(0, Math.min(power(realm, 'quarryman') * RATES.quarrymanStone * fed, room));
}

/** Stone per second the quarrymen dig over a step of `dt` seconds (§3 Quarrying). */
export function digging(realm: Realm, dt = 1): number {
  return digLimit(realm, dt, (1 - shortfall(realm)) * workSpeed(realm));
}

/**
 * Hops per second the hoppers grow over a step of `dt` seconds (§3 Hop growing): their output scaled by
 * `fed`, but only hops that fit under the cap, the same rule as the Mill and the Quarry, so at the cap they
 * grow none and no hops are lost over it. The brewers take their hops out of the store (brewLimit()); the
 * hoppers grow by the room under the cap alone, so at the cap the brewers use the store and the hoppers refill it.
 */
function hopLimit(realm: Realm, dt: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).hops - realm.stores.hops) / secs(dt));
  return Math.max(0, Math.min(power(realm, 'hopper') * RATES.hopperHops * fed, room));
}

/**
 * Horses per second the herders raise over a step of `dt` seconds (§3 Horse raising): their output scaled by
 * `fed`, but only horses that fit under the cap, the same rule as the Mill and the Quarry, so at the cap they
 * raise none and no horse is lost over it. Only cavalry training takes horses out of the store (§21).
 */
function horseLimit(realm: Realm, dt: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).horses - realm.stores.horses) / secs(dt));
  return Math.max(0, Math.min(power(realm, 'herder') * RATES.herderHorses * fed, room));
}

/** Horses per second the herders raise over a step of `dt` seconds (§3 Horse raising). */
export function horseRaising(realm: Realm, dt = 1): number {
  return horseLimit(realm, dt, (1 - shortfall(realm)) * workSpeed(realm));
}

/** Hops per second the hoppers grow over a step of `dt` seconds (§3 Hop growing). */
export function hopGrowing(realm: Realm, dt = 1): number {
  return hopLimit(realm, dt, (1 - shortfall(realm)) * workSpeed(realm));
}

/**
 * Hops per second the brewers brew into ale over a step of `dt` seconds (§3 Brewing), given the `hops` per second
 * the hoppers grow, with their output scaled by `fed` (the mood work speed and the starvation penalty). The
 * brewers work at full output unless something limits them:
 * - the hops: they brew only hops that exist (the store plus what the hoppers grow that second);
 * - the ale cap: ale that would be lost over the cap is not brewed, so at the cap they brew only what the
 *   Taverns at work use (§3 Caps), the same rule as the Mill.
 * Ale is brewed hop for hop, so this is also the ale made.
 */
function brewLimit(realm: Realm, dt: number, hops: number, fed: number): number {
  const room = Math.max(0, (storeCaps(realm).ale - realm.stores.ale) / secs(dt));
  const used = tavernsAtWork(realm) * TAVERN.ale;
  const exist = realm.stores.hops / secs(dt) + hops;
  return Math.max(0, Math.min(power(realm, 'brewer') * RATES.brewerHops * fed, exist, room + used));
}

/** Hops per second the brewers brew into the same ale over a step of `dt` seconds (§3 Brewing). */
export function brewing(realm: Realm, dt = 1): number {
  const fed = (1 - shortfall(realm)) * workSpeed(realm);
  return brewLimit(realm, dt, hopLimit(realm, dt, fed), fed);
}

/**
 * Tools per second the smiths make over a step of `dt` seconds (§3, §5): one per 5 s each,
 * 50% faster with a tool, × (1 − s) while starving and the mood work speed. They can't use more
 * ore or wood than there is (the store plus what is dug and cut that second), so no store goes
 * below 0, and at the tools cap they make only what wears out, so no tool is lost to the cap.
 */
export function smithing(realm: Realm, dt = 1): number {
  const fed = (1 - shortfall(realm)) * workSpeed(realm);
  const { ore, wood } = existing(realm, dt);
  const wear = toolsInUse(realm) / TOOLS.wearSeconds;
  const room = Math.max(0, (storeCaps(realm).tools - realm.stores.tools) / secs(dt)) + wear;
  const made = (power(realm, 'smith') / TOOLS.smithSeconds) * fed;
  return Math.max(0, Math.min(made, ore / TOOLS.smithOre, wood / TOOLS.smithWood, room));
}

/** What the fletchers and armourers make per second, and the wood and ore they use (§21 Making). */
export interface Made {
  goods: Record<Arms, number>;
  wood: number;
  ore: number;
}

/**
 * What fletchers and armourers make per second over a step of `dt` seconds (§21 Making), after the
 * smiths took `smithed` tools' worth of ore and wood. At each step all the makers of a building work
 * on the one good of theirs with the smallest stock (a tie goes to the first in the table), skipping
 * a good whose store is full or whose inputs are out. Like the smith they use only ore and wood that
 * exist (the store plus what is dug and cut that second, less the smiths' share, then the
 * fletchers' for the armourers) and stop at the cap, so no store goes below 0 or loses goods.
 */
export function making(realm: Realm, dt = 1, smithed = smithing(realm, dt)): Made {
  const fed = (1 - shortfall(realm)) * workSpeed(realm);
  const have = existing(realm, dt);
  let wood = have.wood - smithed * TOOLS.smithWood;
  let ore = have.ore - smithed * TOOLS.smithOre;
  const caps = storeCaps(realm);
  const goods = Object.fromEntries(ARMS.map((g) => [g, 0])) as Record<Arms, number>;
  let usedWood = 0;
  let usedOre = 0;
  for (const job of ['fletcher', 'armourer'] as const) {
    const crew = power(realm, job);
    if (!(crew > 0)) continue;
    // The open good with the smallest stock: the first of a tie wins.
    let pick: Arms | null = null;
    for (const g of MAKES[job] as readonly Arms[]) {
      const r = RECIPES[g];
      const open =
        realm.stores[g] < caps[g] && (r.wood === 0 || wood > 0) && (r.ore === 0 || ore > 0);
      if (open && (pick === null || realm.stores[g] < realm.stores[pick])) pick = g;
    }
    if (pick === null) continue;
    const r = RECIPES[pick];
    const room = (caps[pick] - realm.stores[pick]) / secs(dt);
    const rate = Math.max(
      0,
      Math.min(
        (crew / r.seconds) * fed,
        r.wood > 0 ? wood / r.wood : Infinity,
        r.ore > 0 ? ore / r.ore : Infinity,
        room,
      ),
    );
    goods[pick] += rate;
    wood -= rate * r.wood;
    ore -= rate * r.ore;
    usedWood += rate * r.wood;
    usedOre += rate * r.ore;
  }
  return { goods, wood: usedWood, ore: usedOre };
}

/**
 * Net change per second of every store over a step of `dt` seconds (§3, §4, §5, §21):
 * people eat bread first, then grain; every job works at the mood work speed
 * (§7), 50% faster with a tool; wood, ore, stone, hops, ale, horses, tools and the millers' and bakers' work also
 * shrink by (1 − s) while starving, farming does not. Millers turn grain into
 * flour grain for grain and bakers turn flour into bread flour for flour; brewers turn hops into ale hop for hop; smiths turn 1 ore and 1 wood into a tool; fletchers and armourers
 * make weapons from wood and ore (making()); tools in use wear. The
 * Taverns at work take their flour or grain after the people have eaten (§7). Gold has no income yet (§21).
 */
export function rates(realm: Realm, dt = 1): Record<Resource, number> {
  const work = workSpeed(realm);
  const fed = (1 - shortfall(realm)) * work;
  const ground = grinding(realm, dt);
  const baked = baking(realm, dt);
  const picked = pickLimit(realm, dt, work, baked);
  const eaten = eatenWith(realm, dt, baked, picked);
  const tavern = taverns(realm);
  const smithed = smithing(realm, dt);
  const made = making(realm, dt, smithed);
  const hopped = hopLimit(realm, dt, fed);
  const brewed = brewLimit(realm, dt, hopped, fed);
  return {
    grain: farmed(realm) - eaten.grain - ground - tavern.grain,
    flour: ground - baked - tavern.flour,
    bread: baked - eaten.bread,
    apples: picked - eaten.apples,
    horses: horseLimit(realm, dt, fed),
    wood:
      power(realm, 'woodcutter') * RATES.woodcutterWood * fed -
      smithed * TOOLS.smithWood -
      made.wood,
    ore: power(realm, 'miner') * RATES.minerOre * fed - smithed * TOOLS.smithOre - made.ore,
    stone: digLimit(realm, dt, fed),
    hops: hopped - brewed,
    ale: brewed - tavern.ale,
    tools: smithed - toolsInUse(realm) / TOOLS.wearSeconds,
    gold: realm.buildings.market * MARKET.gold,
    ...made.goods,
  };
}

/** Jobs that leave before the soldiers do (§4 Who leaves first), in that order. */
const LEAVE_BEFORE_SOLDIERS = [
  'fletcher',
  'armourer',
  'miner',
  'quarryman',
  'hopper',
  'brewer',
  'herder',
  'smith',
  'keeper',
  'woodcutter',
  'builder',
  'baker',
  'miller',
  'orchardist',
] as const satisfies readonly Job[];

/**
 * Takes one civilian for a recruit (§21): an idle person, or else one from the job that leaves
 * first (§4). Null when no civilian is left.
 */
export function takeCivilian(realm: Realm): Realm | null {
  if (realm.idle > 0) return { ...realm, idle: realm.idle - 1 };
  const job = [...LEAVE_BEFORE_SOLDIERS, 'farmer' as const].find((j) => realm.jobs[j] > 0);
  return job ? { ...realm, jobs: { ...realm.jobs, [job]: realm.jobs[job] - 1 } } : null;
}

/**
 * Removes recruit `index` from the training queue and puts the weapons ordered for it back in the
 * store, up to the caps (§21). The person is not placed: the caller sends them idle or away.
 */
export function dropRecruit(realm: Realm, index: number): Realm {
  const recruit = realm.training[index];
  if (!recruit) return realm;
  const stores = { ...realm.stores };
  const needs = UNIT_INFO[recruit.unit].needs;
  for (const k of RESOURCES) if (needs[k]) stores[k] = addStore(realm, k, needs[k]);
  return { ...realm, stores, training: realm.training.filter((_, i) => i !== index) };
}

/**
 * Removes one person who leaves (§4 Starvation): the sick first (§12), then idle people, then recruits (the newest first,
 * their weapons back in the store), fletchers, armourers, miners, quarrymen, hoppers, brewers, herders, smiths, Tavern keepers,
 * woodcutters, builders, bakers, millers, soldiers (the type a desertion would pick, §21) and farmers, so
 * farmers stay longest.
 */
export function loseOne(realm: Realm): Realm {
  const plague = realm.timed.find((t) => t.kind === 'plague');
  if (plague)
    return {
      ...realm,
      timed:
        plague.amount > 1
          ? realm.timed.map((t) => (t === plague ? { ...t, amount: t.amount - 1 } : t))
          : realm.timed.filter((t) => t !== plague),
    };
  if (realm.idle > 0) return { ...realm, idle: realm.idle - 1 };
  if (realm.training.length > 0) return dropRecruit(realm, realm.training.length - 1);
  for (const job of LEAVE_BEFORE_SOLDIERS) {
    if (realm.jobs[job] > 0)
      return { ...realm, jobs: { ...realm.jobs, [job]: realm.jobs[job] - 1 } };
  }
  const unit = leavingUnit(realm.army);
  if (unit) return { ...realm, army: { ...realm.army, [unit]: realm.army[unit] - 1 } };
  if (realm.jobs.farmer > 0)
    return { ...realm, jobs: { ...realm.jobs, farmer: realm.jobs.farmer - 1 } };
  return realm;
}
