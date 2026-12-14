# Realmfall — Design

Status: draft, rewritten for the new game (#101). **Every number below is a
starting value and untested** until the balance runner (§18) checks it. The
systems of the previous game that aren't part of this one are kept word for
word in §20 *Parked*.

## 1. Vision

A text-first idle village game. You are the lord of the land. You place
nothing: you give commands and your people carry them out. They pick their own
jobs and build their own Houses, Wheat farms and Woodcutter's camps when they need
them. For anything more they petition you, and every answer has a price.

### Pillars

1. **You rule, they build.** The lord never places a building or moves a
   worker. Every decision is a Grant, a Refuse or a Command (§8, §9).
2. **Every yes has a cost, every no has a price.** Granting takes wood and
   workers from something else; refusing or ignoring costs mood (§7). Granting
   everything is not safe.
3. **People speak for themselves.** A petition always starts from a real
   shortage and shows how many people back it ("14 of 32").
4. **Time away is gentle.** While you're away the village keeps working and
   what needs your answer waits; only disasters still strike, at their default
   answer and never the last person (§11, §12).
5. **The story writes itself.** The Chronicle turns the simulation into a
   history of your realm (§13).
6. **Text first, picture second.** The pixel village is a picture of the
   realm, not a control; every decision is made in the panels (§14).

## 2. Core loop

```
people ─► pick jobs ─► grain / flour / bread / apples / wood / ore / stone / hops / ale / horses / tools
   ▲                                   │
   │                                   ▼
   │        people build basic needs (House, Wheat farm, Woodcutter's camp)
   │                                   │
   │               shortage ─► petition ─► Grant / Refuse / ignore
   │                                   │
   └──── mood (growth, work speed) ◄───┘   Commands: order anything
```

Grow → a shortage appears → people petition → you answer → mood and the
village change → the next shortage. A realm with no people has fallen; that
is the only way to lose (§4).

## 3. Goods

| Good | Produced by | Used by |
|---|---|---|
| Grain | Farmers (1.5/s each) | Eating, millers, Taverns |
| Flour | Millers (1.5 grain → 1.5 flour per s each) | Bakers, Taverns |
| Bread | Bakers (1 flour → 1 bread per s each) | Eating |
| Apples | Orchardists (1/s each) | Eating (worth 2 food) |
| Wood | Woodcutters (0.8/s each) | Every building, smiths |
| Ore | Miners (0.4/s each) | Blacksmith, Storehouse levels 2+, smiths |
| Stone | Quarrymen (0.4/s each) | The Wall (§5, §22) |
| Hops | Hoppers (0.5/s each) | Brewers (§5 *Roster*) |
| Ale | Brewers (1 hop → 1 ale per s, 0.5/s each) | Taverns (0.25/s each while serving it, §7) |
| Horses | Herders (0.1/s each) | Cavalry (§21 *Units*) |
| Tools | Smiths (1 per 5 s each, from 1 ore and 1 wood) | Workers (§5 *Tools*) |
| Gold | Markets (1/s each, §5); plunder and conquest (§23) | Tribute (§23), soldiers' upkeep (§21) |
| Spears, bows, crossbows, halberds, swords, shields, armour | Fletchers and armourers (§21 *Making*) | Training and equipping soldiers (§21) |

Gold is a good like the others, capped by the Storehouse (§5). It comes from the Markets, which bring in 1 gold a second each as tax from trade (§5), and from plundering and conquering rivals (§23); it pays soldiers' upkeep (§21) and tribute (§23). A realm with no Market has no income of its own and, until one stands, no upkeep to pay (§21). This replaces the earlier rule that the realm has no gold and no tax. The weapon goods are made from wood and ore; they are goods made in Military buildings, not buildings.

- **Eating:** every person eats 0.5 food per second. Grain is worth 1 food,
  apples 2 and bread 5, so a person eats 0.5 grain/s, 0.25 apples/s or 0.1 bread/s. People eat **bread first, then
  apples, then grain**, the best food first: bread as far as the bread in store plus what the bakers bake that second lasts,
  then apples as far as the apples in store plus what the orchardists pick that second last, and the rest from grain. A step
  of part of a second eats the same way from what each store holds for that step (a store with 0.05 bread left gives 0.05
  in a quarter second, and the apples and then the grain make up the rest), so splitting a second into steps changes
  nothing. Flour is not eaten raw: it is food only once a baker has made bread of it. Hops and ale are not food.
- **Apple picking:** an orchardist picks 1 apple a second, at the mood work speed (§7), a tool making it 50% more (§5 *Tools*).
  Apples are a raw food: with a place filled an orchardist is worth 2 food a second, against 1.5 for a farmer, so
  one Apple orchard (2 orchardists) feeds 8 people and a Wheat farm (3 farmers) 9. Orchardists pick only apples that fit under the cap, the same rule as the Mill:
  with apples at their cap they pick just the apples people eat after the bread, so no apple is lost over it. Starvation
  does not slow picking, like farming (§4), so it can't feed on itself. A drought (§12) cuts farmers' grain only: apples are
  not touched, so an orchard is a hedge against it. A flood ruins grain only. The sort keeps only as many orchardists as the
  food needs (§4 *Jobs*), so apples are picked as they are eaten and the store stays near 0 unless the first second or a
  Storehouse upgrade leaves a surplus.
- **Milling:** a miller grinds up to 1.5 grain a second into the same amount of
  flour, at the mood work speed (§7). Millers take their grain before people eat
  grain, and the bakers bake the flour as it is made. A mill grinds only grain that
  exists (the store plus what farmers grow that second) and only flour that
  fits under the cap: with flour at its cap the millers grind just the flour
  the bakers bake and the Taverns at work use, so no grain is ground into flour that
  would be lost. With no Bakery standing the cap is 30 flour, the first stock a Bakery petition waits for (§8; the Flour box reads "Needs Bakery" while it is held there, §14), and
  the millers grind only **surplus** grain for it: the grain in store above half the grain cap (150 at Storehouse
  level 0). A realm that needs its grain for people grinds none, so a Mill never sinks food into flour no one can eat
  and costs the early realm no growth.
- **Baking:** a baker bakes up to 1 flour a second into the same amount of
  bread, at the mood work speed (§7). Bakers take their flour before the Taverns
  do. A Bakery bakes only flour that exists (the store plus what the millers grind that
  second) and only bread that fits under the cap, the same rule as the Mill: with bread
  at its cap the bakers bake just the bread people eat, so no bread is lost. Bread is
  worth 5 food, so a grain ground and baked feeds as much as five eaten raw: one Bakery (1 baker, 1 bread a second) feeds 10 people, and
  one Mill (2 millers, 3 flour a second) keeps three Bakeries in flour, enough for 30.
- **Hop growing:** a hopper grows 0.5 hops a second, at the mood work speed (§7), like a quarryman with stone. Hops are a raw good: only the Brewery's brewers take them out of the store (*Brewing*), so with no brewer they pile up to their cap. Hoppers grow only hops that fit under the cap, the same rule as the Mill and the Quarry: with hops at their cap they grow none, so no hops are lost over it. They grow by the room under the cap alone, so a brewer at work at the cap uses the store and the hoppers refill it (the store sits within half a hop of its cap). A drought (§12) cuts farmers' grain only; hops are not food and are not touched.
- **Brewing:** a brewer brews up to 0.5 hops a second into the same amount of ale, at the mood work speed (§7), like a miller with grain. A Brewery brews only hops that exist (the store plus what the hoppers grow that second) and only ale that fits under the cap, the same rule as the Mill: with ale at its cap the brewers brew just the ale the Taverns at work use (0.25 a second each while serving it, §7), so no ale is lost and no hop is wasted. A brewer's work shrinks by (1 − s) while starving (§4), like every job but farming. With 1 brewer place a Brewery makes 0.5 ale a second, enough for 2 Taverns (60 people); one hopper grows the hops of one brewer, so a Hop farm (2 hoppers) feeds 2 Breweries. A tool speeds a brewer up by 50% like the other workers (§5 *Tools*). Ale is the realm's only luxury: nothing eats it and no job needs it.
- **Horse raising:** a herder raises 0.1 horses a second (a horse every 10 s), at the mood work speed (§7), like a hopper with hops. Horses are a raw good with their own Storehouse cap, the cap of ore at every level (§5): only cavalry training takes them out of the store, one for each cavalry ordered (§21 *Training*), so with no cavalry ordered they pile up to the cap. Herders raise only horses that fit under the cap, the same rule as the Mill and the Quarry: with horses at their cap they raise none, so no horse is lost over it. A herder's work shrinks by (1 − s) while starving (§4), like every job but farming. A Horse pasture (2 herders) raises 0.2 horses a second, 12 a minute. A tool speeds a herder up by 50% like the other workers (§5 *Tools*). Horses are not food and are not touched by a drought (§12).
- **Quarrying:** a quarryman digs 0.4 stone a second, at the mood work speed (§7), like a miner with ore. Stone is used only by the Wall, so nothing takes it out of the store between orders. Quarrymen dig only stone that fits under the cap, the same rule as the Mill: with stone at its cap they dig none, so no stone is lost over it.
- **Caps:** every good has a cap set by the Storehouse level (§5). A store
  stops filling at its cap and anything over it is lost, whatever the source
  (work, events, time away, a refund). A cost larger than the cap can't be
  paid until the Storehouse is raised.
- Stores are whole numbers on screen and fractions in the simulation.

### Starting state

| | |
|---|---|
| Stores | 100 grain, 0 flour, 0 bread, 0 apples, 60 wood, 0 ore, 0 stone, 0 hops, 0 ale, 0 horses, 0 tools, 0 gold, no weapons |
| People | 10 |
| Buildings | 3 Houses, 2 Wheat farms, 1 Woodcutter's camp; Storehouse level 0 |
| Housing | 15 |
| Store caps | 300 grain, 150 flour, 150 bread, 200 wood, 100 ore, 150 stone, 30 tools, 100 gold, 100 hops, 100 ale, 100 apples, 100 horses and 100 of each weapon good (Storehouse level 0) |
| Mood | 60 (Content) |
| Realm | Hearthmoor |

The opening is fed with room to spare: food first needs 4 farmers (6 grain/s against 5 eaten), and the two spare farm places take two more (§4 *Jobs*).

## 4. People

Population is everyone in the realm: civilians, soldiers, recruits in training (§21) and the sick (§12). The lord never assigns anyone.

### Jobs and workplaces

Each workplace has a fixed number of worker places (Barracks have none: they train recruits, §21), and output comes only from
filled places (§5). Builders are the one job without a building: there are
2 + ⌊population / 10⌋ builder places, filled only while a building site is
being worked (§6).

Once a second people re-sort into places in this order, food first. Each step
takes from the people the earlier steps left over:

1. **Millers:** mill places, up to the number needed to make the flour the bakers and the Taverns use (⌈(bread for everyone, up to what the Bakery places can bake, + Tavern flour) ÷ miller output⌉; bread for everyone is population ÷ 10 a second). Every Tavern standing counts for its 0.2 flour/s, whether or not its keeper's place is filled yet (keepers are sorted after the millers, so the sort cannot depend on its own result). With a Mill but no Bakery and no miller yet, one **seed miller** is sorted from the people left over after the woodcutters, keepers, smiths, miners, fletchers and armourers, before the spare farmers (§3 *Milling*): he takes no one off food, since only surplus grain is ground for the first flour stock, and the Bakery petition (§8) can open. No store is read. Only as many millers m are taken as the farmers can feed: the largest m up to that number such that m × miller grain ≤ min(farmers needed for m millers, farm places, population − m − bakers) × farmer output, so a Mill never takes the people who would grow its grain (flour baked into bread is worth 5 food, so millers are always worth it while farmers can feed them). With no Bakery the flour is no food, so then the farmers needed for everyone's grain must fit as well. No food store is read, so the sort doesn't change as grain, flour and bread fill and empty; only whole tools in store (which change output, §5) move it.
2. **Bakers:** enough to bake the bread everyone needs from the flour those millers make (or all that flour, if it is less), up to the Bakery places (1 per Bakery).
3. **Orchardists:** enough to pick the apples for the food the bread leaves: ⌈(food needed − 5 × bread baked) ÷ 2 ÷ orchardist output⌉, up to the orchard places (2 per Apple orchard), and never more than the people left. They come before the farmers, so the farmers grow only the rest (apples are worth 2 food each, and an orchardist's output counts without a tool, since tools go to the farmers first, §5). No store is read. The orchardists come from a sort run at the Content work speed (1.0), not the mood's: the millers, the bakers, the bread they leave and the picking are all counted at that speed (a strike still slows them). Apples lift the mood (§7 variety), so sizing any of these from the mood's own speed would let a mood on a band edge change the millers and bakers, then the bread, then the orchardists, from one second to the next (4, then 1, then 4). The real millers and bakers are sized from the speed of the held band (*The band the sort uses*, below), and the farmers make up what it gives or lacks; the orchardists change only when the people, the buildings or the whole tools in store change.
4. **Farmers:** enough to grow 1.1 × the grain needed this second (grain eaten
   after bread and apples, grain the millers grind into flour that is used, grain the Taverns use), up to the
   farm places. Millers are taken only as many as these farmers can feed, as before, now counting the apples picked.
5. **Builders:** builder places, while a site is being worked or any site in the queue can start (its cost is in store, §6).
6. **Woodcutters:** every camp place.
7. **Tavern keepers, then smiths, then miners, then quarrymen, then brewers, then hoppers, then herders, then fletchers, then armourers:** every place. Brewers come before the hoppers, like smiths before miners: with two spare people, one brews and one grows hops (0.5 hops a second each, so the pair keeps one Brewery going), instead of two hoppers piling hops no one brews. Herders come after the hoppers, so the horses, which only cavalry uses (§21), are raised only by people who would otherwise do nothing.
8. **Farmers again:** any farm places still empty.
9. Anyone left over is **idle**: they eat and do nothing.

**The band the sort uses.** The millers, bakers and farmers are sized from the work speed of a band (§7) that the sort holds, not from the mood's band of this second. The held band follows a falling mood at once: the moment the mood is under the edge of the band held, the sort drops to the mood's band. It follows a rising mood only once the mood is 1 point past the edge: held Content, the mood must reach 81 to move to Joyful; held Unhappy, 51 to move to Content; held Angry, 26 to move to Unhappy. A mood that sits on an edge (50, 80 or 25: it drifts 0.5 a second toward its target, §7, so a target near an edge has it cross back and forth) therefore changes no crew from one second to the next: before this, the work speed jumped by 10 to 18% across the edge and the farmers sized from it jumped with it (12 farmers, then 11 at a mood of 50.2, then 12 at 49.7, with nothing else changed). The held band is part of the saved realm (`sortBand`, SAVE_VERSION 31) and a new realm starts in the band of its mood. The real output of every worker still uses the mood's own band; only the sizing is held. The hold is one-sided on purpose: the held band is never faster than the mood's own band, so a crew is never sized for more work than the people really do, and food is never short because of it; the cost is that for at most 1 point of rising mood a crew is sized for the slower speed, a few more farmers than strictly needed. The sort stays a pure function of the realm: the same realm, including its held band, always gives the same assignment. The orchardists keep their own steady sizing at the Content speed (step 3), which no mood change moves at all.

Only **civilians** are sorted: everyone except soldiers, recruits (§21) and the sick (§12). Soldiers, recruits and the sick keep out of the jobs (the sort rebuilds the jobs from the civilians each second), but they are part of the population: they eat, need housing and count for mood, petitions and the Mill's and the Bakery's reach. Builder places (2 + ⌊population / 10⌋) count them too. The sick do no work until the plague that made them sick ends, and then they are idle civilians again.

"Output" here includes tools and the mood work factor (§7). The same seed and
the same decisions always give the same assignment. The People tile shows who
does what, one row per job, then soldiers, recruits, the idle and the sick (6 farmers, 2 woodcutters, 2 idle at the start; §14).

**Why people are idle.** Two things leave people idle. Usually every work place is filled ("No free work places."); the fix is more work places: Wheat farms, camps, mines and the other workplaces of §5. But millers, bakers and orchardists are taken on only as many as the food needs (steps 1-3 above), so their places can stand empty while people are idle; the reason is then "Mills, Bakeries and orchards take only as many as the food needs. More Wheat farms give them work." The builder places also stay empty while no site is worked; the Idle row's tooltip then adds that builders are taken on when a building site is worked. Once idle people are over 10% of the population, the People tile shows a one-line hint (§14).

### Growth

+1 person every 4 s × the mood band's growth factor (§7) while grain plus
bread plus apples is over 5 and population is under housing. Flour does not count: it is not food.

### Starvation

As before, measured against grain, bread and apples.

- **Shortfall:** while grain, bread and apples are all at 0, shortfall s = (food
  needed − food made) ÷ food needed, per second, in food units (§3). If
  production covers eating, s = 0. Food made counts the bread the bakers can
  bake from the flour in store and the flour the millers can make from the farmers' grain (worth 5 food a
  bread) at their full output; the (1 − s) penalty below applies to the flour and bread they actually
  make, so s never depends on itself. The apples the orchardists pick count at 2 food each, at their full output (picking is not
  slowed by s). Flour no baker bakes counts for nothing.
- **People leave:** hunger builds at s per second; each 4 points of hunger,
  one person leaves. Hunger resets to 0 once grain, bread or apples are above 0.
- **Who leaves first:** the sick (§12), then idle people, then recruits (the newest first; their weapons go back to the store, §21), fletchers, armourers, miners, quarrymen, hoppers, brewers, herders, smiths, Tavern keepers, woodcutters, builders, bakers, millers, orchardists, soldiers (chosen as in desertion, §21) and farmers, in that order, so farmers stay longest.
- **Penalty:** while s > 0 every job except farming (millers and bakers included) works at (1 − s), and the
  realm does not grow. Farming is not reduced, so starvation can't feed on
  itself.

### Fallen realm

A realm with no one left has fallen, and the run is over.

- **When:** the population is 0.
- **The realm stands still:** from the moment it falls, time stops for it:
  no growth, events, petitions or time away. It takes no more player actions
  and nothing can bring it back.
- **Chronicle:** one line, "Hearthmoor has fallen: everyone has left." (kind
  Realm, §13), written once. Reloads, offline catch-up and a background tab
  coming back never write it again, and a realm that had already fallen gets
  no "Away" line. A realm can't fall while away: no one leaves from hunger or mood while you're away, and a disaster never takes the last person, away or not (§11, §12).
- **Notice:** from the first frame the realm is fallen (also right after a
  load or offline catch-up), a notice under the stores bar says "Hearthmoor
  has fallen." with a **Start a new realm** button (§11). Petitions,
  Buildings, the build queue and Goals are locked and dimmed (their text turns to the muted colour; never an opacity, which would take it under 4.5:1, §14); People and the
  Chronicle stay readable.

## 5. Buildings

**Build more** of a building: every one costs the same and takes the same
build work as the first, however many stand. **Upgrade** (the Storehouse and
the Wall): each level costs more and does more.

| Building | Category | Cost | Build work | Needs | Worker places | Gives |
|---|---|---|---|---|---|---|
| House | Civil | 25 wood | 20 | — | — | +5 housing |
| Tavern | Civil | 70 wood | 50 | — | 1 keeper | Mood for up to 30 people (§7) |
| Chapel | Civil | 80 wood | 60 | — | — | Mood for up to 40 people (§7); halves a plague (§12 *Disasters*) |
| Market | Civil | 100 wood | 60 | — | — | Brings in gold as tax from trade: 1 gold/s each, 8 a year (§3); soldiers draw upkeep once one stands (§21) |
| Well | Civil | 50 wood | 30 | — | — | Takes 1 off a fire's toll; halves a plague and a drought (§12 *Disasters*) |
| Storehouse level n | Civil | see below | 30 × 2ⁿ⁻¹ | Level n − 1; a Mine from level 2 | — | Bigger caps |
| Woodcutter's camp | Industrial | 20 wood | 15 | — | 2 woodcutters | Wood |
| Mill | Industrial | 60 wood | 40 | — | 2 millers | Flour; each Mill makes enough for 30 people's bread |
| Bakery | Industrial | 60 wood | 40 | A Mill | 1 baker | Bread, the best food: 1 flour → 1 bread a second, worth 5 food; each Bakery feeds 10 people |
| Mine | Industrial | 80 wood | 60 | — | 3 miners | Ore |
| Blacksmith | Industrial | 60 wood, 20 ore | 60 | A Mine | 1 smith | Tools |
| Quarry | Industrial | 60 wood | 50 | — | 3 quarrymen | Stone, for the Wall: 0.4 stone/s each, 1.2 a second for a Quarry |
| Brewery | Industrial | 60 wood | 40 | A Hop farm | 1 brewer | Ale, which Taverns serve for more mood: 1 hop → 1 ale a second at most, 0.5 a second each; each Brewery keeps 2 Taverns in ale |
| Wheat farm | Agriculture | 30 wood | 20 | — | 3 farmers | Grain |
| Apple orchard | Agriculture | 30 wood | 20 | — | 2 orchardists | Apples, a second food worth 2: 1 apple/s each, 2 a second for an Apple orchard, which feeds 8 people |
| Hop farm | Agriculture | 30 wood | 20 | — | 2 hoppers | Hops, for the Brewery: 0.5 hops/s each, 1 a second for a Hop farm |
| Horse pasture | Agriculture | 30 wood | 20 | — | 2 herders | Horses, for cavalry: 0.1 horses/s each, 0.2 a second for a Horse pasture |
| Barracks | Military | 80 wood, 20 ore | 60 | A Mine | — | Trains soldiers, one recruit at a time each (§21) |
| Fletcher | Military | 60 wood | 40 | — | 1 fletcher | Bows and crossbows (§21) |
| Armory | Military | 80 wood, 30 ore | 60 | A Blacksmith | 2 armourers | Spears, halberds, swords, shields and armour (§21) |
| Stable | Military | 70 wood | 50 | A Barracks | — | Lets the Barracks train cavalry, from a horse and a sword (§21) |
| Wall level n | Military | 50 × 2ⁿ⁻¹ wood, 30 × 2ⁿ⁻¹ stone | 50 × 2ⁿ⁻¹ | Level n − 1; a Barracks; a Quarry; at most level 5 | — | +20% defence per level against invasions (§22) |

Every building has **exactly one category**: Civil, Industrial, Agriculture or Military. Every list of buildings groups them by category in that order, and within a category in the order of the table above: the Buildings tile under a tab per category (§14), and the Petitions tile with the category in each card's title (§8, §14). The Wheat farm was the Farm; it is saved as `wheatFarm` (SAVE_VERSION 18). The Bakery adds a bread store, a baker job and a `bakery` building to the save (SAVE_VERSION 19). The Well adds a `well` building, and the disasters add card ids and a `timed` list (§12), at SAVE_VERSION 21; the factions add a `factions` record and each petition's `waited` count (§8), at SAVE_VERSION 22. The Chapel adds a `chapel` building and the faithful faction to the `factions` record, at SAVE_VERSION 23. The Market adds a `market` building, at SAVE_VERSION 24. The Quarry adds a stone store, a quarryman job and a `quarry` building, at SAVE_VERSION 25. The Hop farm adds a hops store, a hopper job and a `hopFarm` building, at SAVE_VERSION 26. The Brewery adds an ale store, a brewer job, a `brewery` building and the ale count of the Tavern supply, at SAVE_VERSION 27. The Apple orchard adds an apples store, an orchardist job and an `orchard` building, and the food noted for the last second (`foodBefore`) counts apples too, at SAVE_VERSION 28. The Horse pasture adds a horses store, a herder job and a `horsePasture` building, at SAVE_VERSION 29. The Stable adds a `stable` building, at SAVE_VERSION 30. The job sort's held band adds `sortBand` to the save, at SAVE_VERSION 31. A save of an older version starts a new game.

### Roster

The full set of buildings, built and planned. A **planned** building is not in the game yet: each gets its own ticket, which fills in its cost, build work and numbers in the table above before it is built. Only the built ones are in the table above.

| Category | Building | Status | Purpose |
|---|---|---|---|
| Civil | House | Built | Housing |
| Civil | Tavern | Built | Mood from food (§7) |
| Civil | Well | Built | "Fire toll -N, halves plague and drought", N the Wells standing (§12); with none, "No Well: fires take their full toll" |
| Civil | Storehouse | Built | Bigger caps |
| Civil | Chapel | Built | Mood for up to 40 people, with its own petitions (§7, §8); halves a plague (§12) |
| Civil | Market | Built | Brings in gold as tax from trade (1 gold/s each); gold is a good capped by the Storehouse and pays army upkeep (§21) |
| Industrial | Woodcutter's camp | Built | Wood |
| Industrial | Mill | Built | Flour |
| Industrial | Bakery | Built | Bakers turn flour into bread, the best food |
| Industrial | Mine | Built | Ore |
| Industrial | Blacksmith | Built | Tools |
| Industrial | Quarry | Built | Quarrymen dig stone, which the Wall is built of |
| Industrial | Brewery | Built | Brewers turn hops into ale, which Taverns serve for more mood |
| Agriculture | Wheat farm | Built | Grain (the Farm, renamed) |
| Agriculture | Hop farm | Built | Hoppers grow hops, which the Brewery brews into ale |
| Agriculture | Apple orchard | Built | Orchardists pick apples, a second food; eating more than one kind lifts mood |
| Agriculture | Horse pasture | Built | Herders raise horses, which cavalry needs (§21) |
| Military | Barracks | Built | Trains soldiers (§21) |
| Military | Fletcher | Built | Bows and crossbows (§21) |
| Military | Armory | Built | Spears, halberds, swords, shields and armour (§21) |
| Military | Stable | Built | Lets the Barracks train cavalry from a horse and a sword (§21) |
| Military | Wall | Built | Defence against invasions (§22) |

- **Processing buildings** (Mill, Bakery, Brewery) are Industrial; Agriculture only grows raw goods.
- **Weapons and armour** are goods made in Military buildings, not buildings (§21).
- **Army hooks** left for the planned buildings: none. The Horse pasture and the Stable are built, so cavalry needs a horse and a sword in store and a Stable standing (§21 *Units*, *Training*). The Market's hook, `upkeepCharged()`, is turned on (§21 *Upkeep and desertion*), and the Quarry's is too: the Wall costs stone (§22 *The Wall*).
House, Wheat farm and Woodcutter's camp are the **basic buildings**: people start
them on their own (§6). Every other building comes from a granted petition (§8) or a command (§9); a command can also order a basic building. The Chapel has no worker places and uses no goods: it comes from its petition (§8) or a command. The Market has no worker places and uses no goods either. The Well, Market, Quarry, Apple orchard, Hop farm, Horse pasture, Barracks, Fletcher, Armory, Stable and Wall are commands only: nobody petitions for them (§12, §21, §22); stone is wanted only by the Wall, which is itself a command, and nobody wants hops until a Brewery could brew them, so the Hop farm is a command too: the Brewery's petition (§8) opens only once a Hop farm stands and its hops have piled up. The Brewery comes from that petition or a command, and a command needs a Hop farm first. The Wall needs a Quarry as well as a Barracks, since nothing else digs stone. The Stable needs a Barracks, and has no worker places and uses no goods.

A building whose requirement is later lost keeps working. Buildings can be
**destroyed**: burned by an invasion (§22) or a fire, or lost in a mine collapse (§12). A destroyed
building is removed from the realm and can be built again like any other, at the same cost; its
workers go back to the idle and are sorted into other places at the next re-sort (§4). The Storehouse and
the Wall are never destroyed.

**Housing** is 5 per House plus 10 for each rival conquered (§23, "land").

### Storehouse

The realm has one Storehouse, raised level by level. Each level raises the cap
on every good.

| Level | Grain | Flour | Bread | Wood | Ore | Stone | Hops | Ale | Tools | Cost |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 (start) | 300 | 150 | 150 | 200 | 100 | 150 | 100 | 100 | 30 | — |
| 1 | 800 | 400 | 400 | 500 | 250 | 400 | 250 | 250 | 75 | 120 wood |
| 2 | 2,000 | 1,000 | 1,000 | 1,500 | 600 | 1,000 | 600 | 600 | 180 | 360 wood, 40 ore |
| 3 | 5,000 | 2,500 | 2,500 | 4,000 | 1,500 | 2,500 | 1,500 | 1,500 | 450 | 1,080 wood, 120 ore |

Stone has the same cap as flour and bread at every level, so Wall level 5 (480 stone) fits under Storehouse level 2, and level 4 (240) under level 1.

Gold, hops, ale, apples, horses and each weapon good (spears, bows, crossbows, halberds, swords, shields, armour) have the same cap as Ore at every level.

Each level past 3 multiplies the previous level's caps and cost by 3, so a
level's cost always fits under the caps of the level below. The new caps apply
when the level is built.

### Tools

- Tools sit in the tools store. Each whole tool equips one worker, handed out
  in the sort order of §4 *Jobs* (millers, bakers and farmers first); idle people
  get none.
- A worker with a tool works **+50%** faster: farmers, woodcutters, millers, bakers,
  miners, quarrymen, hoppers, brewers, orchardists, herders, smiths and builders. Tavern keepers get no tool: a Tavern's service
  doesn't depend on its keeper's speed, so a tool would do nothing for it.
- **Wear:** every tool in use wears out after 10 years in use: the store
  loses (tools in use ÷ 80) per second.
- A smith makes one tool every 5 s from 1 ore and 1 wood, and stops while
  either runs out or the tools store is full. Like a Mill, it works only with
  ore and wood that exist (the store plus what is dug and cut that second), and
  with the tools store full it makes just the tools that wear out. Smiths take
  their ore and wood first, then fletchers, then armourers (§21 *Making*).
- Fletchers and armourers are workers like the rest: they get tools too, after the miners.
- The Tools box's tooltip says the net rate as made and worn out per second ("made 0.2/s, worn out 0.2/s, net +0.0/s"), so a net 0 with a smith at work reads as wear keeping pace (§14).
- The People tile shows, under the jobs, how many workers have tools
  ("12 of 30 workers have tools"): the whole tools in store, up to the workers
  (Tavern keepers are not counted).

## 6. Building

### The build queue

- **One queue** holds every building waiting to be built, at most **5**
  sites. Each new command goes to the very front (§9); granted petitions join behind the last command, in the order granted; the people's own basic buildings go at the back, in the order started.
- **One site is worked at a time:** a site already started, or else the first in the queue whose cost is in store; a started site is always finished before another starts. All builders work
  on it, so it advances by (builders × tool and mood factors) builder-seconds
  per second. A House (20) takes 20 s with one builder and about 7 s with
  three.
- **Work in seconds.** A building's cost line turns its work into time (§14): "20 work, about 1 s with 78 builders". The time is the work divided by the build rate of the crew that would do it (the crew the job sort gives the builders while a site is worked, §4: every builder place that the people left after food can fill, whatever they do now) with the tool, hunger and mood factors above, rounded up (at least 1 s; over a minute in minutes); with no crew it says "no builders to do it". It is for that building alone, not counting the sites ahead of it in the queue.
- **The cost is taken when work starts**, not when the site is queued. If the first site's cost can't be paid yet, it waits and the Chronicle says so once ("The Mill waits for wood: 42 / 60."). While it waits, the next site in the queue whose cost is in store is worked instead; still one site at a time. A site that
  has started is finished before a new command can go in front of it.
- **Done:** the building takes effect and the next site starts.
- **Cancel:** any site can be cancelled. Goods already taken come back, up to
  the cap (§3). Cancelling a granted petition's site counts as refusing it (§8): the grant's mood lift is taken back and the refusal's drop and cool-off
  apply.
- Sites started, finished and waiting for their cost are written to the Chronicle as Buildings; orders and cancels as Commands (§9, §13).

### What people build on their own

Checked once a second; people queue at most one site of each basic building,
and only while the queue has room.

| Building | People start one when |
|---|---|
| House | Housing is nearly full: population ≥ housing − 2 |
| Wheat farm | Every farm place is filled and grain plus bread plus apples fell over the last second |
| Woodcutter's camp | Every camp place is filled and wood is under 30% of its cap |

If several hold at once they are queued in the order Wheat farm, House,
Woodcutter's camp. Building more of the same always costs the same.

## 7. Mood

One realm-wide number from 0 to 100. It moves toward a **target** by 0.5
points per second (4 a year).

**Target** = 50, plus each term below, limited to 0–100:

| Term | Effect on the target |
|---|---|
| Food quality | +20 × the share of food eaten as bread (by food units) |
| Variety | +5 for each kind of food eaten beyond the first (bread, apples, grain), at most +10 |
| Hunger | −40 × shortfall s (§4) |
| Crowding | −10 while population ≥ housing |
| Realm size | −1 per 10 people past the first 30, at most −30 |
| Waiting petitions | −20 × backer share, for each open petition (§8); the reasons count them together (below) |
| Demands | −1 per level of each faction's demand, 0 to 3 each (§8) |
| Taverns | +20 × the share of people served by supplied Taverns |
| Ale | +10 × the share of people served by Taverns that also serve ale |
| Chapels | +10 × the share of people the Chapels cover |

**Variety.** Each second's eating is read in food units (§3 *Eating*): bread at 5 per bread, apples at 2 per apple, grain at 1 per grain. A kind of food counts as eaten when it is at least a tenth of the food eaten that second, so a crumb of grain left over by float noise or by one part-step doesn't count. The term is +5 × (kinds eaten − 1), so 0 for one kind, +5 for two and +10 for three. It reads "variety" in the stores bar ("Mood 60, Content: variety"). Eating bread and grain together is a variety too, which is why it also lifts a realm whose Bakeries cover only part of the people. Food quality (the share eaten as bread) and variety are separate terms and add up: a realm eating bread, apples and grain in equal parts gets +20 × ⅓ + 10.

Backer share = backers ÷ population. A **Chapel** covers 40 people, and the share is the people covered, at most all of them, over the population (soldiers, recruits and the sick count as people): +10 × that share, at most +10. It needs no keeper, no food and no supply, so it counts the moment it stands and never lapses, which is why it lifts half as much as a Tavern for a person. The Chapels term reads "Chapels" in the stores bar ("Mood 58, Content: Chapels, eating bread"). A Tavern serves up to 30 people while its
keeper's place is filled and it is supplied: it uses 0.2 flour/s, or 0.6
grain/s when there is no flour, taken after eating and baking. An unsupplied Tavern
serves no one. A supplied Tavern also **serves ale** while ale is in store: it uses 0.25 ale/s on top of its flour or grain, and its people are lifted by the Ale term as well as the Taverns term. The ale term reads "ale" in the stores bar ("Mood 71, Content: Taverns, ale"). A Tavern serves ale only if it is supplied, so ale never lifts anyone the Taverns don't already reach, and it never helps a Tavern with no keeper at work.

Each second a Tavern reads its food after the people have eaten, after the bakers
have taken their flour and after the millers have taken their grain, from what exists that second: the store plus
what is made, less what the bakers bake and the people eat. Supply is decided once a second, right after
the job sort, from the stores at the start of that second, and every step of the
second uses and serves by that one decision (a Tavern fed at the start of a
second stays fed to its end, and the result doesn't depend on how the second is
split into steps). Use is still limited to what is in store, which never goes
below 0. Taverns are supplied one whole Tavern at a time: first by flour
(0.2 each, from the flour left), then the rest by grain (0.6 each, from the
grain left), and a Tavern that gets neither is unsupplied. Neither store goes
below 0. Ale is decided in the same check, after the food: each supplied Tavern takes 0.25 ale from the ale left (the store plus what the brewers brew that second, §3), one whole Tavern at a time, and a supplied Tavern left without serves none. The ale store never goes below 0 either, and every step of the second serves by that one decision. The Mills grind that flour too, even at the flour cap.

**Bands:**

| Band | Mood | Growth | Work speed | Other |
|---|---|---|---|---|
| Joyful | 80 and over | × 1.5 | × 1.1 | — |
| Content | 50 to under 80 | × 1 | × 1 | — |
| Unhappy | 25 to under 50 | × 0.5 | × 0.85 | — |
| Angry | under 25 | none | × 0.7 | One person leaves every 8 s (idle first, then as in starvation) |

Work speed multiplies every job's output and builder work, farming included. A strike (§8) multiplies it again by 1 minus the weight of each faction on strike.
A change of band is written to the Chronicle ("Mood falls to Unhappy."). The first person to leave in each spell of Angry is written too ("People are leaving: the realm is Angry, 1 every 8 s."); the later departures of the spell are not, so they don't drown the Chronicle. The spell is read from the Chronicle itself (no line after the latest "Mood falls to Angry."), so nothing more is saved.

The realm-size term is what makes the answers matter: a realm that never
grants bread (a Mill, then a Bakery) or Taverns sinks to Unhappy from 40 people and stops growing around 290, when Angry starts emptying it. A realm with both stays Content at any size, even when crowded (target 50 at worst), and is Joyful while it is uncrowded, under about 100 people and has no petition waiting.

The stores bar shows mood as a number with its band word and the two biggest
current reasons ("Mood 46, Unhappy: crowded, Mill petition waiting"), never by
colour alone. A band that costs something is marked and says what (§14): Unhappy
"growth ×0.5, work ×0.85" and Angry "1 leaves every 8 s, work ×0.7".

Waiting petitions count as one reason when the reasons are ranked: every open
petition's term is summed (five petitions at a backer share of 0.12 each cost
−12 together, though each alone costs only −2.4), and the sum competes with
the other terms for the top two. It reads "N petitions waiting" ("Mood 7,
Angry: 5 petitions waiting, a large realm"), or "Mill petition waiting" (the
building's name) when only one is open, so the player sees that answering
petitions is the fastest way to lift the mood. The target itself is unchanged:
it adds the same terms either way.

## 8. Petitions

For anything past the basic buildings, people petition the lord.

### When a petition opens

Checked once a second. A petition opens only for a building whose requirement is met (§5), so it can always be granted once there is room, and each needs its shortage to hold:

| Petition | Shortage |
|---|---|
| Mill | Population ≥ 20 and at least 10 people are not covered by the Mills (population − 30 × Mills ≥ 10) |
| Bakery | A Mill stands, population ≥ 40 and at least 10 people are not covered by the Bakeries (population − 10 × Bakeries ≥ 10), 30 or more flour is in store and fewer than 1 bread is: flour piles up with no one to bake it. It can open again for another Bakery when the bread runs out while flour piles up. The flour comes from the seed miller grinding surplus grain (§3 *Milling*) |
| Mine | Every mine place filled (always true with no Mine) and either population ≥ 30 or wood has sat at its cap for a whole year, with ore under 20; or, once a Mine stands, population − (60 − 10 × the Craftsmen's demand) × Mines ≥ 10 (each Mine's miners dig for 60 people, fewer the more the Craftsmen have been granted, so a growing realm keeps asking, even with ore in store) |
| Blacksmith | A Mine stands, at least 10 workers have no tool, the tools store holds fewer than 5, and every smith place filled |
| Brewery | A Hop farm stands, every brewer place is filled (always true with no Brewery), 30 or more hops are in store and fewer than 1 ale is, and a Tavern is left over by the Breweries (Taverns − 2 × Breweries ≥ 1): hops pile up with no one to brew them while a Tavern has no ale. Hops pile up only while spare people grow them, so the shortage is real, and no new Brewery is asked for while one stands short of its brewer |
| Storehouse | Wood or ore has sat at its cap for a whole year (8 s); asks for the next level. Grain, flour and bread don't count: spare farmers fill them anyway |
| Tavern | Mood has been under 50 for a whole year and the Taverns serve fewer than everyone |
| Chapel | Mood has been under 50 for a whole year, the Taverns serve everyone and the Chapels cover fewer than everyone (population − 40 × Chapels > 0). The Tavern comes first: while any person is outside a supplied Tavern's reach the Tavern petition is the one that opens, so the two never open for the same shortage. It closes as any petition does when its shortage ends: mood back at 50 or more, or Chapels enough to cover everyone, and its backers fall 1 every 4 s until it is withdrawn |

Open petitions are shown grouped by their building's category (§5): Civil (Tavern, Chapel, Storehouse), then Industrial (Mill, Bakery, Mine, Blacksmith, Brewery), each group keeping its own cards, and a card's title names its category (§14).

A Mill petition can come back as people outgrow the Mills; the same goes for
every petition whose shortage returns.

How long a store has sat at its cap is counted once a second, up to a year, and
starts over when the store drops below its cap. The count keeps running while
you are away (§11), so a shortage that held through the absence can open its
petition at the first check after you return.

How long mood has been under 50 is counted the same way, once a second up to a
year, and starts over at 50 or more. Unlike the store counts it waits while
you are away: mood is held then (§11), so no time under 50 has passed, and
the count neither grows nor resets until you are back.

### Factions

The people split into factions, and every petition belongs to one. There are three: the farmers, the craftsmen and the faithful.

| Faction | Petitions | Weight |
|---|---|---|
| Farmers | Mill, Bakery, Brewery, Tavern | 0.5 |
| Craftsmen | Mine, Blacksmith, Storehouse | 0.3 |
| Faithful | Chapel | 0.1 |

The weight is the share of all the realm's work that faction does; woodcutting and the army make up the rest and belong to none. Each card names its faction (§14).

**Demands.** Each faction has a demand level, 0 to 3, that starts at 0. Every petition of the faction that is granted adds 1; every one refused takes 1 off (a refusal by conflict counts, and so does cancelling a granted petition's site, §6, which takes back the 1). A faction left alone (no grant or refusal) for 10 years (80 s) asks for 1 level less, and the count starts over. Each level lowers the mood target by 1 (§7, "Farmers demand more"), so granting every petition of a faction costs up to 3 points of mood for as long as it keeps asking, and a lord who grants everything ends with the Farmers and the Craftsmen at 3 (−6). A faction that has been granted a lot also asks sooner: the Craftsmen's growth petition for another Mine opens 10 people earlier per level of their demand (§8 table), so a lord who grants every one finds the Craftsmen asking for ever more Mines.

**Strikes.** A petition left open and unanswered for 20 years (160 s) sends its faction on strike for 2 years (16 s): the faction's weight of all work stops, so every job's speed is multiplied by 1 minus the weight (Farmers on strike 0.5, Craftsmen 0.7, Faithful 0.9, all three 0.1), and the Chronicle says so ("The Farmers stop working: their petition has waited too long.", then "The Farmers go back to work."). The wait of a petition starts over when the strike begins, so a petition left open for 20 more years strikes again once the strike has ended. Answering a petition ends its wait. The wait counts only while you play (§11); a strike already under way runs down away too, so it ends after its 2 years.

### Competing petitions

Some petitions lean on the same scarce stock. A petition names the stock it leans on: the **wood** in store, or the **builders**, the one crew that raises every site (§6).

| Petition | Leans on |
|---|---|
| Mill | Builders |
| Bakery | Wood |
| Tavern | Wood |
| Mine | Builders |
| Blacksmith | Wood |
| Chapel | Builders |
| Storehouse | Wood |

Two open petitions **conflict** when they belong to different factions and lean on the same stock: Mill, Mine and Chapel with one another (builders: three factions, so all three pairs); Bakery, Brewery and Tavern each with Blacksmith and Storehouse (wood). The Chapel and the Tavern do not conflict: they lean on different stocks. Petitions of one faction never conflict.

- **Granting one refuses the other.** Granting a petition refuses every open petition that conflicts with it: each closes, its backers' mood drops at once by 20 × its backer share, its 5-year cool-off starts, its faction's demand falls by 1 (as for any refusal), and the Chronicle says why ("The Mine petition is refused: the Mill was granted and both need the same stock."). Refusing a petition changes nothing for the ones that conflict with it.
- **It is said before you answer.** A petition's collapsed line reads "Mill · Farmers · 90 of 763 back it" and, for one that conflicts with another, goes on "· refuses Mine" (the names of all of them); one that conflicts with none says nothing more. The word "refuses" is the mark, never colour alone. The Grant button's tooltip and accessible name say it too ("Grant Mill: also refuses Mine"; a greyed one reads "Grant Mill: can't grant, needs 30 wood; also refuses Mine"). The expanded details repeat it (§14).
- **Away they wait.** Away (§11) nothing is granted, refused or opened, so two conflicting petitions stay open and unanswered, with their backers, until you are back; none resolves itself, and neither wait counts toward a strike.

### No duplicates

- At most one open petition per building. Others who want it join it as
  backers.
- None opens while that building is queued or being built.
- A refused petition can't return for **5 years** (40 s), shortage or not.

### Backers

- A petition opens with ⌈10% of the population⌉ backers (at least 1).
- While the shortage lasts, +1 backer every 4 s, up to the population.
- When the shortage ends, −1 backer every 4 s. At 0 backers the petition is
  withdrawn, with no mood change.
- Backers are people: when some leave, the count is trimmed to the people left
  at the next check.
- Each card shows its faction and "N of M back it", what it costs, what it gives,
  which other petition a grant would refuse, and its urgency (the backer share).

### The lord's answer

| Answer | What happens |
|---|---|
| **Grant** | The building joins the queue (behind any commands, §6); mood rises at once by 10 × backer share (kept within 100); the faction's demand rises by 1; every petition that conflicts with it is refused (*Competing petitions*). Not possible while the queue is full, the cost is over a cap, a requirement is missing or the building is already queued. |
| **Refuse** | The petition closes; mood drops at once by 20 × backer share; the faction's demand falls by 1; the 5-year cool-off starts. |
| **Ignore** | The petition stays open. While it waits, it lowers the mood target by 20 × backer share (§7), and backers grow while the shortage lasts. After 20 years its faction strikes (*Factions*). |

A granted petition's site remembers its backer share and the mood the grant
lifted. Cancelling that site counts as refusing the petition (§6): the lift is
taken back, mood drops by 20 × the remembered share and the cool-off starts.
Finishing the site changes nothing more.

Petitions opened, granted, refused and withdrawn are written to the Chronicle.

### Balance: granting everything is not safe

Pillar 2 (§1) needs answers that carry a trade-off, so the runner (§18) plays two policies against each other on seeds 1–5 for 200 years: `grant-all` grants every petition, `judged` answers each by what the realm needs (§18). The check, with its margin:

- **Margin.** `judged` ends year 200 with at least **5% more people** than `grant-all`, averaged over seeds 1–5, and with more people on every seed. At year 100 it is ahead on every seed too.
- **Measured** (people at year 200, `grant-all` / `judged`): seed 1 371 / 401, seed 2 366 / 396, seed 3 357 / 393, seed 4 356 / 402, seed 5 362 / 404; the means are 362.4 and 399.2, 10.2% more. At year 100 `judged` is ahead on every seed (means 192.6 and 202.0). The Chapel and the faithful moved these numbers by about a point (before them 361.4 and 398.0, 10.1%): a Chapel is built once or twice in a run, and `grant-all` never refuses one. Before factions the two policies ended within about 1% of each other.
- **What the gap is made of.** The factions carry it, and an ablation test shows so: with the faction effects switched off (a test-only switch in `src/core/factions.ts`: no demands, no conflict refusals, no strikes) the means are 401.2 and 405.4, only 1.0% apart, under the margin; with the demands alone off, 404.0 and 404.6. A Craftsmen demand stays high under `grant-all` (it grants every Mine and Storehouse level; `judged` refuses those it does not need and lets the demand fall), and that does two things. It makes the Craftsmen ask for more Mines, so `grant-all` ends with 8 to 11 Mines against 2 to 3 and 6 Storehouse levels against 2, spending workers and wood for nothing (about 5.4% on its own: 384.0 against 404.6 with the mood term off). And it lowers mood (about 2.5% on its own: 390.6 against 400.4 with the asks left at their base). Conflicts add some: 1 to 8 conflict refusals a run (1 to 3 under `grant-all`, 2 to 8 under `judged`), and with them off the gap is 11.7% (357.8 against 399.8): a refusal stops `grant-all` building an unneeded Mine, so it softens `grant-all`'s overbuilding rather than adding to it, and the margin does not rest on conflicts. Strikes do not fire under any policy that answers; they bite a lord who ignores petitions (a test leaves every petition open and sees a faction stop within 60 years on every seed).
- **Never stalls.** `judged` and `grant-affordable` both never stall over 200 years on seeds 1–5 (§16), so none of this blocks the realm.
- **Petitions keep coming.** The Farmers and the Craftsmen each raise at least one petition in every 40 years of a `judged` run (200 years, every seed; refused petitions come back after their 5-year cool-off, and a growing realm outgrows its Mines, §8 table), and in every 40 years of the first 160 of a `grant-all` run. After that `grant-all` has built every Mine the realm can use and every Storehouse level, and its Craftsmen have nothing left to ask for: a faction with all it wants is quiet, which is the reading of "every faction has petitions open over the whole run" for a lord who grants everything.
- **The faithful ask only while the realm is unhappy,** so they are the one faction left out of the checks above: the Chapel petition needs mood under 50 for a year, which a realm kept fed and housed seldom sees. It opened in the first 40 years of a `judged` run on seeds 1, 3, 4 and 5 (years 8, 21, 10 and 15) and not once in 200 years on seed 2; `grant-all` builds 1 to 4 Chapels a run. The check for the faithful is that they ask on at least 4 of the 5 seeds in a `judged` run's first 40 years.
- Tests: `src/core/sim.test.ts` (the margin, the ablation, strikes, never stalls, petitions in every 40 years) and `src/core/factions.test.ts`.

## 9. Commands

The lord can order any building whose requirement is met (§5), with or without
a petition.

- The order goes to the **front of the queue** (behind a site already
  started, §6). A Storehouse level goes behind any lower level of it still
  queued, since a level can't be built before the one below it.
- An order with no petition behind it has no mood effect. Ordering a building
  that has an open petition counts as granting it (§8): the petition closes,
  mood rises by the grant's lift, and the site is a granted petition's (cancelling
  it refuses the petition) but sits at the front like a command. The Chronicle
  writes the order as a Commands line, and a Petitions line says it was granted
  by the order.
- A fallen realm can't be commanded (§4).
- An order of several of a petitioned building (3 Houses with a House petition open) counts as one grant.
- The queue limit (5) holds for commands too; at the limit, ordering is
  greyed with the reason.
- A queued or unfinished order can be cancelled; any goods already taken come back, up to the cap.
- Orders and cancels are written to the Chronicle.

The Buildings tile (§14) gives every building its order controls and cost. One that can't be
ordered is greyed with the reason ("Needs: a Mine", "Queue full", "Costs more than a cap").

## 10. Goals

An optional list of suggested next steps. Nothing is locked behind a goal and
reaching one gives no reward.

1. 20 people
2. A Mill stands
3. Storehouse level 1
4. A Mine stands
5. 10 workers with tools
6. A Tavern stands
7. 50 people
8. Storehouse level 2
9. Mood Joyful (80 or more)
10. 100 people

- The panel shows every goal in order with its progress ("50 people: 37 /
  50"), and "Next:" for the first one not reached. Once all are reached:
  "Every goal reached."
- A reached goal shows ✓ and stays reached, even if its count later drops. It
  writes one Chronicle line (kind Realm): "Goal reached: A Mill stands."
- "Next:" goes by the list's order: a later goal reached early doesn't skip an
  earlier one still open. Mood counts as its whole number up to 80 ("Mood
  Joyful (80 or more): 64 / 80"); workers with tools count as in §5 *Tools*.

## 11. Time

- **Tick:** the simulation runs in fixed 0.25 s steps.
- **Year:** 8 s of game time. Yearly checks (a store at its cap for a year,
  mood under 50 for a year, cool-offs) count in years.

### Game speed

The player sets how fast game time runs while the game is open: **Pause, 0.5×, 1×, 2× or 4×** (the control is in §14). 1× is the pace above (a year every 8 s) and the default.

- **One clock.** The speed multiplies real time into game time, and the fixed 0.25 s steps consume it. Each step runs exactly once at any speed and any frame rate: a frame adds its real seconds times the speed to the game time waiting, runs every whole step in it and carries the rest to the next frame, also across a change of speed. At 4× a 60 fps frame runs about one step; at 0.5× a step takes every second frame or so. Nothing is skipped or doubled, so the same realm and the same orders give the same result at every speed.
- **Every timer scales with it.** Everything in the realm counts game time, so at 0.5× a year takes 16 s and at 4× it takes 2 s: the years, a petition's wait and strikes (§8), event cards' clocks (§12), invasions and their warnings (§22), building and training (§6, §21). Nothing counts real time.
- **Pause** stops the clock: nothing is worked, eaten, grown, opened or timed, and no card, petition, strike or invasion moves. The player can still read everything, queue and cancel commands, grant and refuse petitions and answer event cards: each applies at once, as at any speed, and is saved at once. A queued site is worked once play resumes.
- **Time away is not affected.** An absence of a minute or more (a background tab coming back, a reload; *Away time*, below) is counted in wall-clock time at every speed, Pause included, and is never scaled by the speed. Pause holds the live game, not time away.
- **Kept.** The chosen speed is a screen setting kept in the browser's localStorage under its own key (`realmfall.speed`), not in the save: a reload keeps it and so does a new game, and the save version does not change. Only 1× is not stored. What is read back is untrusted: only the exact text "0", "0.5", "1", "2" or "4" is accepted, and anything else (missing, longer than 2048 characters, padded, "5", "2.0", "1e0", a prototype key) is 1×.
- **No dev switch.** The old dev-only `?speed=` address parameter (1×, 5×, 20×) is removed; the control covers testing. Nothing in the address changes the speed.

### Away time

The economy idles, decisions wait. While you're away the village grows and only disasters strike.

- **Away** covers offline catch-up and a background tab coming back, for any
  absence of a minute or more. Live play is unchanged, and an absence under a
  minute (a reload) is replayed exactly as live play.
- **Replayed in full,** in the same 0.25 s steps: work, eating, caps, growth, tools, the queue, people building on their own and soldiers in training (§21).
- **Waits for the player** (skipped, not saved up):
  - mood is held at its value when you left: no band changes and no one
    leaves from mood while away;
  - no petition opens; open petitions keep their backers and add no
    waiting penalty; the count of seconds mood has been under 50 (§8) stops
    where it was; nothing is granted or refused, so conflicting petitions
    wait unanswered with their backers and none resolves itself; a petition's
    wait toward a strike and each faction's demand and calm count stop where
    they were, so no strike starts; a strike already under way keeps running
    down (§8), so it ends after its 2 years as in play and being away never
    leaves the realm slowed; the Chronicle says "The Farmers go back to work." when it
    ends, though a long absence's many lines can roll it off the Chronicle's
    latest 200 (§12);
  - hunger departures: no one leaves from hunger and the realm can't fall,
    though a shortfall still slows work and stops growth;
  - desertion (§21): no soldier deserts while away, even with no gold;
  - scout reports (§22): none is written while away, and an invasion costs no soldier and no building (below);
  - rivals (§23): no scout, tribute, plunder or conquest happens while away; the rivals themselves still grow, a year at a time, and never past their ceilings, so being away never makes one unbeatable;
  - event cards (§12): none opens, and an open card's clock stops where it was, so being away never
    answers a card; the disasters are the exception (below).
- **Events** (Bountiful harvest, Rich vein and the disasters of §12) still
  happen, at most one per hour away: the first event
  slot after each full hour, which picks among those that can happen. A disaster is not a card then: it
  takes its default answer at once, whatever the cards open, and one Chronicle line says so. It can destroy
  a building or hurt the grain, and a plague or drought runs its course, but it never takes the last
  person, so a realm is never fallen after 8 hours away (§12).
- **Invasions** (§22) are fought automatically, also at most one per hour away: the first
  invasion slot (every 60 s) after each full hour. The grace period (§22) still applies. Defended
  with the army and Wall as they stand: a lost defence costs stores only (§22 *Away*), no
  soldier falls and no building burns, and a won one costs nothing. So being away never shrinks
  the population, and a realm with no army still isn't fallen after 8 hours.
- Goals reached while away are written after the "Away" line.
- The "Away" Chronicle line sums up the absence: time away, the change in
  grain, flour, bread, apples, wood, ore, stone and tools, and in people (with "(+3 soldiers)" after them when soldiers were trained
  meanwhile), the buildings finished and the events (invasions have their own lines, gold and weapons are left out, to keep the line short).

The test for every new system: does being away make the player's next
decision worse? If yes, it waits for the player, except disasters (§12), which are bounded to one per hour and never take the last person.

### Save and new game

- **Autosave** to localStorage every 10 s, after each player action and when
  the page is hidden. The save is versioned; a save that is missing, of
  another version or fails validation starts a new game. Catch-up is capped
  at 8 hours.
- **New game.** A **New game** button in the stores bar (and the fallen
  notice's **Start a new realm**, §4) asks first, in the page: "Start a new
  game? Hearthmoor and its save will be lost." with **Start new game** and
  **Cancel** (focused first; Esc also cancels). Cancel changes nothing.
  Confirming removes the save and starts the starting realm (§3) on a new
  random seed, saved at once. The same seed always gives the same starting
  realm. The order of the stores bar's boxes (§14) and the game speed (*Game speed*, above) are screen settings kept in their own
  keys, so a new game leaves them as they are.

## 12. Events

One random event every 25 s of play, written to the Chronicle. Some happen at once; the rest are
**event cards** that ask the lord to choose, and five of those are **disasters** (below). Each event that
can happen is equally likely. None touches gold or rivals.

**Events that need no choice:**

| Event | Effect | Only when |
|---|---|---|
| Bountiful harvest | +50 + 3 × population grain | — |
| Rich vein | +15 ore | A Mine stands |

### Event cards

A card has a title, a line of text and **two options**. Each option has a **cost** (goods taken when it
is chosen, so it can only be chosen when the stores hold them) and an **effect** (goods lost or gained,
people, mood, and for a disaster damage that depends on the realm). The two always differ in cost and
effect. One option is the card's **default**: it always costs nothing, and it is what happens if the card
goes unanswered.

| Card | Option 1 | Option 2 | Default | Only when |
|---|---|---|---|---|
| Travellers at the gate | Take them in: −30 grain, +3 people (they arrive idle and need 3 free housing) | Turn them away: mood −3 | 2 | At least 3 free housing |
| Festival | Hold a feast: −40 grain, mood +10 | No feast: mood −2 | 2 | — |
| Merchant | Buy tools: −60 grain, +6 tools | Send him away: nothing | 2 | — |

The disasters are cards too, in the same list: Fire, Flood, Drought, Plague and Mine collapse (table below).

A loss takes what the store holds and no more (so Shore it up's 15 ore is a loss up to what the store holds, not a requirement); a gain stops at the store's cap (§3); the Chronicle line
gives the card's amounts. A person who
leaves is chosen as in §4 (hunger, mood and the plague all send the same people away first).

- **Open cards.** At most **2 cards are open at once**, and a card is never open twice. A roll that picks
  a card while two are open, or that card is already open, is not made: only the events that can happen
  count (Bountiful harvest and Rich vein, which need no choice, can always be picked when they can happen).
  Opening a card writes its title and text to the Chronicle.
- **Answering.** The player chooses an option on the card (§14); its cost is taken and its effect
  happens at once. An option whose cost the stores don't hold can't be chosen, and its button says what is
  missing. An option that brings people needs that much free housing, and says so.
- **Waiting.** A card waits **15 years** (120 s of play). If it is still open then, its default happens
  by itself, with no cost (`answerByDefault`). Years are counted only in play: **while away (§11) a card's clock
  stops**, so being away never answers a card, by default or otherwise, and no card opens, except that a disaster
  happens and takes its default at once (*Away* below).
- **Chronicle.** Every answer is one Events line, by the player or by the default: "Travellers at the
  gate: took the travellers in (-30 grain, +3 people)." or, by default, "Festival: no answer in 15 years, so
  the default stands: held no feast (mood -2)."
- **Save.** The open cards are saved with the years left on each (§11); a save is checked like the rest:
  at most 2 cards, each from the card list, no card twice, and no more time left than a full wait.

### Disasters

Fire, Flood, Drought, Plague and Mine collapse hurt the realm. Each is a card with two options, a default
and a condition, like the others, with these additions: an option's effect can depend on the realm (the
buildings that would burn are the ones standing now, and the card shows them: "Let it burn: -3 Houses"); it
can destroy a building or start a **timed effect**; and a **preparation** can stop the disaster outright or
make it smaller.

| Disaster | Option 1 | Option 2 (default) | Only when | Preparation |
|---|---|---|---|---|
| Fire | Fight the fire: −30 wood, the toll less 2 | Let it burn: the whole toll | A House, Woodcutter's camp, Tavern or Fletcher stands | Each **Well** takes 1 off the toll; at 0 a spark flares and the Well puts it out: no card opens |
| Flood | Raise sandbags: −30 wood, 20% of the grain ruined | Let the water rise: 50% of the grain ruined | At least 20 grain | A **Storehouse** (level 1 or more) halves both shares |
| Drought | Dig channels: −30 wood, farms lose 25% of their grain for a year | Wait for rain: farms lose 60% for a year | A Wheat farm stands, no drought running | A **Well** halves both (12%, 30%) |
| Plague | Tend the sick: −40 grain, 15% of the civilians (at least 1) sick for 3 years | Let it run: 30% fall sick for 6 years, and 1 of them dies | Population over 6, no plague running | A **Well** halves both shares; so does a **Chapel** (the faithful tend the sick), and a Well with a Chapel halves them once, not twice |
| Mine collapse | Shore it up: −40 wood, −15 ore | Abandon the shaft: −1 Mine, −1 person | A Mine stands | A **Blacksmith** (iron props): the roof holds, no card opens |

- **Fire.** The toll is 1 building, plus 1 for each 5 Houses standing, at most 4 (so a realm of many
  wooden Houses loses more), less 1 for each Well. Each building that burns is the most numerous of House,
  Woodcutter's camp, Tavern and Fletcher, a tie to the first in that order; Wheat farms, Apple orchards, Hop farms, Mills and Bakeries are
  spared, so a fire never starves the realm. Fighting takes 2 off the toll (not below 0).
- **Flood.** Grain ruined is the share of the grain in store, rounded down; flour, bread and apples are safe.
- **Drought.** Farmers' output falls by the percent for one year (8 s), in play and away alike. At most one
  drought runs at once.
- **Plague.** The sick are taken from the civilians as a person leaving would be (§4), but they stay in the
  population: they eat, need housing and count for mood, and they do no work (§4). They return as idle
  civilians when the plague ends, with a Chronicle line "The plague ends: 2 recover." Anyone who leaves
  while some are sick is taken from the sick first. At most one plague runs at once.
- **Mine collapse.** A Mine left to fall is destroyed.
- **Destroyed buildings** are removed and can be built again (§5); people rebuild a House, farm or camp
  on their own (§6).
- **The floor.** Nothing a card does can take the population below 1: a person it would send away is
  not sent when they are the last. A disaster can never end the realm on its own (§4).
- **Away.** Disasters still happen while away (§11): the hourly event slot picks among Bountiful harvest,
  Rich vein and every disaster that can happen, and a disaster needs no free card. It takes its default
  answer at once, with one Chronicle line: "Fire: Fire breaks out in the village. Away, so the
  default stands: let it burn (-3 Houses)." A disaster a preparation stops is written as that one line instead.
  Being away can cost buildings, grain or a person, but never the last one, so the realm is never fallen after
  8 hours (balance check, §18).
- **Timed effects.** A drought and a plague running are saved as a list of at most one of each, with the
  seconds left (no more than a year, or 6 years) and an amount: the percent farms lose (1 to 60) or the
  people sick (1 up). A save is checked like the rest: a kind from the list, no kind twice, a time left above 0
  and within its limit, a whole amount within its bound.
- **Chronicle.** Every disaster is one Events line when it opens (or when a preparation stops it) and one
  when it is answered, by the player or by default, with the amounts: "Fire: fought the fire (-30 wood, -1
  House)." The end of a drought or a plague is a line too.

## 13. Chronicle

Every meaningful change is written as one line, tagged with the year. It's the
game's main feedback channel and its story. It keeps the newest 200 lines.

Training soldiers is not written (one line per recruit would drown the Chronicle). Each line has one kind, and the panel has a toggle per kind (all on by
default). Filtering only changes the view: hidden lines stay in the Chronicle
and count toward its cap.

| Kind | Lines |
|---|---|
| Petitions | Petitions opened, granted, refused and withdrawn |
| Commands | Orders and cancels: every cancel is the lord's, whoever asked for the site |
| Buildings | Sites started, finished and waiting for their cost, and the sites people plan; the first Bakery, the first Chapel, the first Market, the first Quarry, the first Apple orchard, the first Hop farm, the first Horse pasture, the first Stable and the first Brewery have their own lines when they open, "The first Bakery opens: bakers turn flour into bread, the best food.", "The first Chapel opens: the people gather there, and the realm is the happier for it.", "The first Market opens: traders pay a tax in gold, and the soldiers must now be paid." "The first Quarry opens: quarrymen dig stone, and the Wall is built of it." "The first Apple orchard opens: orchardists pick apples, a second food, and a varied table lifts the mood." "The first Hop farm opens: hoppers grow hops, which the Brewery brews into ale." "The first Horse pasture opens: herders raise horses, which the cavalry ride." "The first Stable opens: the Barracks can now train cavalry from a horse and a sword." and "The first Brewery opens: brewers turn hops into ale, and the Taverns serve it." |
| Events | Random events, and each event card opened and answered, by the player or by default; every disaster and its result, and the end of a drought or plague (§12) |
| Army | Scout reports, invasions and how they ended, desertions, and every scout, tribute, plunder, conquest and battle against a rival (§21, §22, §23) |
| Away | The time-away summary (§11) |
| Realm | Mood band changes, goals reached, the realm's fall |

**The log pane.** The Chronicle is its own pane of fixed size, newest line at
the top; its lines scroll inside it, so a new line never moves the rest of the
screen. The heading and kind toggles stay above the lines. While the player
reads older lines, new ones arrive without moving the view, and an "N new"
button above the lines goes back to the newest. Screen readers hear new lines
summed up at most every 5 seconds ("Chronicle: 6 new lines. Latest: …"), not
one by one at high speed.

## 14. Screen

The game fits the window: the app fills its height and the page itself
doesn't scroll (on any window 480 px tall or more); long lists scroll inside
their panels. Nothing ever scrolls sideways, from phone width (320 px) to
desktop. The parts below are listed in reading and keyboard order.

The screen reads like a dashboard: each part is a tile with a fixed size and
place, and only lists scroll inside their tile. The aim is easy reading, so
every tile keeps one thing per row rather than packing more in.

There are three areas under the stores bar: **Your decisions** (Petitions, which also holds the event cards, and
Buildings); **the village** (Rivals, People, Goals, the Army and the build queue); and the
**Chronicle**.

- **Wide (1000 px and up, 700 px tall and up):** a dashboard, at most 1600 px
  wide and centred.
  Your decisions fill the left column, Petitions over Buildings; Rivals, People and Goals fill the middle, Rivals on top so a tribute is never out of sight, one column that scrolls as one;
  the build queue runs under both, its five slots in
  one row; the Army sits at the top of the right column, over the Chronicle, which takes the rest.
  Keyboard and reading order go area by area: Petitions (and events), Buildings, Rivals, People, Goals, the Army, the queue, the
  Chronicle.
- **Medium (700 to 999 px, or wider but under 700 px tall):** Your decisions on the left; the village over
  the Chronicle on the right, half the height each. The village scrolls as
  one.
- **Phone (under 700 px):** a tab bar under the stores bar (**Build**,
  **Realm**, **Chronicle**; Build first) picks the area shown with the full
  height. The Petitions tile (with the event cards in it, every entry one line, its full text one press away) is in the Build tab; the tab shows how many petitions and event cards wait ("Build 3"), from any
  tab.
- **Density:** tight spacing; Goals start collapsed (below), so the next goal is always in view. Buttons are at least 44 px on
  touch screens.

**Collapsible tiles.** Every tile (Petitions and events, Buildings, Rivals, People, Goals, the Army, the build queue and the Chronicle) can collapse to its heading row and expand again. The stores bar and the notices are not tiles.

- **Toggle.** The heading holds a real button (`aria-expanded`, `aria-controls` naming the tile's body; mouse, touch, Enter and Space work) with its tile's name and a mark: "−" open, "+" collapsed. A collapsed tile is its heading row alone: the body is hidden (out of the tab order and the reading order), as are the tile's status note and the Chronicle's "N new" button. The tile's own controls are not reachable while it is collapsed. On a touch screen the toggle has a 44 px target (the heading's 24 px, 12 px above it and 8 px below it), from an invisible area around it that is never over the tile's body, so a control there keeps its taps, and that stays inside its own tile: a touch tile has 12 px of padding above its heading instead of 8, so a column that clips or scrolls cannot cut the target and it never reaches a neighbouring tile. Measured with touch at 1440×900, 1000×700, 390×844 and 320×568, open and collapsed, every one of the eight toggles is exactly 44 px high, and a tap on the first control of every body, and at every offset under the toggle, reaches the control. The toggle shows the standard focus ring (§14 Density: 2 px outline) when reached by keyboard. A fallen realm (§4) locks the bodies of the Petitions, Buildings, queue and Goals tiles, not their headings: those toggles still work, so a fallen realm's tiles still collapse and expand.
- **What still shows.** A collapsed heading keeps what needs attention, so nothing urgent hides: Petitions and events says how many entries wait ("Petitions and events · 3 open", petitions and event cards together; nothing added with none); the Army says when an announced invasion arrives ("Army · invasion in 24 s", the seconds of the warning line of §22; nothing added with none); People says how many are sick while a plague runs ("People · plague, 113 sick"; nothing added with none); Goals shows its "Next:" line ("Goals · Next: 20 people", cut short with the whole text as a tooltip). A note too long for the heading's row wraps to a second heading line rather than being cut, except Goals' line, which is cut. The phone's Build tab still shows its petition count.
- **Goals.** The old fold button ("All goals") is gone: the Goals tile's toggle is the fold. Collapsed, the tile is its heading with the "Next:" line; open, it shows the "Next:" line, the note and every goal. Goals start collapsed; every other tile starts open.
- **Empty tiles shrink.** A tile with nothing to show takes only its content's height, and its room goes to the tiles beside it. An empty build queue is its heading and one line ("Empty. Up to 5 sites."); its five slots come back, in one row, with the first queued site. The Army tile's warning line (§14 item 8) takes room only while an invasion is announced, and its training list only while a recruit is in it (at its fixed height then, so more recruits move nothing). With no invasion and nobody training the Army tile is its heading, the soldier line, the Wall line and the six unit rows, and the Chronicle takes what is left of its column. Measured in the page with a new realm: at 1440×900 the queue goes from 136 px to 50 px (54 px with touch), the Army tile from 767 px to 436 px (440 px with touch), Buildings from 349 px to 435 px, and nothing scrolls sideways or down the page at 1440×900, 1000×700, 390×844 and 320×568. A unit row whose column is too narrow for its name and its Train button side by side (the 1000 to 1139 px dashboard, about 236 px) wraps the button under the name, keeping its two lines and full text, so the Army area no longer runs 51 px sideways there. The slots coming back and the invasion line appearing (the Army tile grows by 181 px and its area scrolls if the window is short) were measured the same way.
- **Space goes to the neighbours.** On the dashboard a collapsed Buildings tile gives its height to Petitions, and a collapsed Petitions tile to Buildings (which fills the column); a collapsed Army tile shrinks its row and the Chronicle takes the room; a collapsed build queue tile gives its room to Buildings, the Army row and the middle column, and the Chronicle keeps exactly the size it had (it shrinks neither on a mouse nor on touch; it does not grow); a collapsed Chronicle gives its column to the Army and the rest of the height. Rivals, People and Goals are one scrolling column, so a collapsed one pulls the others up. On the medium layout the Chronicle takes the whole right column when every village tile is collapsed, and the village takes it when the Chronicle is. On a phone a collapsed tile shrinks in its tab and the tiles below it move up (the Chronicle tab, with one tile, shows only its heading). Collapsing never makes the page scroll, or scroll sideways, at any width. Measured in the page at 1440×900, 1000×700, 390×844 and 320×568, on a mouse and with touch, collapsing each tile in turn: a collapsed tile is 42 px high with a mouse and 46 px with touch (its heading row; 66 px and 70 px where its attention note wraps to a second heading line), the neighbours named above grow into the room (at 1440×900 with a mouse, collapsing Petitions takes Buildings from 349 to 556 px, Buildings gives Petitions 299 px, the Army gives the Chronicle 700 px and a collapsed Chronicle gives the Army 606 px; with touch, 335 to 542 px, 292 px and 700 px), a collapsed queue leaves the Chronicle at 309 px (mouse) or 323 px (touch) while Buildings grows to 443 px, the page never scrolls and nothing runs sideways. With every tile open and a mouse, each tile is exactly the height it was before collapsing existed, at every size measured except 320 px wide, where the Petitions and queue tiles are 6 px shorter because their heading no longer wraps to a second line. With touch every tile is 4 px taller than before (the extra padding above the heading; a collapsed tile is 46 px), and where a tile fills the room left in its column (Buildings on the dashboard) it is 8 px shorter at 1440×900 and 1000×700 instead, because the tiles around it each took 4 px.
- **Saved.** Which tiles are collapsed is a UI preference saved in the browser's localStorage under its own key (`realmfall.tiles`, an object of tile id to true when collapsed), apart from the game save, so it is not in the save and the save version does not change; a new game keeps it. It is restored on load. What is read back is untrusted and checked against the list of tile ids: a key that is not a tile id (including `__proto__` and `constructor`), a value that is not a boolean, text that is not a JSON object, or text over 2048 characters is ignored and the tile keeps its default. The check is `parseTileState()` in `src/ui/tilePrefs.ts` and the storage is `src/storage/prefs.ts`, which later preferences reuse (each its own key and its own check). A press flips what this tab shows for its tile and reads the saved state again for the other tiles, so a change another tab made to them is kept (and what is read again is checked the same way, so only tile ids with booleans are written back). Preferences never reach a URL, a log line, the page title or the network.

1. **Stores bar:** the realm's name and year, then **the realm cluster** (the people and the mood in one frame) and **a box for every good**,
   and the **New game** button. It is always on screen. The boxes are on **two lines**: line 1 holds the kingdom (the realm cluster, then its goods) and line 2 the military (its goods, then the army). A good's box is three short lines at a fixed width:
   - **Good:** its name; its amount and cap ("2119/15k"); and its rate with a cue word ("+1.7/s", "-12.0/s Low", "+0.0/s Full"). At its cap a good shows what is really stored, never a rate that suggests it is still filling: "+0.0/s Full" (a drain stays "-2.0/s Full"), and the tooltip names the surplus that is lost ("15.6/s lost"). Flour held at the no-Bakery stock (30, §3 *Milling*) reads "Needs Bakery" on the rate line instead of a rate, and its tooltip "waits for a Bakery". The Tools tooltip splits the net rate ("made 0.2/s, worn out 0.2/s, net +0.0/s"): what the smiths make, and what the tools in use lose to wear (§5).
   - **Soldiers** (line 2): "Soldiers"; the soldiers standing ("17"); and "Armour 3", how many wear armour (§21). It is never marked.
   - **Realm cluster** (line 1, first): "who lives here and how they feel", one frame (one border, one background) with **People on the left and Mood on the right**, side by side at every width, so the two are never split by a gap or a line break. It is a fixed width in the page: a people column of 16 characters and a mood column of 36.
     - **People cell** (three lines): "People"; people and housing ("152/155"); and the free homes, "7 free homes" ("1 free home"; a count over 9999 is written short, "15k free homes"), or "No homes free" when none is, which marks the cell **Full**: the note in bold and a thick double outline around the cell, never colour alone. The cluster's frame itself is never marked.
     - **Mood cell:** "Mood" and, beside it, the number and the band word ("7 · Angry") with a small arrow for the drift toward the mood's target (§7): ▲ rising, ▼ falling, nothing when it is within half a point of its target (steady). Every band keeps its word, so the mood is never shown by colour or arrow alone, and its tooltip says the drift, and for a marked band the effect ("Mood 7, Angry: crowded. 1 leaves every 8 s, work ×0.7 (rising)"). Under it, across the rest of the cluster's width, the band and the two biggest reasons (§7, "Unhappy: crowded, a large realm"), wrapped over **two lines** of 36 characters, shown in full at every width and never cut (Unhappy and Angry are marked, below, and their note is the effect on line 1 and the biggest reason on line 2); the longest line the game can make ("Content: Blacksmith petition waiting, Storehouse petition waiting", 65 characters; "N petitions waiting" is shorter than any one building's reason) fits (tested over every band and every pair of reasons, and measured in the page at every pixel from 320 to 1600 px). On a phone the cluster is four lines tall and the note runs across its whole width (below). The tooltip of each cell still says the same words, but is no longer the only place they are shown. **Unhappy is marked like Low and Angry like Out:** a thick dashed outline around the cell (Angry's in the alert colour, with the cell and its note in bold), and the note names the effect on its first line ("1 leaves every 8 s, work ×0.7"; Unhappy "growth ×0.5, work ×0.85", the design's own numbers, §7) with the biggest reason under it; the tooltip says the effect too. A change of band is said once to a screen reader, politely ("Mood falls to Angry. 1 leaves every 8 s, work ×0.7."), through the bar's status line, never every second. Measured in the page at 1440, 1000, 390 and 320 px (mouse and touch), the marks change neither the cluster's size nor the bar's height and the page never scrolls.

   Every good in the goods list (§3) gets a box, in that order to start with (the default order; the player can change it, see **Order** below), so a good added to the list gets one with no other change: grain, flour, bread, wood, ore, stone, tools, gold, hops, ale, apples, horses and the seven weapon goods (§21) today. The core goods always show.

   **Two lines.** Which line a good is on comes from one table in the core (`GOOD_LINES`, a record over every good, so a new good does not compile until it is placed and is on exactly one line). **Line 1, the kingdom:** the realm cluster, then grain, flour, bread, wood, ore, stone, tools, gold, hops, ale and apples. **Line 2, the military:** horses and the seven weapon goods, then the Soldiers box. The default order keeps the goods-list order within a line. Line 2 is gone, not an empty row, until something military matters: a military good shows (below) or a soldier stands. It appears with the first weapon, horse or soldier, and goes again if every one of them is gone. Line 2 always starts on a row of its own, under line 1, at every width (on a phone, a new row of the grid). A military box that is not shown takes no room, so one appearing only moves its neighbours on line 2. On line 1 a hidden good (gold, hops, ale, apples) is parked in an invisible slot at the end of the line; when it first shows it takes its own place in the player's order and shifts the goods after it to the right (possibly onto the next row). Box widths and the bar height do not change.
   Gold, hops, ale, apples, horses and the weapon goods show only while they matter: a good shows once its store is over 0 or a
   building that makes it stands (bows and crossbows with a Fletcher; spears, halberds, swords,
   shields and armour with an Armory); hops show once they are over 0 or a Hop farm stands; ale shows once it is over 0 or a Brewery stands; apples show once they are over 0 or an Apple orchard stands; horses show once they are over 0 or a Horse pasture stands; gold shows once it is over 0 or a Market stands, so it does not vanish while the upkeep holds the store at 0. A good that doesn't matter yet is invisible (`visibility`, not removed) and **sent to the end of line 1**, after every box that shows, so it still reserves its room (the bar keeps its height from the first frame, and nothing below it moves when one first appears) but never leaves a gap in the middle of the line: between two boxes that show there is only the box gap (4 px; 3 px under 1140 px), whichever goods are hidden. Measured in the page at every pixel from 700 to 1600 px.

   **Order.** The order of the boxes is the player's, not fixed in code. The default is the order above; the player moves any box (a good, the realm cluster or Soldiers) to a new place on its **own line**, and a box can't be dropped on the other line (kingdom boxes on line 1, military boxes on line 2).
   - **Mouse:** press a box and drag; once it has moved a few pixels it is picked up (outlined), the other boxes shift to make room as it passes over them, and it drops where it is released. A touch screen or a **pen** does the same after a **long press** (about 0.4 s; a pen's vertical drag would otherwise pan the page, like a finger's), so a swipe never picks a box up by mistake; a box takes no scroll of its own, so the page never scrolls sideways while a box is dragged (measured at 320 px). Esc or a cancelled touch puts the box back.
   - **Keyboard:** one box is in the tab order and the arrow keys walk the shown boxes of its line; **Alt+Left** and **Alt+Right** move the focused box one place past the next box in view (nothing moves at the end of the line); the arrows do nothing while a box is held by a drag. Every move is announced in a polite live region ("Wood moved to place 1 of 11 on the kingdom line."), and so is the end of a line, a pick-up and a drop.
   - **Reset order** is a button under New game that shows only while the order is not the default, and puts every box back in the default order. On a window 700 px wide and up it never changes the height of the bar. On a phone it is the last cell of the grid: while the bar is closed it is cut off and neither focusable nor read (it is `inert`), and in the open bar it shows and may add one row to the bar's height when it appears, which only the player's own move causes.
   - **Saved** in the browser's storage under a key of its own, as the box ids of each line. It is a setting of the screen, not part of the save (§11), so it is kept across a reload **and across a new game**, and the save version doesn't change. The default order is stored as nothing. A saved order is checked on every load (it is data the game doesn't control): only the two line keys are read; unknown, duplicated, wrong-typed and other-line ids are dropped; the ids `people` and `mood` of an older saved order (when they were two boxes) are read as the one cluster, at the place of whichever came first on the line, so an old order loses no box and is written back with the cluster's own id (`realm`); a box the saved order lacks (a good added later) goes at the end of its line, so no box is ever lost; text over 4096 characters, a line over 64 ids, or anything that is not JSON gives the default. It is never used in a URL, a log line or the page. The rules are in `src/ui/boxOrder.ts` (tested with hostile payloads) and the storage in `src/storage/boxOrder.ts`.
   - **The cluster moves as one box.** A drag or Alt+arrow moves People and Mood together (they can't be dragged apart), announced as "People and Mood moved to place 2 of 8 on the kingdom line."; the goods reorder around it as they do for any box, and a box dropped on the cluster takes the cluster's place, never a place inside it.
   - **On a phone** the realm cluster keeps its own row (below) and is **not draggable** there: no grab cursor, no hint, and Alt+arrows on it says so ("People and Mood keeps its place on a phone."; its place in the order still holds from 700 px up); goods and Soldiers move as usual, but not past it. A box cut off the closed bar can't be reached by keyboard: when the boxes that follow are only cut off, Alt+arrow says "Open the bar with Show more to move past the boxes cut off." (it never opens the bar itself) and when the pinned cluster is next it says it keeps its place; "already first/last" is said only at a real end of the line. The "+N more" button counts the boxes cut off in their new places.
   - **Touch and scroll:** a swipe that starts on a box still scrolls (vertical pan); a finger that moves more than 10 px within 0.4 s is a scroll and picks nothing up. Once a box is picked up the scroll is blocked until it is released. A drag also ends (the box goes back) when the pointer is lost: released outside the window, the window loses focus or the tab is hidden. A release that leaves the order unchanged saves and announces nothing, and a repeat of the last announcement is still spoken.
   - **Hint:** a box that can move is described by a hidden hint ("Alt+Left or Alt+Right moves this box").

   **Marked boxes.** A good at its cap or falling to 0 is marked by a word and a border, never colour alone:
   - **Full:** the amount is at the cap. The cue "Full" and a thick double border.
   - **Out:** under 1 and falling (the rate, shown to 0.1, is below 0). The cue "Out" and a dashed border in the alert colour, with the box in bold.
   - **Low:** falling and empty within 30 seconds at the current rate. The cue "Low" and a dashed border.

   Out is checked first, then Full, then Low, so a box has one mark. A rate too small to show ("-0.0") is not falling. The cue sits on the rate's line and its tooltip says the whole box in a sentence ("Wood: 1500 of 1500, +0.0/s, full, 15.6/s lost"). Contrast (WCAG 2.1 AA): every text colour is at least 4.5:1 against the background (light 13.2 ink, 5.2 muted, 5.8 alert; dark 13.6, 6.4, 7.6) and the Full, Low and Out borders at least 3:1 (ink 13.2 / 13.6, alert 5.8 / 7.6); the unmarked border is a decoration only and carries no meaning. **Every text colour of the page comes from the theme's variables, `--ink`, `--muted`, `--negative` and `--bg`, set once in the two blocks at the top of `page.css`** (light, and dark under `prefers-color-scheme`); no hex colour appears outside those blocks, every `color:` is a theme variable (the one literal colour left is a panel's translucent black drop shadow, which carries no text or meaning) and no rule dims text with `opacity` (only a locked building's sprite is faded). Measured in the page (1440 and 390 px, both themes, every tab, locked panels included) the lowest text contrast is 5.17:1 (light) and 6.39:1 (dark); a test (`src/ui/contrast.test.ts`) holds the palette, the no-opacity rule and the trait tier colours (§13) to 4.5:1. Large text (3:1) is not relied on.

   **Fixed width.** Every good's box is 12 characters of text wide plus its padding and border, whatever it says (the realm cluster is a fixed 52 characters, 16 for the people and 36 for the mood, whatever it says). Each line is padded to a set length: the amount line is 11 characters (amount and cap 5 each around the "/"), and the rate line 12 (the rate 7, a space and the cue 4). A number over 9999 is written short ("10k", "2M", "7G", "3T", then "1e300") so it never needs more. A marked box swaps a 1px border and 3px of padding for a 3px border and 1px of padding, so a mark never changes its size. The lengths hold over a 100-year run under every policy (tested), and a box is the same size marked or not (measured in the page).

   **Speed control** (§11 *Game speed*): a row of five buttons, **Pause**, **0.5×**, **1×**, **2×** and **4×**, with the current speed in text beside them ("Speed 2×", or "Paused"). It is the stores bar's last row on a window 700 px wide and up, under the realm's name, the boxes and the New game button, so it adds one row to the bar's height (36 px, 44 px with touch) and never widens anything; on a phone (under 700 px) the bar is a fixed grid with no room, so the control is a row of its own under the tab bar, above the tabs' area, which takes the rest of the height. A control that doesn't fit its row wraps to a second row rather than scroll sideways. It is a radio group (`role="radiogroup"` named "Game speed", each button `role="radio"` with `aria-checked`): mouse, touch, Enter and Space pick a button; with keyboard focus in the group, Left/Up and Right/Down move to the neighbouring speed and pick it, Home and End the first and last; only the picked button is in the tab order, so one Tab passes the group. The picked button is filled (ink on the page colour reversed), and the text says the speed, so the choice never rests on colour alone. Touch buttons are 44 px. Pause, like every speed, leaves the rest of the screen live (§11). The speed shows from the first frame as it was saved.

   **Layout.** The boxes wrap in rows after the name and year: wide windows (1140 px and up) take two rows for line 1 and one more for line 2 (a new realm, with line 2 gone, is two rows and 135 px; with line 2 shown, three rows and 195 px: 22% of 900 px tall); a window from 700 to 1139 px has smaller boxes and the same split (1000 px: 100 px for a new realm, 147 px with line 2 shown, 21% of 700 px tall; 800 px: 147 px, 194 px with one weapon, and 241 px with every good and the Soldiers box shown, 40% of 600 px). A new realm's bar is never taller than it was before the two lines; with line 2 shown it is at most one box row taller (47 px, or 61 px from 1140 px up), measured in the page at every pixel from 700 to 1440 px against the bar before the realm cluster (the same height at every width: no pixel is taller or shorter). The realm cluster is a fixed 52 characters wide plus its padding at every width from 700 px up (433 px at 1440 px, 366 px at 1000 px: about as wide as four boxes), and from 700 to 719 px each box gives up 4 px of padding so the bar keeps its rows. It is as tall as a good's box (three lines). On a phone (under 700 px) the boxes are smaller (10 px text) and the bar is a grid of three columns and exactly three rows, the second (the cluster's) taller (123 px in all: 22% of a 568 px screen, under 25% on any screen 500 px tall or more). It has no scroller of its own. Row 1 holds the name and year (over two columns, so no good fills the cell beside it) and **New game**; the realm cluster is the first full-width row, row 2, from edge to edge, four lines tall (44 px): the people's name and amount beside the mood's number and band, the free homes under the people, and the mood's band and reasons on two lines across the whole width, never cut; the goods follow, three to a row, so the cluster is always above them. Goods not shown yet take no room on a phone (`display: none`; on a wide screen they stay as invisible slots at the end of line 1). The boxes keep the player's order and never move on their own, marked or not (a steady screen); only the player moves them. The two lines share the grid; line 2's first shown box is pinned to column 1, so line 2 starts a new grid row after line 1. Line 2 is cut off like the rest, so on a closed phone bar its boxes are counted by the "+N more" button, with their marks, and show in the open bar. A shown good (or the Soldiers box) that doesn't fit is counted by a **"+N more" button** under the year (a real button: keyboard reachable, `aria-expanded`, its label "Show N more goods"). When a hidden good is marked the button names the worst mark with the box's own cue word ("+8 · 1 Out", worst first: Out, Low, Full), and its label names them all ("Show 8 more goods: 1 out, 2 full"), so a mark is never out of sight. Its text and `aria-expanded` change on the press itself. Pressing it opens the bar to its full height, every shown box in view in the same order, and the button reads "Show less"; pressing it again closes the bar. It is hidden while nothing is cut off and the bar is closed. Its tap area reaches over the name and year above it and the realm cluster below it: 44 px tall on a touch screen, 28 px with a mouse, and its focus ring is not clipped. The closed bar stays at three rows (123 px, 22% of a 568 px screen); an open one is taller (every good and the Soldiers box shown: 368 px, 65% of a 568 px screen), and pushes the tile below it down rather than covering it. With the core goods shown, three of the seven boxes fit in the closed bar on a 568 px-tall phone; the full list is in the same order at any width.
2. **Notices:** the New game question and the fallen realm (§4). They float
   over the screen just under the stores bar, so they never push it down.
3. **Petitions and events:** what needs the lord's answer, one list in one tile. Every entry is **one line high** when collapsed, at every width (320 px included), except a petition line that names a refusal and does not fit its row, which wraps (below). Entries are grouped: first one per open petition, grouped by
   its building's category (§5), in the order Civil, Industrial, and within a group in the order they opened (see *A steady screen*); then the **event cards** (§12), at most 2, in the order they opened.
   - **A petition's line** is the building, its faction and its backers: "Tavern · Farmers · 11 of 134 back it", then "· refuses Mine" when a grant would refuse another petition (§8). Its category shows in the expanded details. A line that names a refusal wraps to a second line rather than being cut short (at 1440 px it is typically one line, and stays one when it fits; a long building name with any refusals, or a narrow tile, wraps); the Grant button's tooltip and accessible name say what it refuses. Measured in the page at 1440×900, 1000×700, 390×844 and 320×568 with a mouse and with touch, with six conflicting petitions open: no line is cut short and the page never scrolls, at any width, sideways or down. At 1440×900 with a mouse a short line with one or two refusals is one line (30 px; 44 px with touch), while "Storehouse level 1 · Craftsmen · 87 of 705 back it · refuses Tavern, Bakery" wraps to two (51 px); at 1000 px and below the lines wrap to two (51 to 55 px; 65 to 69 px at 390 px; up to 108 px at 320 px). **An event's line** is its title and the years it has left: "Refugees · 3 years left". A line too long for its row is cut short with its whole text as a tooltip.
   - **Icon buttons** at the end of the line act without expanding: a petition has ✓ Grant and ✕ Refuse; an event has one icon button per option, marked 1 and 2. A touch screen has no tooltip, so the expanded entry writes each option out with its number ("1. Take them in: -30 grain, +3 people"), the same number as its icon, and a screen reader hears the full text of each icon. An icon is never the only cue: each keeps its full text as a tooltip and as its `aria-label`, an event's led by the event's title ("Grant Tavern", "Travellers at the gate: Take them in: -30 grain, +3 people"; the default's ends "(default)"). A disaster's option says what it would do to the realm as it stands now ("Let it burn: -3 Houses (default)"). An option or grant that can't be done is greyed, and its tooltip and label say why ("Grant Tavern: can't grant, needs 30 wood"; "Travellers at the gate: Take them in: -30 grain, +3 people, but needs 30 grain"). Pressing an icon answers the entry at once.
   - **Click to expand.** The line is a button (`aria-expanded`; mouse, touch, Enter and Space work). Expanded, the entry shows the details under its line: for a petition its faction, category, backers and urgency, its cost, what it gives, what a grant would refuse and "Can be granted now." or the reason it can't; for an event its text and each option written out. Pressing the line again collapses it. Which entries are expanded is kept by petition or event while it stays open, across ticks, is UI-only and is not saved; an entry that closes is forgotten.
   Petitions and cards open only while the player is playing (§11), so the tile is often empty: "Nothing open." The tile keeps its fixed height and its entries scroll inside it when more are open than fit.
4. **Buildings:** one tab per category, in the order of §5 (Civil, Industrial, Agriculture, Military), each
   showing only its own buildings, with no heading rows. A tab is a button in a `tablist` (`role="tab"`,
   `aria-selected`, a `tabpanel` per tab) and its label is the category and how many of its buildings stand
   ("Civil 12"; the Storehouse and the Wall count as one each). The first tab shows at the start and the chosen
   tab stays while the realm ticks; the choice is not saved. The keyboard follows the WAI-ARIA tabs pattern: Tab
   reaches the tab list (only the chosen tab is a tab stop), the arrow keys move between tabs and wrap, Home and End
   jump to the first and last, and focus selects. The tabs wrap inside the tile on a narrow screen and stay in
   view while a long list scrolls. A new building shows in its category's tab with no other change. In a tab, one row
   per building, in the order of the building list (§5),
   always in the same place: its sprite (§15), name and how many stand
   (the Storehouse and the Wall: their level), what it gives or employs ("Room for 15
   people", "6 of 6 farmers"), and its command (§9): how many to build
   (− ×1 +) and a Build or Upgrade button. Its cost sits in the row's text as a line that wraps, so it is never cut
   ("Costs 360 wood, 40 ore (short 15), 120 work, about 8 s with 15 builders"): a good not yet in store carries the word "short" and the amount missing,
   so it's never told by colour alone. "work" is builder-seconds, so the line turns it into time with the crew and speed factors of §6 (the Build button's tooltip and label carry the same line). A
   building whose requirement isn't met is dimmed and its button says what it
   needs, so it's never told by colour alone.
5. **People:** one row per job, every job always shown, zeros included
   (farmers, millers, bakers, woodcutters, miners, quarrymen, hoppers, brewers, orchardists, herders, smiths, Tavern keepers, builders,
   fletchers, armourers), then soldiers, recruits and the idle; then the tools line (§5) and what people are building on their own
   (§6: "People are building on their own: House, Wheat farm."), each on its own
   row. Those two lines wrap in full at any column width, never cut at the tile's edge or ended
   with an ellipsis; the middle column scrolls, so a longer tile only moves Goals down (measured
   in the page at 1440×900, 1000×700 and 2270×1290, mouse and touch: the last line of the tile
   sits inside it, no line is clipped, the page never scrolls).
6. **Goals** (§10): its "Next:" line, a note and every goal; a collapsible tile like the rest (above), collapsed at the start.
7. **Rivals** (§23): a card per rival, always three, each the same size: its name, level and stance; its army, wall and people, and its stores, each with the year it was scouted or "?"; the win chance or "?" until its facts are scouted; and the buttons **Scout** (40 grain), **Tribute** (30 gold), **Plunder** and **Conquer**. A button that can't be pressed says why on itself, like Train ("No soldiers", "Needs gold: 0 / 30", "At peace"). On the wide dashboard it is the first tile of the middle column, which scrolls as one, so the buttons that call off an announced invasion are in view without scrolling; on a phone it is in the Realm tab, over People, so there is no new tab.
8. **Army** (§21): a row per unit type, always the same six, each with how many
   stand, its weapons in store and a **Train** button that says what it needs
   when it can't be pressed ("Needs a Barracks", "Needs a Barracks, a Stable", "Needs spears: 0 / 1", "Queue full"); the button is two lines tall whatever it says (its text box is never narrower than 18 characters, so the longest reason, "Needs a Barracks, a Stable", fits two lines), so a long reason wraps and is never cut with an ellipsis, and a row is as tall with "Train" as with a reason; under them the
   training list with a Cancel per recruit, and the line "12 soldiers · 12 armed · 5 armoured". Under that, the
   **Wall line** ("Wall level 2 (+40% defence)", §22) and the **warning line**, an alert: while an invasion is
   announced, the word **Invasion** (never colour alone) and a border round "Bandits arrive in 24 s: about 10, mostly spearmen, some archers." (§22),
   so the player can train the counter; the countdown is on the line and in the collapsed heading, and it is not a live region (the Chronicle's scout report, §13, is what a screen reader hears, once).
   With no soldiers a line under it says what is needed: "No army: order a Barracks under Military" with an **Open Military** button that expands the Buildings tile
   if it is collapsed, picks its Military tab and, on a phone, shows the Build tab; once a Barracks stands it reads "No army: train soldiers below" with no button.
   Without an invasion the alert is not shown and takes no room (§14); while one is announced its size (three lines of warning, two of need and a button) is fixed
   (a longer warning is cut there, its full text a tooltip).
9. **Build queue:** a slot per site (§6), each with its progress, who asked
   for it and Cancel.
10. **Chronicle** pane (§13).

Every action works by keyboard, and nothing (urgency, mood, a greyed command)
is shown by colour alone.

**A steady screen.** Every panel keeps its size and place whatever the realm
is doing: what changes, changes inside a fixed box, so nothing moves under the
player's pointer or focus.

- The stores bar keeps one height, and its boxes keep their size and the bar keeps its height; apart from a good taking its place in the order when it first shows (line 1, §14), boxes only move when the player moves them (the order is theirs, §14): every box is a fixed width with its lines padded to a set length,
  so a changing number never shifts a neighbour, and the realm cluster's mood line is a fixed two lines, shown in full (and read in full by screen readers).
- Petition and event entries sit in a fixed-height area and scroll inside it. A collapsed entry is one line high whatever the petition or event, except a petition line too long for its row that names a refusal (§8), which wraps to a second line. An entry keeps its petition until it closes, and a new
  petition takes the first free entry, so Grant and Refuse never swap
  petitions under the pointer. Expanding an entry grows only that entry downward: the entries above it and its own line stay where they are, and seating (below) is unchanged by expanding. While the pointer or focus is in the list, a
  closed entry in front of an open one keeps its place, empty, and no entry
  leaves the screen; a petition that would show a new entry in front of an entry
  already on show (a new Civil petition over Industrial ones, or a further
  Civil entry) waits and is seated once they leave, or after 2 s at most (the
  wait is capped so a touch screen, which keeps hover after a tap, never hides a
  petition: there only focus in the list counts, not hover). Once they leave, the gaps
  close up. The event cards are one more group in that list, after the petitions, and follow the same rule: a new
  card takes the first free entry of its group at once, and a new petition never seats in front of an entry on show while
  the pointer is in the list. The seating rule is `slotPetitions()` in `src/core/petitionSlots.ts`.
- Lines cut short on screen keep their full text as a tooltip.
- The build queue keeps a slot for each of its 5 sites while any site is queued; a free slot says so. With the queue empty it is one line instead (§14).
- The Petitions and events tile keeps a fixed-height tile whether or not any are open, so
  Buildings never moves when one opens.
  On the dashboard the tile keeps its height and expanded entries scroll inside it. Collapsed entries are compact (a line and 2 px of gap), so a tile shows five of them at once at every width. Measured in the page at 1440×900, 1000×700, 390×844 and 320×568 with a realm that had 4 petitions and 2 event cards open: a collapsed entry is 32 px high with a mouse and 46 px on a touch screen (the line itself 30 and 44 px); five entries fit whole in the tile (199 px on the dashboard, 257 px on a phone), where the old cards showed one row of cards or one card; the Petitions, Buildings, Army and Chronicle tiles are exactly the same height as on the build before one-line entries, the page never scrolls on the dashboard, and nothing runs sideways.
- A building's button is short ("Build", "Build 3", "Upgrade") and keeps its size and place; the cost is a line
  of its own that wraps in the row's text, never cut (§14), so a row's height follows its cost line. A locked row
  or one at its max has no cost line (the button says what it needs, or that it is built), so such a row grows by that line
  when it unlocks. This is the one deliberate change of size in a row; the tile scrolls inside itself, so nothing else moves.
  Measured in the page (headless Chromium, the built page) on the Civil tab at 2270, 1440 and 1000 px with a mouse and at
  390 and 320 px with touch, with each row's cost line set to the worst the game can write (five goods all short and a five-digit
  work figure, 3 to 6 lines): no cost line is cut or outside its row, the button's text is whole (30 px high with a mouse, 44 px
  with touch), and the page never scrolls sideways.
- A command's button keeps its place and a short label; a long blocked reason (what it needs, queue full, a cap) wraps inside the button.
- The People tile keeps a row for every job, then soldiers, recruits, the idle and the sick. The Idle row's tooltip gives the reason ("No free work places.", or the food reason when mill, bakery or orchard places stand empty; §4). Under the rows is a one-line hint, "229 idle: no free work places. Build more." (or "N idle: Mills, Bakeries and orchards wait on food. Build more Wheat farms."), shown when idle people are over 10% of the population (`IDLE_HINT_SHARE`, `idleHint()` in `src/core/people.ts`); with no hint due the line keeps its place, hidden, so the tile never changes height. It is cut with an ellipsis in a narrow column and keeps its whole text as a tooltip. Under the hint is a plague line of two one-line rows (§12; a row too long is cut short with its whole text as a tooltip), the same height with or without a plague: "No plague." or, while one runs, in the warning colour (that row only), "Plague: 113 sick, 4 years left." (the years left rounded up), then always "A Well or a Chapel halves the next one." Collapsed, the heading says "People · plague, 113 sick"; nothing is added with none.
- The Rivals tile keeps its three cards, each with the same lines and buttons whatever is known: an unknown fact says "?", a button that can't be pressed keeps its place and says why, and a conquered rival's card is taken by its replacement at once. On the narrowest dashboard (1000 to 1139 px) the column is about 190 px wide, so the four buttons take a row each, one line high, and a card is taller there (about 330 px against 287 px); each size is steady at its width. It sits at the top of the scrolling column, so it never changes the size of another tile.
- The Army tile keeps a row for every unit type, a Wall line and the alert line (not shown when no invasion is announced; §14 item 8), and its training list a fixed height of its own that scrolls inside (the list is hidden while nobody is training).
  Its count line wraps in a narrow column and always keeps two lines, so it never changes height. On a short window the tile scrolls
  inside itself and the Chronicle keeps room for its filters and a few lines (11em).

## 15. Art

- **Pixel sprites,** static in the first build: no walking villagers, no
  animation.
- **One tile size:** 16 × 16 px. Buildings are one tile.
- **One palette** of 16 colours, shared by every sprite:

  `#1a1c2c #5d275d #b13e53 #ef7d57 #ffcd75 #a7f070 #38b764 #257179`
  `#29366f #3b5dc9 #41a6f6 #73eff7 #f4f4f4 #94b0c2 #566c86 #333c57`
- **Transparent background,** PNG, no metadata naming a machine, user or tool
  account.
- **Sprite set:** House, Wheat farm, Apple orchard, Hop farm, Horse pasture, Woodcutter's camp, Mill, Bakery, Brewery, Mine, Blacksmith, Quarry,
  Storehouse, Tavern, Chapel, Market, Well, Barracks, Fletcher, Armory, Stable, Wall, building site, villager, ground and tree. Ground is the
  one full tile: it is the background the others stand on.
- **Source:** each sprite is drawn as text in `src/art/sprites.ts` (one
  character per pixel: a palette index 0–f or "." for transparent);
  `npm run sprites` writes the PNGs to `src/art/sprites/`, and a test checks
  the files still match their grids, the palette and the rules above.

### Where sprites show

- Each building's sprite stands at the start of its row in the Buildings tile
  (§14), scaled × 2 with nearest-neighbour scaling so the pixels stay sharp.
  It is decoration: the row's text names the building.
- The village picture (a banner of ground, trees, a road and one sprite per
  building) is gone: it couldn't show a true count at a glance. The ground,
  tree, villager and building site sprites stay in the set for later use.

## 16. Untested numbers

Everything above is untested. The balance runner (§18) must check at least:

1. Job sort: whether "food first, × 1.1" keeps a realm fed without idle
   piles, and whether builders starve the woodcutters of people.
2. Wood: whether basic buildings, granted petitions and commands together
   ever stall the queue on wood for good.
3. Mood: the term weights, the 0.5 per second drift, and the realm-size term
   (a refuse-all realm should end fallen or stagnant; a grant-when-affordable
   realm should never stall).
4. Petitions: shortage thresholds, backer growth, the 5-year cool-off and
   the grant and refuse mood swings; the factions' demands (−1 mood per level, 10 years to calm, §8), the
   20-year wait before a strike and the 5% margin between `grant-all` and `judged`.
5. Apples (worth 2 food, 1/s per orchardist, 2 places per Apple orchard, eaten after bread and before grain, stop at the cap; +5 mood for each kind of food eaten beyond the first), bread (worth 5 food, 1 baker per Bakery), stone (0.4/s per quarryman, 3 places per Quarry, the Wall at 30 × 2ⁿ⁻¹ stone), hops (0.5/s per hopper, 2 places per Hop farm, stop at the cap), horses (0.1/s per herder, 2 places per Horse pasture, stop at the cap), ale (0.5/s per brewer, 1 place per Brewery, stop at the cap; 0.25/s per Tavern serving it, +10 mood), tools (+50%, 10-year wear), Tavern reach and supply, the Chapel's reach (40 people) and lift (+10).
6. Storehouse caps and costs, the event mix and the event cards' costs (§12): a policy that pays for cards
   whenever it can should never stall. The disasters (§12): the toll and shares, the 15% and 30% sick, the
   drought's 25% and 60%, how often they come (each of the ten events is equally likely, so half the rolls are disasters), and that a realm that grants
   what it can never stalls with them, and 8 hours away on seeds 1 to 5 never ends fallen.
7. The Army (§21): the making times and inputs, the 0.1 gold/s upkeep (charged once a Market stands, #164), the Market's 1 gold/s and the gold cap, the counter
   multipliers and the armour bonus.
8. Invasions (§22): the 60 s cadence and 30 s warning, the grace years, the strength formula and
   early cap, the Wall's +20%, the losses and loot, and whether a realm with no army survives
   them without stalling (§18 *defend*).
9. Rivals (§23): the levels' start units, ceilings and growth, the 70% win chance the `conquer`
   policy waits for, the loot (10 per soldier) and the 1.25 step per conquest, and whether the first
   conquest lands on every seed (§18 *conquer*) while Lands and Countries start out of reach.

## 17. First build scope

A playable web build of §3–§15 with save and time away. Nothing in §20 is in
it. The Army (§21) was added after it (#156), invasions with the Wall (§22, #157), and the rivals (§23, #158).

## 18. Tech

- Vite + TypeScript, plain DOM; no game engine.
- Simulation separate from UI: a pure `tick(realm, dt)` in `src/core/**`, so
  balance can be tested and time away simulated without rendering. RNG only
  through `src/core/rng.ts`.
- Unit tests on the simulation (Vitest).
- `npm run sim` plays a run headless with a named petition policy (grant all,
  refuse all, grant when affordable) and prints people, mood and stores per
  year (`--years N`, `--seed N`, `--policy NAME`; default 100 years on seed 1
  with `grant-affordable`; the others are `grant-all`, `judged`, `refuse-all`, `defend` and `conquer`),
  to compare balance changes run against run. The lord only answers
  petitions, once a second: grant when affordable grants a petition once the
  stores hold its cost; no commands are given. Under the table it says how the
  run ended: fallen, stalled (20 years with no new building, Storehouse level
  or population peak, the Wall's levels counting as buildings, and the people not climbing back either: a realm 2% or more above
  its number 20 years before is recovering from a loss, not stalled) or never stalled; how many
  invasions were repelled and how many lost (§22); and how many rivals were conquered and the year of the first (§23).
- **`judged`** answers petitions by what the realm needs (§8), once a second, in order of backers (the most first, so the bigger side wins a conflict): it grants a petition when its cost is in store and refuses one the realm does not need. It always needs the Mill, Bakery, Blacksmith, Tavern and Chapel (food, tools and mood); a Mine only while ore is under a tenth of its cap; the Storehouse only for its first two levels (a later level only holds more of what is already in store).
- **`defend`** is `judged`'s petition answers plus commands (§9, §21, §22), once a second: once
  affordable, order a Barracks, then once it stands a Quarry, a Fletcher and an Armory (when its Blacksmith stands); keep
  training the unit that counters the announced invasion's most numerous type while its weapons
  are in store (cavalry, when none is announced and a horse, a sword and a Stable are there, else any unit with weapons in store), as long as soldiers are
  under one sixth of the population; keep the soldiers paid (§21): once a Barracks stands, order a Market when none stands and another whenever the soldiers' upkeep is over what the Markets bring in (1 gold/s each, one site at a time); and raise the Wall a level whenever it can be ordered and paid; once the Wall's first level stands, order a Horse pasture and then a Stable (once each, paid for) so that cavalry can be trained.
- **`conquer`** is `defend` (so also `judged`'s petition answers) plus the rivals (§23), once a second: scout a rival whose facts are
  missing or more than 5 years old (when 100 grain is in store after the 40); and attack a rival whose scouted win
  chance is at least 70%, plundering it while gold is under 30 and the rival has not been
  plundered, conquering otherwise (a rival in the list is tried in order, one action a second at most).
  It never pays tribute: with a Market the gold is always there, and a rival paid off to peace keeps its full
  army, so a `conquer` that bought peace with every hostile rival it could not beat made its first conquest in
  year 96 on seed 3, past the window below, and met the Lands with an army the gate (§23) says it must not have.
- Every policy also answers the open event cards (§12), once a second: it pays for the option that is not
  the default when the stores hold its cost, and otherwise leaves the card to its default. The disasters are among them, so
  every run includes fires, floods, droughts, plagues and collapses; no policy builds a Well (a command, §9), so the runs
  measure a realm with no preparation but the Storehouse and the Blacksmith.
- Its table shows the seven core goods (grain to tools, bread and stone included). The other policies give no commands,
  so they never build an Army or a Wall and face every invasion with no defence (§22). `grant-all` and `judged` are compared in §8 *Balance*.
- Balance checks on the runner (§16): grant when affordable never stalls over
  100 years on seed 1, invasions included; refuse all ends fallen or stagnant. As §7 expects, a
  refusing realm stalls near 290 people, which takes it about 280 years, so
  that check runs 400 years (with the disasters of §12 it stalls sooner, but still after 80 years). `judged` and `grant-affordable` never stall over 200 years on seeds 1–5, and `grant-all` ends at least 5% behind `judged` in people at year 200 (§8 *Balance*). `defend` repels more invasions than it loses over its first
  60 years on seed 1; `conquer` makes its first conquest on every seed 1–5 within 150 years (the runs stop at the end of the year of the first, which can hold a second).
- **Bread balance** (`src/core/bakery.test.ts`, §3, §4): a realm with Bakeries feeds more people per farmer.
  Fed 36 people take 14 farmers with no Mill and 3 with 2 Mills and 4 Bakeries. Run for 4 minutes (240 s) on
  2 Wheat farms (6 farmers working) with nothing to build, 36 people start with no Mill, with 2 Mills and no
  Bakery, or with 2 Mills and 4 Bakeries. On every seed 1–5 the realm with Bakeries keeps 30 or more people, at least
  5 more than the realm with Mills alone, and feeds more people per farmer than either of the others. A Mill without a Bakery saves no farmers.
  The run keeps two cards open for good, so no card, disaster or not, opens during it: the claim is about food, not luck.
- **Chapel balance** (`src/core/chapel.test.ts`, §7, §8): mood is better with Chapels than without. A `judged` run of 100 years on seeds 1–5 is played twice, once as it is and once with the Chapel petition dropped unanswered (no refusal, so no demand or mood drop of its own): no seed ends its mean mood lower, and the mean over the five is at least 1 point higher. Measured (mean mood over the 100 years, with / without): seed 1 69.1 / 66.4, seed 2 65.7 / 65.7 (no Chapel was ever petitioned for), seed 3 68.4 / 66.8, seed 4 68.1 / 64.8, seed 5 69.6 / 67.6; the means are 68.2 and 66.3. A realm of 120 people with 3 Chapels settles 10 points above the same realm with none. Nothing stalls: `judged`, `grant-affordable`, `defend` and `conquer` still never stall (§8, §18).
- **Market balance** (`src/core/market.test.ts`, §3, §5, §21): a Market brings 1 gold/s and stops at the gold cap; upkeep and desertion run once one stands and not before; a realm whose Markets cover its soldiers loses none. `defend` orders its Markets (§18) and over 100 years on seeds 1–5 never stalls and never has a soldier go unpaid (a test checks 100 years every second; 200 years checked the same way on seeds 1–5 for `defend` and `conquer`); at year 200 it holds 56 to 62 soldiers on 6 to 7 Markets with the gold store at its cap, so the first pass leaves gold to spare. Measured with `npm run sim -- --policy defend|conquer` (100 years, seeds 1–5; people at year 100 and invasions repelled/lost, before the Market / with it): `defend` 178, 157, 175, 185, 185 people and 9/1, 8/2, 8/1, 10/0, 9/0 before, 176, 152, 175, 180, 179 and 9/1, 8/2, 8/1, 10/0, 9/0 with it: the same invasions, 1 to 6 people fewer from the wood the Markets cost. `conquer` 153, 182, 256, 217, 201 before and 172, 216, 242, 294, 260 with it; neither policy stalls on any seed (§16). The first conquest comes in years 55, 72, 66, 61 and 59 (before: 52, 51, 66, 62, 68), inside the window of §23, and a Land is still out of reach at that moment. Over 200 years `conquer` conquers 4, 7, 5, 8 and 5 rivals (before: 2, 3, 4, 5, 4) and never stalls on seeds 1–5, nor does `defend`. Seed 4 once read as stalled at year 171: two lost invasions after year 140 cut its people from 410 to 364 and it climbed back over the next 40 years, so no new peak came for 20 years while the realm grew by 10%; the stall check now counts a realm 2% or more above its number 20 years before as recovering (§16, §18 *Tech*), and a test shows it still stalls a flat or sinking realm. A larger army share for `conquer` (a quarter of the people instead of a sixth) was tried and dropped: it removed the stall but seed 1 then lost more invasions than it repelled over 100 years (3 repelled, 5 lost). The balance numbers for the Market are the first pass: 100 wood and 1 gold/s per Market, so a Market pays for 10 soldiers and costs the wood of 4 Houses.
- **Quarry balance** (`src/core/quarry.test.ts`, `src/core/invasion.test.ts`, §3, §5, §22): a Quarry's quarrymen dig 0.4 stone a second each (1.2 for a full Quarry) and none once the store is at its cap; the Wall costs stone and wood and needs a Quarry as well as a Barracks; `defend` orders a Quarry as soon as its Barracks stands and over 60 years on seeds 1–5 always has a Quarry and a Wall by then. The Wall's cost was first 40 × 2ⁿ⁻¹ stone and was cut to 30 × 2ⁿ⁻¹, the ore it replaces, because at 40 the first level came 9 to 16 years after the Barracks (3 to 13 with ore) and four seeds ended year 100 at Wall level 3 instead of 4. Measured with `npm run sim -- --policy defend|conquer` (100 years, seeds 1–5; people at year 100 and invasions repelled/lost, main without the Quarry → now): `defend` 176, 152, 175, 180, 179 people and 9/1, 8/2, 8/1, 10/0, 9/0 → 182, 156, 176, 185, 187 and 8/2, 8/2, 7/2, 9/1, 8/1: a few more people and one more invasion lost on four seeds, since the first Wall level comes up to 12 years later than with ore (years 37, 39, 48, 34, 39 against 29, 27, 49, 30, 33; the Quarry waits for people, who are sorted into it after the miners, §4), though every seed still reaches Wall level 4 by year 100, as before. `conquer` 172, 216, 242, 294, 260 → 182, 241, 225, 343, 275, first conquests in years 55, 72, 66, 61, 59 → 56, 68, 59, 56, 64, still inside the window of §23. Over 200 years `defend` and `conquer` never stall on seeds 1–5 (`defend` 339 to 378 people, 20 to 22 repelled and 1 to 2 lost; `conquer` 4 to 8 conquests). `grant-affordable` builds no Quarry and is unchanged. The numbers are a first pass: 60 wood and 1.2 stone a second per Quarry, the Wall at 50 wood and 30 stone a level.
- **Hop farm balance** (`src/core/hop.test.ts`, §3, §5): a Hop farm's hoppers grow 0.5 hops a second each (1 for a full Hop farm) and none once the store is at its cap; the Brewery's brewers are the only users of hops (*Brewery balance*). No policy of the runner (§18) builds a Hop farm, and the realm's RNG is untouched by hops, so `npm run sim` prints the same table as before the Hop farm. To measure the Hop farm itself, a test plays 100 years of `grant-affordable` on seeds 1–5 twice, once as it is and once with two Hop farms ordered as soon as they can be paid for (60 wood in all): people at year 100, without / with, are 190 / 196, 193 / 207, 195 / 205, 195 / 211 and 200 / 200 (before the Brewery existed the same farms cost up to 6% of the people; the Brewery petition, §8, now gives the hoppers' hops a use), so the farms cost no people on any seed (the test allows a tenth fewer), since hoppers are sorted into their places after every other job but before the idle and the second round of farmers (§4), so they take only people who would otherwise do nothing; the hop store peaks at 491, 562, 37, 562 and 548 hops (seed 3 grants its Brewery petitions early enough to brew nearly all of them), at least the 30 that open the Brewery petition. The numbers are a first pass: 30 wood and 0.5 hops a second per hopper, 100 hops at Storehouse level 0.
- **Brewery balance** (`src/core/brewery.test.ts`, `src/core/tavern.test.ts`, §3, §5, §7, §8): a Brewery's brewer brews 0.5 hops a second into 0.5 ale (the hoppers' 0.5 hops a second keep one brewer going, so a Hop farm keeps two Breweries), only from hops that exist and only ale that fits under the cap (at the cap just what the Taverns at work use), and a supplied Tavern serves ale at 0.25 a second for +10 mood on top of its own +20: a Tavern with ale lifts the people it serves by 30, not 20 (unit-tested with 2 Taverns serving 60 people: the mood target is exactly 10 higher with ale than without, the Taverns term unchanged). The Brewery is petitioned for once a Hop farm stands, 30 hops have piled up with no ale and a Tavern lacks one, and only while every brewer place is filled: a first run asked for a Brewery per Tavern, 15 of them on seed 5, since the realm has too few spare people to staff even one, so the empty-place rule (the Mine's rule, §8) was added. Brewers are sorted before hoppers (§4), so two spare people make a pair that keeps one Brewery in ale. `grant-affordable`, `defend`, `conquer` and `judged` build no Hop farm, so none builds a Brewery or brews ale, and `npm run sim` (100 years, seeds 1–5, all four policies, 20 runs) prints exactly the same table, verdict, invasions and conquests as before the Brewery (checked line for line against `main`). To measure the Brewery itself, a test plays 100 years of `grant-affordable` on seeds 1–5 twice, once as it is and once with a Hop farm and a Brewery ordered as soon as they can be paid for (the petition then opens and is granted for more as Taverns come): people at year 100, without / with, are 190 / 182, 193 / 208, 195 / 213, 195 / 205 and 200 / 212 (4.2% fewer on seed 1, 5% to 9% more on the other four; the test allows a tenth fewer), the mean mood over the 100 years 68.6 / 69.3, 64.9 / 73.3, 68.2 / 70.9, 68.6 / 71.5 and 68.8 / 72.8 (no seed ends lower), with 1, 2, 3, 1 and 2 Breweries standing at year 100 and at most 16, 25, 9, 14 and 27 ale in store, since the realm is people-poor and a brewer takes only spare people. The ale store never goes below 0 nor over its cap in any second of those runs. The numbers are a first pass: 60 wood, 0.5 hops to 0.5 ale a second per brewer, 0.25 ale a second per Tavern and +10 mood.
- **Apple orchard balance** (`src/core/orchard.test.ts`, §3, §4, §7): an orchardist picks 1 apple a second (worth 2 food), so an Apple orchard (2 orchardists) feeds 8 people against a Wheat farm's 9 (3 farmers) and a Bakery's 10, and 36 people need 14 farmers with no orchard, 8 with 2 orchards and 2 with 4. The orchardists are sorted before the farmers (§4), so the farmers shrink to the rest: more people are fed per farmer. Measured two ways. First, 36 people in 7 Houses on 2 Wheat farms (6 farm places) for 24 s, the second before the first random event (§11) (which otherwise pours grain into the plain realm), with mood held at 60 and no petition waiting: with no orchard 34 people are left on every seed 1–5 (hunger 2.0 and rising, 5.7 people per farmer); with 2 orchards all 36 are fed on the same 6 farmers (6.0 per farmer, hunger 0). Second, 100 years of `grant-affordable` on seeds 1–5 played twice, once as it is and once with two Apple orchards ordered as soon as they can be paid for (60 wood): the mean over the 100 years (read once a year) of people per farmer is 4.00 / 6.39, 3.35 / 5.64, 3.21 / 7.01, 3.61 / 6.34 and 3.24 / 6.51 (without / with), higher on every seed, and with 4 orchards 9 to 12. The realm at year 100 is not richer: with orchards it holds 185, 185, 188, 192 and 186 people against 190, 195, 195, 190 and 200 (the test allows a tenth fewer), because by then Bakeries (§3) feed everyone and the orchards stand idle with a store of about 600 apples, so the orchards are worth most in a young realm, before bread. Every eating rule is unit-tested: bread, then apples, then grain, in whole seconds and in part-seconds (a quarter-second step takes a store's last 0.05 bread and then the apples before any grain, and four quarter-seconds equal one second), a zero step, and stores that never go below 0 or over their cap. No policy of the runner (§18) builds an Apple orchard, so a policy run differs from `main` only through the variety term (§7), which lifts a realm eating bread and grain together by +5: `npm run sim` (100 years, seeds 1–5, people at year 100, `main` → now): `grant-affordable` 190, 193, 195, 195, 200 → 190, 195, 195, 190, 200; `judged` 196, 196, 203, 212, 203 → 196, 197, 203, 211, 207; `defend` 182, 156, 176, 185, 187 → 180, 156, 181, 184, 185, invasions repelled/lost 8/2, 8/2, 7/2, 9/1, 8/1 → 9/1, 8/2, 7/2, 9/1, 9/0; `conquer` 182, 241, 225, 343, 275 → 197, 241, 225, 304, 296, first conquests in years 56, 68, 59, 56, 64 → 45, 68, 59, 59, 54. No seed of any of the four stalls, and the first conquest stays inside the window of §23. The numbers are a first pass: 30 wood, 1 apple a second per orchardist, 2 food an apple, +5 mood for each extra kind of food.
- **Horse pasture balance** (`src/core/pasture.test.ts`, `src/core/army.test.ts`, §3, §4, §5, §21): a herder raises 0.1 horses a second (0.2 for a full Horse pasture, 12 a minute) and none once the store is at its cap (horses are raised only into the room under the cap, so none is lost over it, and a store already over its cap, as in a hostile save, is not raised further); a tool makes it 50% faster and the mood slows it like any job. Cavalry needs 1 horse and 1 sword, whole goods, and a cancelled recruit gives its horse back up to the cap (`army.test.ts`). Nothing but cavalry training takes horses out (which needs a Stable, #170), so with no cavalry ordered horses pile up. Herders are sorted after the hoppers and before the fletchers (§4), so they take only people who would otherwise do nothing. When it landed no policy of the runner (§18) built a Horse pasture and the realm's RNG is untouched by horses, so `npm run sim` printed exactly the same table, verdict, invasions and conquests as `main` (checked byte for byte, 100 years, seeds 1–5, all four policies, 20 runs); `defend` and `conquer` now build one with the Stable (see below). To measure the pasture itself, a test plays 100 years of `grant-affordable` on seeds 1–5 twice, once as it is and once with two Horse pastures ordered as soon as they can be paid for (60 wood): people at year 100, without / with, are 190 / 192, 195 / 193, 195 / 183, 190 / 208 and 200 / 192 (6% fewer on seed 3, the test allows a tenth fewer), the horse store peaks at 196, 212, 190, 216 and 211, never over its cap (invaders loot a quarter of the horses, §22, and the Storehouse grows). The same two pastures ordered under the other policies, 100 years, seeds 1–5 (people at year 100, without → with): `defend` 180, 156, 181, 184, 185 → 175, 160, 163, 172, 170, invasions repelled/lost 9/1, 8/2, 7/2, 9/1, 9/0 → 7/2, 5/4, 5/4, 6/3, 6/3; `conquer` 197, 241, 225, 304, 296 → 200, 232, 246, 205, 210, first conquests in years 45, 68, 59, 59, 54 → 74, 63, 81, 71, 79, with 3, 4, 3, 6, 5 conquests → 3, 4, 4, 3, 3 by year 100. No seed of either stalls and `conquer` still conquers on every seed; the pasture costs a realm two or four spare people for its herders and so some soldiers, which is why the first conquest slips by up to 22 years. The numbers are a first pass: 30 wood and 0.1 horses a second per herder, 100 horses at Storehouse level 0.
- **Stable balance** (`src/core/stable.test.ts`, `src/core/army.test.ts`, §5, §18, §21): the Stable costs 70 wood and 50 work, needs a Barracks, employs no one and is a command only, with a flat price. Cavalry can be ordered only with a Stable, a Barracks, a sword and a horse, and the sword and horse are taken at once like any weapon (`army.test.ts`, `stable.test.ts`); the counters of §21 are unchanged and tested with cavalry (x1.5 against archers and crossbowmen, x0.67 against spearmen and halberdiers). The four policies that give no commands (`grant-affordable`, `grant-all`, `judged`, `refuse-all`) print exactly the same table as `main` (checked byte for byte, 100 years, seeds 1–5, 20 runs). `defend` and `conquer` order a Horse pasture and then a Stable once the Wall's first level stands, and train cavalry when no invasion is announced and the goods are there, else the unit that counters the announced invasion's biggest type. Cavalry is then trained on every seed (first cavalry in years 38–57 under `defend`, 42–55 under `conquer`; 9–13 cavalry at year 100 under `defend`, 10–25 under `conquer`). 100 years, seeds 1–5, `main` → this change: `defend` people 180, 156, 181, 184, 185 → 177, 157, 178, 184, 182, invasions repelled/lost 9/1, 8/2, 7/2, 9/1, 9/0 → 9/1, 8/2, 7/2, 9/1, 8/1; `conquer` people 197, 241, 225, 304, 296 → 240, 222, 323, 315, 278, first conquests in years 45, 68, 59, 59, 54 → 51, 65, 54, 55, 66, with 3, 4, 3, 6, 5 conquests → 4, 4, 5, 6, 5 by year 100. No seed of either stalls and `conquer` still conquers on every seed within the window of §23. The numbers are a first pass: 70 wood and 50 work.
- **Job-sort balance** (`src/core/jobFlap.test.ts`, §4 *Jobs*, §7): the sort sizes the millers, bakers and farmers from a held band that follows a falling mood at once and a rising one only 1 point past the edge, so a mood on an edge can't flip the crews. 11 people on a Mill, 2 Bakery places and spare farm places sort 9 farmers, 1 miller and 1 baker at the Joyful speed and 8, 1 and 2 at the Content speed, so a mood alternating 79.9 and 80.1 changed the crews every second; held, it gives one crew at the edges 80, 50 and 25, and from 6 to 60 people with the mood wobbling inside 79.1 to 80.9 (tests). The held band is never faster than the mood's own band at any mood (tested at every quarter point), which is what keeps food covered; 36 people at a mood of 48.5 are sized at the slower speed at once and never fall short of food in 60 s. On `conquer` seed 1 the first 200 s of `main` show the flap itself: 12, 11 and 12 farmers at moods 49.6, 50.2 and 49.7 with nothing else changed, and 12, 12, 12 now. 150 years of `grant-affordable` on seeds 1–5, one seed per test, count the turn-rounds of the farmers, millers or bakers within 5 s while no building, queued site, person or whole tool changes (the measure of the ticket), also holding a drought or plague starting or ending and a building site starting or stopping being worked, each of which really moves the crews; the sort's own held band is not held. On `main` that finds 3 (seed 2: a farmer and a miller at second 1021, mood 49.6, on the edge; seed 3: a farmer at 478, mood 79.8) and 1 on this branch (seed 3 at 478, where the mood falls under 80 and the sort drops from Joyful to Content at once, a real change of band; it does not return). Without holding drought, plague and site status `main` finds 5 (seed 2: farmer 1, miller 2; seed 3: farmer 1; seed 5: farmer 1) and the branch 3 (seed 2: a drought starts at 150; seed 3: as above; seed 5: a site stops and starts at 125–126, mood 47), none of the branch's on an edge; the ticket's 10 to 16 reversals a seed came from a looser probe and are not reproduced by its stated conditions (the flap needs a mood that sits on an edge). `npm run sim` (100 years, seeds 1–5, people at year 100, `main` → now): `grant-affordable` 190, 195, 195, 190, 200 unchanged; `grant-all` 190, 196, 185, 200, 195 unchanged; `judged` 196, 197, 203, 211, 207 unchanged; `refuse-all` stalls on seed 1 (year 95) on both, 126, 134, 145, 132 unchanged; `defend` 177, 157, 178, 184, 182 → 172, 157, 180, 180, 182; `conquer` 240, 222, 323, 315, 278 → 211, 328, 323, 313, 278, with first conquests in years 51, 65, 54, 55, 66 → 63, 51, 54, 43, 66, all inside the window of §23, and invasions repelled/lost on `conquer` 8/2, 5/3, 7/3, 7/2, 5/2 → 4/4, 5/2, 7/3, 7/3, 5/2 (seed 1 is a chaotic divergence from `main`: its first minutes sort a little differently, the mood is 43.5 at year 20 (64 on `main`), the Barracks comes later and it holds 211 people (240 on `main`), so two early invasions land first; seeds 1 to 10 total 62 repelled and 22 lost on this branch against 66 and 20 on `main`, with 7 of the 10 seeds identical, so that test asks for repelled at least lost on every seed and more repelled than lost over the five). No seed of any policy stalls that did not before. 8 hours away on one seed takes 2.14 s on `main` and 2.15 s now (medians of three).
- **Disaster balance** (`src/core/disasters.test.ts`, `src/core/fallen.test.ts`, §12): grant when affordable never stalls over 100 years
  on seeds 1 to 5, disasters included; 8 hours away on seeds 1 to 5 never ends fallen, even from a single person
  (the floor holds); and each disaster's preparation or answer measurably lowers its damage: Wells and fighting for a fire, sandbags and the
  Storehouse for a flood, channels and a Well for a drought, tending and a Well or a Chapel for a plague, shoring up and a Blacksmith for a collapse.

## 19. Next systems

After the playable build, ordered by how much they add to the endless loop:

1. **Research.** Scholars produce research points that unlock techs
   (farming, building, civic), such as better Houses that hold more people.
2. **Citizen tiers.** Peasants → artisans → scholars, each needing more goods
   and unlocking better jobs and new petitions.
3. **A village picture** again, once it can show the true counts, with walking villagers.
4. **The parked systems** (§20), each decided and redesigned here first. The Army (§21), invasions with the Wall (§22), the rivals (§23) and the Market (#164) and the Stable (#170) are done.

### Future upgrades (not planned)

Parked ideas, kept for reference. Not on the roadmap and not in the first
build; picking one up means designing it here first.

##### Ruler ageing and succession (#58)

The prototype's prestige reset:

- The ruler starts at 45, ages one year per game year and dies at 70.
- Succession halves food, wood, iron, gold and field soldiers. Garrisons,
  buildings, people, traits, sites and conquered land are kept.
- Legacy +1 per succession adds +10% to all production, tax included.
- The heir starts at age 20–29.
- **Shrine** resource site: ruler lives +5 years. Left out of the site pool
  until this ships.
- Known issue: +10% production per heir isn't worth losing half your stores.
  It needs heir traits, dynasty perks (#37), or a choice of heir.

## 20. Parked

Rivals, raids, world map, traits, market and trader are not in the new
game. They are kept below **word for word** from the previous design, to be
decided after the playable build. Only their heading levels changed; the §
numbers inside them point to the previous design's sections, not this one.
The Army was parked here too and is now designed anew in §21; where the text
below says "Army" or "§6", read §21. Raids were parked here as well and are
superseded by §22 *Invasions*: where the text below says "raid", read §22. Rivals and
their Battle are superseded by §23 *Rivals*: where the text below says "rival", "scout", "plunder" or "battle", read §23; the map
and traits below still speak of rivals on a map.

### 7. Rivals

Superseded by §23 *Rivals* (#158): the Rivals and Battle text of the previous design, with its scouting
levels and its map, is gone from here. Where the text below says "rival", "scout", "tribute", "plunder" or "§7", read §23.
The world map and traits below still refer to rivals on a map; the game has a list, no map.

### 8. World map

The world is a graph of named places joined by roads, not a tile grid. It's
drawn as a simple node map: settlements are squares, resource sites are
circles, ownership is shown by colour, and unexplored places are marked "?".
Clicking a place shows its details and actions. Everything that happens on the
map is also written to the Chronicle.

#### Places

- **Settlements:** your capital and rival capitals.
- **Resource sites:** land that gives a bonus while you hold it.

| Site | Bonus while held (richness 1) |
|---|---|
| Fertile plain | +3 food/s |
| Forest | +2 wood/s |
| Iron mine | +1 iron/s |
| Gold vein | +1.5 gold/s |
| Horse pasture | Allows cavalry: supports 10 cavalry |
| Stone quarry | Building costs −10% |

Each site has a richness of 1–3 that multiplies its bonus. Sites farther from
your starting capital are richer.

#### Visibility

You can see every place within one road of something you hold. Places further
out show as "?" until you scout them (15 gold) or claim a neighbouring place.
Scouting a place is separate from scouting a rival (§7).
Rival capitals are the exception: every one is shown by name and owner colour
from the start, but what's inside is known only from scouting (§7).

#### Claiming and holding sites

- **Adjacency:** you can only claim, attack or plunder places that share a
  road with your territory.
- **Unclaimed site:** claim it by stationing a garrison of at least 2 soldiers.
- **Bandits:** some unclaimed sites are guarded by bandits (a power value).
  Clear them with a battle first, then station a garrison. A bandit camp holds
  loot worth 2× its power in total (40% food, 30% wood, 10% iron, 20% gold,
  rounded down), taken up to the army's carry capacity (§6). Cleared camps
  don't come back, so they are the early practice target.
- **Rival-held site:** attack its garrison (battle, §7). If you win, the site is
  yours and you must station a garrison.
- **Garrisons cost you.** Garrisoned soldiers still eat and get paid but don't
  fight in your field army. Holding more land makes your capital weaker; that's
  the central trade-off of the map.
- **Withdraw:** pull the garrison back into the field army; the site becomes
  unclaimed.
- **Annexed sites:** when you conquer a rival capital, its sites come with a
  militia garrison of 2 drawn from the annexed people.

#### Marching

Every attack starts at your capital and has to travel to the target and back.

**Road length.** Each road has a fixed length in years, set by the terrain it
crosses when the map is generated:

| Terrain | Years per road |
|---|---|
| Plain, river | 1 |
| Forest | 1.5 |
| Hills, marsh | 2 |

Roads between two places you hold count half: your own land has good roads and
supply.

**March time** = (shortest path length from capital to target) × army size
factor × speed bonuses × wagon factor

- **Army size factor:** 1 + 0.1 per 20 marching units, wagons included. Bigger
  armies are slower.
- **Speed:** an army marches at the pace of its slowest unit. An all-cavalry
  army marches 40% faster. The Horse lords trait cuts another 25% (minimum 50%
  of base).
- **Wagon factor:** 1.25 if any wagon marches, otherwise 1. It's applied
  after the speed bonuses and their 50% floor, and an army with a wagon doesn't
  count as all-cavalry. Bring wagons for the loot, not the speed.
- **Return:** the army walks home the same way, taking the same time again.

Example: Ashford → Gold vein (plain, 1) → Marsh of Veyl (marsh, 2) = 3 years.
With 30 mixed soldiers (factor 1.1): 3 × 1.1 ≈ 3.3 years there, 3.3 back. With
30 cavalry (−40%): 3 × 1.1 × 0.6 ≈ 2 years each way.

**While marching:**

- The army doesn't defend the capital, so raids on the capital (superseded by §22) face only the
  soldiers left at home.
- Marching units eat 1.5× food (supply lines).
- The target keeps growing (its level's rate, up to its ceiling, §7), so the win chance shown when
  you send the army (known only once scouting has revealed enough, §7) is
  projected to the arrival year.
- You can recall the army at any point. It turns back and takes as long to
  return as it has already marched.

**Why it matters:** holding sites along the way halves those roads, so a chain
of garrisons makes far targets reachable. That gives land a second purpose
beyond its resource bonus.

#### Rivals on the map

- Each rival starts with its capital and 1–2 nearby sites.
- Every few years a rival tries to claim an unclaimed site next to its land.
- Rivals compete with you for the same sites.

#### Endless map

The map grows in rings around your starting capital. When you hold a place on
the outermost ring, a new ring is generated beyond it, with more rivals (ring
base power 1.5× the previous ring, §7) and richer sites. Each new rival rolls
its level by its ring's odds (§7 Levels), weighted towards stronger levels the
farther out it is: ring 1 has no Strong or Elite rivals, ring 4 and beyond no
Weak ones. Every level keeps its ceiling, so each ring's rivals stop growing
too.

### 9. Traits

Traits are realm-wide passive effects. Every trait has an upside and a
downside. You can own many traits, but only the ones in your **3 trait slots**
take effect, so earning more traits gives you more options, not more power.

#### Tiers

Each trait has a tier. The tier sets its trader price, sell price, how often it
is rolled, and how far out rivals start to hold it.

| Tier | Colour (light / dark) | Traits | Trader price | Sell price | Roll odds | Rivals from ring |
|---|---|---|---|---|---|---|
| Common | grey `#5f5a52` / `#c9c2b6` | Fertile valleys, Timber clans | 150–250 gold | 40 gold | 45% | 1 |
| Fine | green `#276b2b` / `#81c784` | Dwarven smiths, Merchant guilds | 300–500 | 75 | 30% | 2 |
| Noble | blue `#1f5fa8` / `#7fb3f0` | Poison archers, Horse lords | 600–1,000 | 150 | 15% | 3 |
| Royal | purple `#7b3fa0` / `#c39be0` | Warrior creed | 1,200–1,800 | 300 | 7% | 4 |
| Mythic | gold `#9a5b06` / `#f0b44c` | Golden age | 2,500–4,000 | 600 | 3% | 6 |

A trait's name is shown in its tier colour wherever it appears (trait panel,
trader, offers, Chronicle), always with the tier name next to it: colour alone
isn't enough for colour-blind players. Every colour meets 4.5:1 contrast on its
theme's background.

Royal and Mythic hold one trait each until the pool grows (§13, §14).

#### Effects

| Trait | Tier | Upside (level 1) | Downside |
|---|---|---|---|
| Fertile valleys | Common | Farmer output +50% | Miner output −25% |
| Timber clans | Common | Woodcutter output +75% | Farmer output −20% |
| Dwarven smiths | Fine | Miner output +100% | Woodcutter output −25% |
| Merchant guilds | Fine | Tax +50% | Soldier gold upkeep +25% |
| Poison archers | Noble | Archers +50% power | Spearmen −20% power |
| Horse lords | Noble | Cavalry +50% power, march −25% | Cavalry upkeep +50% |
| Warrior creed | Royal | Army power +30% | No population growth while at peace with every rival |
| Golden age | Mythic | All production and tax +25% | Rivals gain +2% more power per year (up to their ceiling, §7) |

- A unit-type bonus applies to that unit type's power only.
- Modifiers on the same stat add up: +50% and −20% make +30%.

#### Slots

- Effects and downsides apply only while a trait is slotted. Owned traits
  that aren't slotted do nothing.
- Filling an empty slot is free.
- Swapping a slotted trait for another owned one costs 5 × population gold,
  and that slot then has a 5-year cooldown.

#### Duplicates and upgrades

Gaining a trait you already own gives you a **duplicate**.

- **Upgrade:** spend duplicates to raise a trait's level, up to level 5.
  Level n → n + 1 costs 2ⁿ⁻¹ duplicates (1, 2, 4, 8; 15 in total for
  level 5). Each level adds +25% of the level-1 upside, so level 5 has 2× the
  upside. The downside stays fixed.
- **Sell:** a duplicate sells for its tier's sell price at any time.
- Every sell price is below the lowest trader price for that tier, so buying
  to resell always loses gold.

Slots and the level cap bound the total: at most three traits, each at most
2× its base upside.

#### Earning traits

| Source | How | Reward |
|---|---|---|
| Conquest | Annex a rival capital (§7) | Its trait |
| Milestones | One-off goals: 50 people · hold 5 sites · win 10 battles · Storehouse level 3 · repel 5 raids (superseded by §22) | Pick 1 of 3 rolled traits |
| Challenges | While none is active, one is offered every 15 years with a deadline in years (e.g. stockpile 500 food in 3 years, claim a site in 4 years, repel the next raid). Failing costs nothing. | Pick 1 of 2 rolled traits |
| Market trader | Needs at least one Market. Every 10 years the trader offers 3 rolled traits, each at a random price within its tier's range. | Buy any of them |

- A **rolled** trait picks its tier by the roll odds above, then a trait of
  that tier at random. It can be one you already own, which gives a duplicate.
- A rival's trait is drawn only from tiers unlocked at its ring, so farther
  conquests give better traits.
- Trader prices count against the gold cap (§3): a Mythic trait needs the gold
  cap of Storehouse level 3.
- **Milestones** are checked as the realm changes; "hold 5 sites" joins them
  once sites exist (§8). Several reached at once each pay out.
- **Challenges:** the first can come in year 16, and each later one 15 years
  after the last ended. Only a challenge that can be met is offered: stockpile
  500 food in 3 years needs a food cap of 500 or more and less than 500 in store, and repel the next raid
  (6 years) needs a hostile rival and the raid grace period (§7) to be over. Claim a site in 4 years joins them once
  sites exist (§8). The raid challenge ends with the next raid on the capital:
  repelled meets it, anything else fails it.
- **Offers** wait until the player picks. At most 10 are kept; past that the
  oldest is dropped. The choices of one offer are rolled separately, so two
  can be the same trait.
- **Trader:** opens with fresh stock as soon as the first Market stands, then
  restocks 10 years after each restock. A restock replaces unsold stock.
- Every gain, offer, pick, purchase, challenge result, slot, swap, upgrade and
  sale is written to the Chronicle.

#### Goals panel

Opens from the Goals button at the right end of the status bar (§18), so the
player can check what to work towards from any tab. Text only; it adds no
mechanics and updates as the realm changes, also while open.

- **Next:** the first milestone not yet reached, in table order, with its
  progress: "Next: 50 people (37 / 50)." Once every milestone is reached:
  "Every milestone reached." When building requirements land (§5), the first
  locked building's requirement comes first ("Next: reach 15 people to unlock
  the Barracks").
- **Milestones:** one line each, in table order: "50 people: 37 / 50",
  "win 10 battles: 4 / 10", "Storehouse level 3: 1 / 3", "repel 5 raids: 2 / 5".
  The count is capped at the target. A milestone already paid out shows
  "✓ reached", even if its count later drops.
- **Challenge:** the same line as the Traits panel. Active: "Stockpile 500 food
  by year 19: 320 / 500 food, 2 years left. Failing costs nothing." (the raid
  challenge has no count: "Repel the next raid by year 25: 1 year left. …").
  None active: "None active. The next comes in year 31.", or, once that year
  has come and none can be offered, what it still needs.

### Parts of other sections

Rows and items that belonged to the parked systems, copied word for word from
the sections they were in.

From *Resources*:

| Resource | Produced by | Consumed by |
|---|---|---|
| Iron | Miners (0.4/s each), Iron mines, loot | Spearmen, cavalry, Forges (weapons), Forge, Wall || Gold | Tax (0.25/s per employed worker), Markets (+1/s each), Gold veins, loot | Soldier upkeep (0.5/s each; cavalry 1/s; wagons 0.25/s), training units, buildings, scouting, tribute |
| Weapons | Forges (1 per 5 s each, from 2 iron) | Arm soldiers (§6); lost with soldiers who fall in battle |

(The Weapons row and the soldier upkeep in the Gold row are superseded by §21.)

From *Buildings*:

| Building | Cost | Build work | Needs | Effect |
|---|---|---|---|---|
| Market | 40 wood, 30 gold | 40 | Storehouse level 1 | +1 gold/s |
| Barracks | 50 wood, 20 gold | 40 | 15 people | Trains Spearmen (§6) |
| Archery range | 60 wood, 30 gold | 50 | Barracks | Trains Archers |
| Stable | 80 wood, 10 iron, 40 gold | 60 | Barracks, a Horse pasture held (§8) | Trains Cavalry |
| Forge | 60 wood, 20 iron | 60 | Barracks | Makes weapons (§6): 1 per 5 s from 2 iron |
| Wall (levels 1–5) | 50 × 2ⁿ wood, 15 × 2ⁿ iron | 40 × 2ⁿ | Barracks | Capital defence +20% per level (§7) |
| Defence tower (levels 1–3) | 40 × 2ⁿ wood, 20 × 2ⁿ gold | 40 × 2ⁿ | Wall level 1 | Each level allows one more scout level (§7) |

Barracks, Archery range and Stable are built once each. (The Barracks, Archery range, Stable and Forge rows are superseded by §21.)

| Upgrade | Cost (level n + 1) | Build work | Needs | Each level past 1 |
|---|---|---|---|---|
| Markets (levels 1–5) | 100 × 2ⁿ wood, 75 × 2ⁿ gold | 40 × 2ⁿ | A Market | +0.5 gold/s per Market |
| Forges (levels 1–5) | 75 × 2ⁿ wood, 30 × 2ⁿ iron | 40 × 2ⁿ | A Forge | Armed soldiers +50% (§6) |

From *Time* and *Away time*:

- **Year:** 8 s of game time. Yearly effects (rival growth) apply once per
  year passed.
- **Replayed in full:** the economy, store caps, growth, hunger, construction
  and training (superseded by §21), in the same 0.25 s steps as live play. Rivals grow and refill
  as usual, and stop at their level's ceiling (#78).
- What waited picks up once you're back: a challenge that is due is offered,
  a met one pays out, and the trader restocks if it is due.
- The "Away" Chronicle line sums up the absence: time away, the change in
  each store, people and soldiers, the good events and trader restocks, and
  that the realm was at peace.
- **Waits for the player** (skipped, not saved up):
  - raids (superseded by §22);
  - Plague and Change of heart;
  - challenge offers; an active challenge's deadline pauses, so it has the
    same years left when you return, and it is neither met nor failed until
    then;
  - trader restocks after the first one;
  - unpaid tribute doesn't end the peace (#35).

From *Events*:

| Event | Effect |
|---|---|
| Envoy's gifts | +40 gold |
| Change of heart | A random rival flips between hostile and at peace |

From *Chronicle*:

| Kind      | Lines                                                         |
| --------- | ------------------------------------------------------------- |
| Raids     | Raids on the capital, repelled or not (superseded by §22)     |
| Battles   | Battles won and lost                                          |
| Rivals    | Scouts (with what they revealed), failed scouts, tribute and Change of heart |
| Traits    | Trait gains, duplicates, slots, swaps, upgrades and sales     |

From *Known issues from the prototype*:

1. **Tribute is too cheap.** A one-time 30 gold buys peace until a random
   event flips it. Tribute should be ongoing (gold per year).
2. **Too few traits.** Six traits repeat within a few conquests.
5. **No late-game sink.** Gold and food pile up once the economy is stable.
   Trait trader prices and swap costs (§9) soak up some gold, but not food.
6. **The map is untested.** Garrison sizes, site yields, march time and rival
   expansion rate need a prototype before they can be trusted.
7. **Construction, training and scouting are untested.** (Training and the Army are superseded by §21.) These need the
   balance runner: new building costs, build work and requirements, train
   times, wall bonus, carry capacities and wagon speed (§5, §6); rival level
   odds, power factors, wall and tower ranges, stores, people and refill rate,
   scout costs, fail chances and fact thresholds, the Plunder loss formula
   and repeat penalty, the raid grace period and caps, and bandit loot (§7,
   §8). Builders also take peasants from paid jobs, which adds to the army's
   gold squeeze (#78).

   Construction (§5), checked with the balance runner (#83), seeds 1–5, 200
   years. The scripted player orders one of each building at a time (Barracks
   first, then a Hut when housing is one Hut from full, Storehouse, Market,
   and a Forge and Wall level once it has 10 soldiers), trains before it
   staffs builders, and keeps one builder per 7 people while orders wait.
   - Nothing stalls for good: population and the army still reach new highs
     late in the run on every seed (the last in years 139–200), ending at
     75–105 people and 15–33 soldiers. The longest stretch without a new
     high is 50–79 years for the army and 38–121 for population (before
     construction: 26–102 and 25–96).
   - Milestones come about as before: 50 people in years 24–33 (was 27–30)
     and Storehouse level 3 on seeds 2–5 (as before).
   - The army is smaller (15–33 soldiers against 38–55) and starts later:
     training waits for 15 people and a finished Barracks (about year 10,
     against year 1 before).
   - No seed conquers within 200 years. Seed 4's one conquest (year 33) is
     gone: in the first 80 years army power peaks at 0.35–0.72 of the
     weakest rival's, and an attack needs 1.22 (a 60% win chance). Before
     construction it peaked at 0.79–1.17. Rival levels and power ceilings
     (#78) are what make the first conquest reachable. With them in place, the
     first conquest comes on every seed (§7 Levels).

   Rival levels, flat builds, upgrades and weapons (#78). Levels and
   ceilings alone were not enough: with Huts at 25 × 1.3ⁿ wood, population
   stopped at 120–170, the army at 108–222 power, and conquests came 1–6
   times in 200 years with gaps of up to 132 years. Flat costs for building
   more (§5), with upgrades for doing more, lift population to 330–436 and
   the army to 427–601 power (§7 Levels). Forges used to add +50% army power
   each; at a flat price that stacked without limit (1,800 power from 10
   soldiers), so Forges now make weapons instead (§6).

   Raid grace period and early cap (#84), seeds 1–5, 200 years. The raid in
   year 6 no longer lands, so year 10 opens with 179 wood instead of 167 on
   every seed. Everything the runner tracks past that is unchanged: the first
   conquest in years 30–44, 5–7 conquests, 330–436 people and peak army
   power of 427–601. The scripted player rarely meets a raid early, so the
   cap's effect on a realm under real raid pressure still needs play.
8. **Early attacks are blind.** The win chance needs exact power and unit mix
   (scout level 3, so Defence tower 2), so the first attacks are made without
   it. Intended, but worth checking in play.

From *Next systems*:

2. **Bigger trait pool and trait synergies.** More traits per tier, and some
   pairs of slotted traits combine into a stronger effect (e.g. Dwarven smiths
   + Horse lords → Ironclad cavalry).
5. **Diplomacy.** Alliances, marriages to merge realms, spies.
6. **Rival behaviour.** Rivals fight each other, ally against you, and have
   personalities (greedy, cautious, zealous).

## 21. Army

Soldiers, the buildings that arm them and the unit types that counter each
other (#156). It redesigns the parked Army (§20) for this game. Battles and the Wall
are in §22 (#157). Not here: rivals (§23). The Stable (#170) is in §5 and *Training* below.

**Every number below is a starting value and untested** (§16).

### Goods

Gold, horses and seven weapon goods (§3): spears, bows, crossbows, halberds, swords,
shields and armour. Each has a Storehouse cap equal to Ore's at every level
(§5) and starts at 0. Horses come from the Horse pasture (§3 *Horse raising*) and only cavalry uses them. Gold's income is the Markets' (§5): 1 gold/s each, up to the cap.

### Buildings

The Barracks, Fletcher, Armory and Stable are in the §5 table: build more, a flat cost
each. They are ordered by command only (§9); no petition opens for them (§8).
The Barracks needs a Mine, the Armory a Blacksmith, the Stable a Barracks. The Stable employs no one. The Fletcher employs 1
fletcher, the Armory 2 armourers; the Barracks employs no one (it trains
recruits, below). Fletchers and armourers are sorted into their places after the
miners (§4), and each place speeds up with a tool like any other (§5).

### Making

A fletcher or armourer works at the mood work speed (§7), 50% faster with a
tool, × (1 − s) while starving (§4). A worker makes one good in the time below.

| Good | Made at | Inputs per good | Time |
|---|---|---|---|
| Bow | Fletcher | 2 wood | 5 s |
| Crossbow | Fletcher | 2 wood, 1 ore | 8 s |
| Spear | Armory | 1 wood, 1 ore | 5 s |
| Halberd | Armory | 1 wood, 2 ore | 6 s |
| Sword | Armory | 2 ore | 6 s |
| Shield | Armory | 2 wood | 4 s |
| Armour | Armory | 3 ore | 8 s |

- **Which good:** at each step all the makers of a building work on the one good
  of that building with the smallest stock (a tie goes to the first in the table
  above), skipping a good whose store is full and a good whose inputs are out.
  With nothing to make they idle.
- **Inputs that exist:** like the smith (§5) they use only wood and ore that
  exist that second (the store plus what is cut and dug) and stop at the cap, so
  no store goes below 0 and nothing is lost to the cap. The wood and ore are
  shared in the order smiths, fletchers, armourers.

### Units

| Unit | Needs | Base power | Upkeep | Special |
|---|---|---|---|---|
| Spearman | 1 spear | 2 | 0.1 gold/s | — |
| Archer | 1 bow | 2 | 0.1 gold/s | +25% when defending |
| Crossbowman | 1 crossbow | 3 | 0.1 gold/s | — |
| Halberdier | 1 halberd | 3 | 0.1 gold/s | — |
| Swordsman | 1 sword, 1 shield | 3 | 0.1 gold/s | — |
| Cavalry | 1 sword, 1 horse | 4 | 0.2 gold/s | Needs a Stable |

Cavalry needs a horse, a good from the Horse pasture (§3 *Horse raising*), as well as a sword: a horse is a whole good, so
the Train button for it says "Needs horses: 0 / 1" until one is in store, and a cancelled recruit gives its horse back, up to the cap. Cavalry
is in the table and the counters, and rivals of the horse style field it (§23); the player can't train it
until a Stable stands (§5, *Training*).

### Counters

Against a type it beats a unit fights at ×1.5, against a type that beats it at
×0.67, and against any other (its own type included) at ×1.

| Unit | Beats | Is beaten by |
|---|---|---|
| Spearman | Cavalry | Archer, Swordsman |
| Archer | Spearman, Halberdier | Swordsman, Cavalry |
| Crossbowman | Swordsman, Halberdier | Cavalry |
| Halberdier | Swordsman, Cavalry | Archer, Crossbowman |
| Swordsman | Archer, Spearman | Crossbowman, Halberdier |
| Cavalry | Archer, Crossbowman | Spearman, Halberdier |

Every type beats at least one and is beaten by at least one, no two types beat
each other, and none beats all the others (a test checks this).

### Army power

A unit's **effective power** is its base power (+25% for an Archer when
defending) × its average multiplier weighted by the enemy's mix of types; an
empty enemy mix gives ×1. **Armour:** each whole armour in store equips one
soldier, handed out in table order (Spearmen first) like tools (§5), never used
up; an armoured soldier fights at ×1.25. The army's power is the sum over its
soldiers. This is the pure function `armyPower(units, enemyMix, {defending, armoured})`
that invasion battles (§22) use.

### Training

- **Ordering** (the Army tile, §14): ordering a unit takes its weapon or
  weapons from the store at once, and one person (below); after 5 s it is a
  soldier. It needs a Barracks standing, its weapons in store (whole goods) and
  room in the queue.
- **One shared queue** holds at most 10 recruits. Each Barracks trains one recruit
  at a time, so the first recruits in the queue, as many as there are Barracks,
  train in parallel and the rest wait their turn.
- **Cancel:** a queued recruit can be cancelled: its weapons are refunded up to
  the caps (§3) and the person goes back to idle.
- **Recruits** are people: they eat, need housing and count in the population,
  but draw no upkeep and don't fight yet. They are not in any job. A recruit
  who leaves (§4) takes no weapon with him: the weapons go back to the store.
- Training is not written to the Chronicle (§13); no one counts them in batches.
- **Cavalry needs a Stable** (§5) as well as a Barracks, a sword and a horse. The Stable gates the order and
  trains no one itself: a cavalry recruit waits in the shared queue and trains in a Barracks slot like any
  other, and a Barracks that burned stops it (the Train button says "Needs a Barracks"). With neither standing the button names both ("Needs a Barracks, a Stable"), and says "Needs a Stable" until one
  stands, then "Needs horses: 0 / 1" or "Needs swords: 0 / 1" in turn. More than one Stable changes nothing: one is enough.
  A Stable that stands keeps working if its Barracks is lost (§5), and no invasion burns it (§22).

### People

- **A recruit comes from the idle first.** With no one idle, from the job that
  leaves first (§4 *Who leaves first*). Recruiting is refused when it would
  leave no civilian (it never takes the last farmer): "No one to spare".
- Soldiers are kept apart from the jobs, in the realm's army (a count per unit
  type) and the training queue. They eat like everyone else.
- A soldier who leaves (hunger, an Angry realm, Plague) is the one a desertion
  would pick (below) and is gone; unlike a deserter he does not become idle.

### Upkeep and desertion

- **Upkeep:** each soldier draws gold every second (table above); recruits draw none.
- **Desertion:** with the gold store at 0 and upkeep owed, one soldier deserts every 2 s
  (the unit with the highest upkeep first, then the most numerous, then the first
  in the table). He becomes idle, and the Chronicle writes it (Army, §13):
  "A Spearman deserted: no gold for upkeep." As soon as the upkeep is paid again
  the 2 s count starts over.
- **Away:** no soldier deserts while away (§11); the count waits for the player.
- **Charged once a Market stands:** the whole upkeep step sits behind one check,
  `upkeepCharged(realm)`, which is true while at least one Market (§5) stands: from then on
  soldiers draw gold and desert without it. With no Market standing (before the first, or after
  the last is burned or lost) they draw no gold and none desert. The first Market's Chronicle line
  says so ("The first Market opens: traders pay a tax in gold, and the soldiers must now be paid.", §13).
- **What a Market pays for:** each Market brings in 1 gold/s (§3), enough for 10 foot soldiers
  (0.1 gold/s each) or 5 cavalry. The income comes before the upkeep within a step, so a realm whose
  Markets cover its soldiers never deserts, and one whose soldiers draw more than its Markets bring
  loses them until the draw is covered; an income that equals the draw
  never costs a soldier, even with the store sitting at 0 (a draw that is short of the gold by no more than a billionth of the step's upkeep,
  the rounding of summing 0.1 gold per soldier, counts as paid; a whole soldier over the income does not). Away (§11) the gold is paid and no one deserts, as above.

### Screen

The Army tile, the weapon goods' boxes and the Soldiers box (line 2 of the stores bar) are in §14. The tile shows,
per unit type, how many stand, the goods it needs and in store, and its Train
button; the training list; and "N soldiers · N armed · M armoured", where armed is
every soldier (the weapon is taken when they are ordered, so none stands unarmed) and
armoured is the whole armour in store, up to the soldiers.

## 22. Invasions

Outsiders attack the realm, and the army and the Wall defend it (#157). It redesigns the
parked Raids (§20) for this game. The invaders are **bandits**, or a hostile rival's army (§23 *Hostile rivals invade*) when
there is one, by the same rules. Soldiers fight by the counter table and power of §21.

**Every number below is a starting value and untested** (§16).

### Cadence and the scout report

An invasion arrives every **60 s** of game time: invasion n at n × 60 s. It is announced
**30 s** before it arrives, by a **scout report**:

- The Chronicle writes it (Army, §13): "Scouts report bandits on the road: about 10, mostly
  spearmen, some archers and swordsmen. They arrive in 30 s."
- The Army tile shows the **warning line** (§14) with the countdown: "Bandits arrive in 24 s:
  about 10, mostly spearmen, some archers and swordsmen."
- It is rough on purpose. **About:** the count rounded to the nearest 5, at least 5. **Mix:** the
  most numerous type is "mostly", the others present are "some" ("all spearmen" when there is
  only one).

The invaders are fixed when the scout report is written, from the realm as it stands then, and
the player has the 30 s to train the counter. The roll for them comes from the invasion's own
stream, derived from the run's seed and its number n, so offline catch-up replays the same
invasions (like the events of §12).

A scout report is not written while away. When an absence ends inside the 30 s before an
invasion, the scouts report it at once with the seconds left ("They arrive in 20 s."), so it is
announced and fought as usual, not skipped.

### Grace period

- No invasion before **year 15**.
- From year 15, an invasion comes only once the first **Barracks** stands (one still in the
  build queue doesn't count).
- From **year 30** they come with or without a Barracks, so skipping it doesn't buy peace.

The year is the one at the scout report. An invasion due in the grace period is skipped, not
saved up: no scout report, no Chronicle line.

### Invaders

- **Count:** 2 + ⌊population / 8⌋, rolled ±25% (rounded, at least 1).
- **Mix:** bandits are mostly spearmen, with some archers and swordsmen, rolled per invasion:

| Type | Share of the count |
|---|---|
| Spearman | 50–70%, less the cavalry |
| Archer | 30–70% of the rest after the spearmen |
| Swordsman | what remains |
| Cavalry | from year 60: 0–10%, taken from the spearmen |

  The count is split by these shares, each type rounded down and the left-over units going to
  the types with the biggest remainders (a tie goes to the first in the table of §21).
- **Early cap:** for the first **5 invasions fought live** (repelled or lost; skipped ones and
  those fought while away don't count, so time away never spends the cap), the invaders' power E (below) is capped at max(1.5 × D, the power of 3 spearmen against
  your army), D being your defending power (below). The cap scales every type's count down (rounded
  down, at least one spearman is left), so an early realm faces invasions it can answer, and
  an empty army (D = 0) still loses to 3 spearmen. After the fifth the cap no longer applies. The cap stays at the first 5 live
  fights; conquests don't change it. It applies to a rival's army the same way.

### The Wall

A building like the Storehouse: each level costs more and does more (§5). Level n costs
50 × 2ⁿ⁻¹ wood and 30 × 2ⁿ⁻¹ stone with 50 × 2ⁿ⁻¹ build work, up to level 5, and needs a
Barracks and a Quarry (stone is its only source, §3). It is ordered by command only (§9); no petition opens for it (§8). The Wall used to cost ore; it costs stone now (#165), with less wood: stone makes the Wall a reason for a Quarry, and the ore it freed goes to weapons.

| Level | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Cost | 50 wood, 30 stone | 100 wood, 60 stone | 200 wood, 120 stone | 400 wood, 240 stone | 800 wood, 480 stone |
| Defence | +20% | +40% | +60% | +80% | +100% |

Each level gives **+20% defence**: the army's power when defending is multiplied by
1 + 0.2 × the Wall's level.

### Battle

- **Your defending power D** = armyPower(your soldiers, the invaders' mix, defending) × (1 + 0.2 ×
  Wall level). Archers get their +25% defending, and armour in store equips soldiers as in §21.
- **Invader power E** = armyPower(the invaders, your soldiers' mix). The invaders wear no armour.
- **Win chance** = D² / (D² + E²); 0 when D is 0. Squaring favours the stronger side: twice the
  enemy's power gives 80%. The battle is rolled once from the invasion's stream: repelled when
  the roll is under the win chance.

| Result | Soldiers lost | Stores | Buildings |
|---|---|---|---|
| Repelled | ⌈soldiers × 0.3 × (1 − win chance)⌉ | — | — |
| Lost | ⌈50%⌉ of the soldiers | 25% of grain, flour, bread, apples, wood, ore, stone, hops, ale, horses and gold taken, at most 10 per invader in all | One burns when E > 2 × D |

- **Soldiers lost** are spread over the types in proportion to how many of each stand: each type
  loses its share rounded down, and the left-over losses go to the types with the biggest
  remainders (a tie goes to the first in the table of §21). They are gone: people lost. Recruits and
  civilians are never touched, and burning spares the Wheat farms, Apple orchards, Hop farms, Horse pastures, Stables, Mills and Bakeries, so an invasion alone can't
  make the realm fall (§4). Loot is small (10 per invader at most) and never touches the Wheat farms.
- **Loot:** each of the eleven goods (grain, flour, bread, apples, wood, ore, stone, hops, ale, horses, gold) loses 25% of its store (rounded down). Past the limit of 10 per
  invader in all, every good's share is scaled down to fit the limit, so the split stays in
  proportion to what was there. Weapons and tools are never taken.
- **Burning:** the building the invaders burn is the most numerous of Woodcutter's camp, Mine, Tavern,
  Blacksmith, Fletcher, Armory and Barracks (a tie goes to the first in that order). Food is
  never burned: a Wheat farm, an Apple orchard, a Hop farm, a Horse pasture, a Stable, a Mill or a Bakery, a House, the Storehouse and the Wall never burn, and a Brewery is on neither burn list (§12, above). With none of
  the others standing, nothing burns.

### Away

Invasions are fought while away (§11), at most one per hour away: the first invasion slot after each full
hour, with no scout report. The grace period applies. The invaders are rolled from the realm at that moment.
While away, a **lost** defence costs stores only: the loot is taken, but no soldier falls and
no building burns. A **repelled** one costs nothing. So being away never shrinks the population and
the realm can't fall that way.

### Chronicle

Every invasion that is fought, and its result, is written (Army, §13), with the real count and
mix:

- "Bandits (14: 9 spearmen, 3 archers, 2 swordsmen) were driven off; 2 soldiers fell."
- "Bandits (14: 9 spearmen, 3 archers, 2 swordsmen) broke through: they took 90 grain, 30 wood;
  6 soldiers fell; they burned a Woodcutter's camp."

With no soldier lost the line says "no soldiers fell"; while away it says nothing of soldiers or
fire. A line that would be too long drops the mix and keeps the count.

### Save

The save keeps the Wall's level, how many invasions were repelled, how many lost and how many of
those were fought live (the first five live ones are capped), and the announced invasion, if any: its number, the units it holds and the rival that sends it (none for bandits, §23). Each
is checked against its allow-list on load, and an announcement must be for the
invasion now being waited for.

### Screen

The Army tile (§14) shows the Wall line and the warning line. The Buildings tile has the Wall's row with
its Upgrade command. The warning line keeps three lines of height while an invasion is announced, and takes no room before
that (§14).

## 23. Rivals

Neighbouring realms the player can scout, bargain with, plunder and conquer (#158). It redesigns the
parked Rivals and Battle (§20) for this game: a list, with no map. Soldiers fight by the counter
table and power of §21, and battles by the formula of §22. A conquest is how the realm gains land,
people and gold, and gold enters the game here (§3).

**Every number below is a starting value and untested** (§16).

### The list

Three rivals are listed at all times. A new realm starts with two Villages and a Town. Each rival has:

- a **place name**, generated from neutral syllables (never a real place, person or brand): a start
  (Kor, Vel, Dra, Mir, Tal, Os, Bren, Zan, Ith, Quel, Sar, Eld, Fyr, Gal) and an end (wyn, dara, mere,
  vik, holt, nor, thal, keld, rin, mar, dun, sel); names in the list are all different;
- a **level**: Village, Town, Land or Country, larger and stronger in that order;
- a **stance**: hostile or at peace (50% start hostile, rolled from its own stream);
- a **style**, rolled: foot, archers, mixed or horse, which leans its army's mix (below);
- an **army**: units by type (§21; cavalry allowed), a **wall level**, **people** and **stores**
  (grain, wood, ore, gold).

Each rival is rolled from its own stream, derived from the run's seed and the rival's number (0, 1, 2
for the first three, then one more for every replacement), so a run replays.

| Level | Start units | Ceiling | Growth per year | Wall |
|---|---|---|---|---|
| Village | 6 | 12 | 2% | 0 |
| Town | 10 | 30 | 3% | 0–1 |
| Land | 30 | 100 | 4% | 1–2 |
| Country | 60 | 250 | 4% | 2–3 |

| Style | Mix of its units |
|---|---|
| Foot | 60% spearmen, 30% swordsmen, 10% halberdiers |
| Archers | 60% archers, 20% crossbowmen, 20% spearmen |
| Mixed | 30% spearmen, 30% archers, 20% swordsmen, 10% crossbowmen, 10% halberdiers |
| Horse | 50% cavalry, 20% spearmen, 15% archers, 15% swordsmen |

A count is split by the shares as in §22 *Invaders*: each type rounded down and the left-over units
to the biggest remainders. The wall level is rolled within the level's range.

### Growth and ceiling

- **Growth:** each year a rival gains its level's share of its **start units** (a Village 2% of 6 is
  0.12 a year; the part is banked until it makes a whole unit), split by its style. Growth is
  also replayed while away (§11), a year at a time.
- **Ceiling:** the army never goes above its ceiling: not from yearly growth, not from the +10% of
  a lost battle (below). So time away never makes a rival unbeatable: after 8 hours every rival
  sits at its ceiling, and a Village tops out at 12 units, a Town at 30. A test plays it with any
  step, 8 hours away and repeated losses.
- **People and stores follow the army size** n (units): people are 3 × n; full stores are 10 × n
  grain, 6 × n wood, 2 × n ore and 3 × n gold. Stores start full and refill by 2% of full a year
  (up to full) after they are plundered.

### Replacement

Each conquest is followed at once by a new rival in the conquered one's place, one step further out:
its level is rolled, equally likely, from the table below by the number of conquests so far c, and
its start units and ceiling are scaled by 1.25 for each conquest past the table's base
(1.25^(c − base), at most 60 steps), rounded. Its growth is the level's. Its stance, style and wall
are rolled as above. The supply is endless.

| Conquests c | Levels | Base |
|---|---|---|
| 0–1 | Village or Town | 0 |
| 2–3 | Town or Land | 2 |
| 4 and up | Land or Country | 4 |

### Actions

Each is a button on the Rivals tile (§14), a pure function in core and one Chronicle line (below).
Plunder and Conquer need at least 1 soldier (not recruits). Attacking a rival at peace turns it
hostile, win or lose.

| Action | Cost | Effect |
|---|---|---|
| Scout | 40 grain (provisions) | Always succeeds. Reveals every fact as of now: army (count and mix), wall level, people, stores. The facts are stamped with the year |
| Tribute | 30 gold | A hostile rival becomes at peace. An invasion it has announced is called off |
| Plunder | Risks the army | Battle. A win takes loot and leaves the rival standing, hostile |
| Conquer | Risks the army | Battle. A win annexes the rival |

- **Facts age.** The tile shows the year each fact was learned. Rivals keep growing, so old numbers
  understate them. Scouting again refreshes every fact.
- **Win chance** is shown only once the facts it needs are scouted (the rival's army mix and count,
  and its wall) and is computed from those facts, not the rival's live numbers, against your army
  now. Before that it reads "?". It moves as your army changes and
  does not move as the rival grows unseen.
- **Plunder win:** loot of up to 10 per surviving soldier, taken from its stores (grain, wood, ore,
  gold) in proportion to what it holds, into yours up to the caps (§3; the rest is lost). The
  rival stays and turns hostile, and loses ⌈25%⌉ of its army, spread over the types in proportion.
  Plundering the same rival again within 20 years of the last plunder takes half as much loot.
- **Conquer win:** the rival is annexed. Its people join the realm as idle, **land** adds +10
  housing for each conquest (§5), and its stores come into yours up to the caps, the rest lost in
  the sack. The rival leaves the list and its replacement appears.

### Battle

The same as an invasion's (§22 *Battle*), with you attacking:

- **Your power P** = armyPower(your soldiers, the rival's **true** mix, not defending), with your armour in store
  as in §21. **Rival power E** = armyPower(its army, your mix, defending) × (1 + 0.2 × its wall level).
- **Win chance** = P² / (P² + E²). The roll comes from a stream derived from the run's seed and the
  number of battles fought against rivals, so it replays.

| Result | Soldiers lost | Rival |
|---|---|---|
| Plunder win | ⌈soldiers × (0.05 + 0.15 × (1 − win chance))⌉ | Loses ⌈25%⌉ of its army, stays, turns hostile |
| Conquer win | ⌈soldiers × (0.1 + 0.3 × (1 − win chance))⌉ | Annexed |
| Loss (either) | ⌈50%⌉ of the soldiers | Gains +10% army (at least 1, within its ceiling) and turns hostile |

Soldiers lost are spread over the types as in §22. Recruits and civilians are never touched.

### Hostile rivals invade

Invasions (§22) are no longer only bandits. At each invasion slot, if any rival is hostile (and has
an army), the invader is one of them, chosen by the invasion's own stream, and it sends 40–80% of
its army (each type rounded down, at least 1 unit) instead of bandits. The scout report names it
("Scouts report Korwyn's army on the road: about 10, mostly spearmen…") and so does the warning line.
§22's grace period, early cap (counting live fights only) and away rules apply as before. A
**won defence** against a rival kills those invaders from its army; a lost one is as in §22 and the rival gains
nothing from it. Conquering a rival, or paying it tribute, calls off an
invasion it has announced.

### Away

Rivals grow while away, a year at a time, and never past their ceilings; no player action happens;
invasions follow §22 *Away*. So being away never makes a rival unbeatable (§11).

### Chronicle

Every scout, tribute, plunder, conquest and battle is written (Army, §13), with its result:

- "Scouted Korwyn (Village, hostile): 6 units (4 spearmen, 2 swordsmen), wall 0, 18 people."
- "Paid 30 gold to Korwyn: it is at peace."
- "Plundered Korwyn (win chance 64%): took 40 grain, 24 wood; 2 soldiers fell, 2 of theirs fell."
- "Conquered Korwyn (win chance 78%): 18 people joined, +10 housing, took 60 grain; 3 soldiers fell."
- "Attacked Korwyn and lost (win chance 22%): 7 soldiers fell. It is hostile."

A line that would be too long drops the mix.

### Save

The save keeps the three rivals (name, level, stance, style, start units and ceiling, army, banked
growth, wall, stores, the time of the last plunder, the scouted facts or none), the number of
conquests and of battles fought. Each is checked on load: exactly three rivals; names against a
strict generated-name pattern and all different; level, stance and style against their lists; counts and stores
as whole or bounded numbers; an army no bigger than its ceiling; a wall inside its level's range;
facts no newer than the clock; and an announced invasion's rival must be on the list.

### Screen

The Rivals tile (§14) sits over People in the village column and in the Realm tab on a phone. One
card per rival, each the same size: name, level and stance; its army, wall and people, and stores,
each with the year it was learned or "?"; the win chance or "?"; and the buttons Scout, Tribute,
Plunder and Conquer. A button that can't be pressed says why ("No soldiers", "Needs gold: 0 / 30",
"At peace").

### Balance runner

The `conquer` policy (§18) scouts, bargains and attacks by the rules above. The runner checks that
**the first conquest comes on every seed 1–5** within 150 years, and prints the conquests under the table. A test also checks that at the year of the first
conquest a Land of start size (30 units, any style) is out of reach (the scripted army's win chance under 25%) and so is a Country (under 10%).

**Checked with the balance runner** (`npm run sim -- --policy conquer`, seeds 1–5, 200 years): the first conquest comes in years 55–72 (55, 72, 66, 61, 59) and, with the Market and the paid army (§21), 4–8 rivals fall in 200 years (4, 7, 5, 8, 5), and no seed stalls (§16; seed 4's recovery from two lost invasions is in §18 *Market balance*). At that first conquest a start-size Land is under a 25% win chance and a Country under 10% (a test checks it). With hostile rivals invading, `defend` still repels more invasions than it loses over 100 years on every seed (its Town is the reason Towns start at 10 units, not more).
