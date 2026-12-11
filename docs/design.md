# Realmfall — Design

Status: draft, rewritten for the new game (#101). **Every number below is a
starting value and untested** until the balance runner (§18) checks it. The
systems of the previous game that aren't part of this one are kept word for
word in §20 *Parked*.

## 1. Vision

A text-first idle village game. You are the lord of the land. You place
nothing: you give commands and your people carry them out. They pick their own
jobs and build their own Houses, Farms and Woodcutter's camps when they need
them. For anything more they petition you, and every answer has a price.

### Pillars

1. **You rule, they build.** The lord never places a building or moves a
   worker. Every decision is a Grant, a Refuse or a Command (§8, §9).
2. **Every yes has a cost, every no has a price.** Granting takes wood and
   workers from something else; refusing or ignoring costs mood (§7). Granting
   everything is not safe.
3. **People speak for themselves.** A petition always starts from a real
   shortage and shows how many people back it ("14 of 32").
4. **Time away never makes things worse.** While you're away the village only
   grows; nothing that needs your answer happens (§11).
5. **The story writes itself.** The Chronicle turns the simulation into a
   history of your realm (§13).
6. **Text first, picture second.** The pixel village is a picture of the
   realm, not a control; every decision is made in the panels (§14).

## 2. Core loop

```
people ─► pick jobs ─► grain / flour / wood / ore / tools
   ▲                                   │
   │                                   ▼
   │        people build basic needs (House, Farm, Woodcutter's camp)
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
| Flour | Millers (1.5 grain → 1.5 flour per s each) | Eating, Taverns |
| Wood | Woodcutters (0.8/s each) | Every building, smiths |
| Ore | Miners (0.4/s each) | Blacksmith, Storehouse levels 2+, smiths |
| Tools | Smiths (1 per 5 s each, from 1 ore and 1 wood) | Workers (§5 *Tools*) |
| Gold | Nothing yet: it has no income until the Market (#154) | Soldiers' upkeep (§21) |
| Spears, bows, crossbows, halberds, swords, shields, armour | Fletchers and armourers (§21 *Making*) | Training and equipping soldiers (§21) |

Gold exists as a good but has no income until the Market (#154) brings it, and there is no tax. The weapon goods are made from wood and ore.

- **Eating:** every person eats 0.5 food per second. Grain is worth 1 food,
  flour 3, so a person eats 0.5 grain/s or 1/6 flour/s. People eat flour
  first and grain when flour runs out; a second where flour covers only part
  of the need takes the rest from grain.
- **Milling:** a miller grinds up to 1.5 grain a second into the same amount of
  flour, at the mood work speed (§7). Millers take their grain before people eat
  grain, and people eat flour as it is made. A mill grinds only grain that
  exists (the store plus what farmers grow that second) and only flour that
  fits under the cap: with flour at its cap the millers grind just the flour
  people eat, so no grain is ground into flour that would be lost.
- **Caps:** every good has a cap set by the Storehouse level (§5). A store
  stops filling at its cap and anything over it is lost, whatever the source
  (work, events, time away, a refund). A cost larger than the cap can't be
  paid until the Storehouse is raised.
- Stores are whole numbers on screen and fractions in the simulation.

### Starting state

| | |
|---|---|
| Stores | 100 grain, 0 flour, 60 wood, 0 ore, 0 tools, 0 gold, no weapons |
| People | 10 |
| Buildings | 3 Houses, 2 Farms, 1 Woodcutter's camp; Storehouse level 0 |
| Housing | 15 |
| Store caps | 300 grain, 150 flour, 200 wood, 100 ore, 30 tools, 100 gold and 100 of each weapon good (Storehouse level 0) |
| Mood | 60 (Content) |
| Realm | Hearthmoor |

The opening is fed with room to spare: food first needs 4 farmers (6 grain/s against 5 eaten), and the two spare farm places take two more (§4 *Jobs*).

## 4. People

Population is everyone in the realm: civilians, soldiers and recruits in training (§21). The lord never assigns anyone.

### Jobs and workplaces

Each workplace has a fixed number of worker places (Barracks have none: they train recruits, §21), and output comes only from
filled places (§5). Builders are the one job without a building: there are
2 + ⌊population / 10⌋ builder places, filled only while a building site is
being worked (§6).

Once a second people re-sort into places in this order, food first. Each step
takes from the people the earlier steps left over:

1. **Millers:** mill places, up to the number needed to make flour for everyone and the Taverns (⌈(population ÷ 6 + Tavern flour) ÷ miller output⌉). Every Tavern standing counts for its 0.2 flour/s, whether or not its keeper's place is filled yet (keepers are sorted after the millers, so the sort cannot depend on its own result). Only as many millers m are taken as the farmers can feed: the largest m up to that number such that m × miller grain ≤ min(farmers needed for m millers, farm places, population − m) × farmer output, so a Mill never takes the people who would grow its grain (flour is worth 3 food, so millers are always worth it while farmers can feed them). No food store is read, so the sort doesn't change as grain and flour fill and empty; only whole tools in store (which change output, §5) move it.
2. **Farmers:** enough to grow 1.1 × the grain needed this second (grain eaten
   after flour, grain the millers grind, grain the Taverns use), up to the
   farm places.
3. **Builders:** builder places, while a site is being worked or any site in the queue can start (its cost is in store, §6).
4. **Woodcutters:** every camp place.
5. **Tavern keepers, then smiths, then miners, then fletchers, then armourers:** every place.
6. **Farmers again:** any farm places still empty.
7. Anyone left over is **idle**: they eat and do nothing.

Only **civilians** are sorted: everyone except soldiers and recruits (§21). Soldiers and recruits keep out of the jobs (the sort rebuilds the jobs from the civilians each second), but they are part of the population: they eat, need housing and count for mood, petitions and the Mill's reach. Builder places (2 + ⌊population / 10⌋) count them too.

"Output" here includes tools and the mood work factor (§7). The same seed and
the same decisions always give the same assignment. The People tile shows who
does what, one row per job, then soldiers, recruits and the idle (6 farmers, 2 woodcutters, 2 idle at the start; §14).

### Growth

+1 person every 4 s × the mood band's growth factor (§7) while grain plus
flour is over 5 and population is under housing.

### Starvation

As before, measured against grain plus flour.

- **Shortfall:** while grain and flour are both at 0, shortfall s = (food
  needed − food made) ÷ food needed, per second, in food units (§3). If
  production covers eating, s = 0. Food made counts the flour the millers can
  make from the farmers' grain (worth 3 food) at their full output; the (1 − s)
  penalty below applies to the flour they actually make, so s never depends on itself.
- **People leave:** hunger builds at s per second; each 4 points of hunger,
  one person leaves. Hunger resets to 0 once grain or flour is above 0.
- **Who leaves first:** idle people, then recruits (the newest first; their weapons go back to the store, §21), fletchers, armourers, miners, smiths, Tavern keepers, woodcutters, builders, millers, soldiers (chosen as in desertion, §21) and farmers, in that order, so farmers stay longest.
- **Penalty:** while s > 0 every job except farming (millers included) works at (1 − s), and the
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
  no "Away" line. A realm can't fall while away: no one leaves while you're away (§11).
- **Notice:** from the first frame the realm is fallen (also right after a
  load or offline catch-up), a notice under the stores bar says "Hearthmoor
  has fallen." with a **Start a new realm** button (§11). Petitions,
  Buildings, the build queue and Goals are locked and dimmed; People and the
  Chronicle stay readable.

## 5. Buildings

**Build more** of a building: every one costs the same and takes the same
build work as the first, however many stand. **Upgrade** (the Storehouse
only): each level costs more and does more.

| Building | Cost | Build work | Needs | Worker places | Gives |
|---|---|---|---|---|---|
| House | 25 wood | 20 | — | — | +5 housing |
| Farm | 30 wood | 20 | — | 3 farmers | Grain |
| Woodcutter's camp | 20 wood | 15 | — | 2 woodcutters | Wood |
| Mill | 60 wood | 40 | — | 2 millers | Flour; each Mill makes enough for 18 people |
| Mine | 80 wood | 60 | — | 3 miners | Ore |
| Blacksmith | 60 wood, 20 ore | 60 | A Mine | 1 smith | Tools |
| Tavern | 70 wood | 50 | — | 1 keeper | Mood for up to 30 people (§7) |
| Barracks | 80 wood, 20 ore | 60 | A Mine | — | Trains foot soldiers, one recruit at a time each (§21) |
| Fletcher | 60 wood | 40 | — | 1 fletcher | Bows and crossbows (§21) |
| Armory | 80 wood, 30 ore | 60 | A Blacksmith | 2 armourers | Spears, halberds, swords, shields and armour (§21) |
| Storehouse level n | see below | 30 × 2ⁿ⁻¹ | Level n − 1; a Mine from level 2 | — | Bigger caps |

House, Farm and Woodcutter's camp are the **basic buildings**: people start
them on their own (§6). Every other building comes from a granted petition (§8) or a command (§9); a command can also order a basic building. The Barracks, Fletcher and Armory are commands only: nobody petitions for them (§21).

A building whose requirement is later lost keeps working (nothing is ever
destroyed in the first build).

### Storehouse

The realm has one Storehouse, raised level by level. Each level raises the cap
on every good.

| Level | Grain | Flour | Wood | Ore | Tools | Cost |
|---|---|---|---|---|---|---|
| 0 (start) | 300 | 150 | 200 | 100 | 30 | — |
| 1 | 800 | 400 | 500 | 250 | 75 | 120 wood |
| 2 | 2,000 | 1,000 | 1,500 | 600 | 180 | 360 wood, 40 ore |
| 3 | 5,000 | 2,500 | 4,000 | 1,500 | 450 | 1,080 wood, 120 ore |

Gold and each weapon good (spears, bows, crossbows, halberds, swords, shields, armour) have the same cap as Ore at every level.

Each level past 3 multiplies the previous level's caps and cost by 3, so a
level's cost always fits under the caps of the level below. The new caps apply
when the level is built.

### Tools

- Tools sit in the tools store. Each whole tool equips one worker, handed out
  in the sort order of §4 *Jobs* (millers and farmers first); idle people
  get none.
- A worker with a tool works **+50%** faster: farmers, woodcutters, millers,
  miners, smiths and builders. Tavern keepers get no tool: a Tavern's service
  doesn't depend on its keeper's speed, so a tool would do nothing for it.
- **Wear:** every tool in use wears out after 10 years in use: the store
  loses (tools in use ÷ 80) per second.
- A smith makes one tool every 5 s from 1 ore and 1 wood, and stops while
  either runs out or the tools store is full. Like a Mill, it works only with
  ore and wood that exist (the store plus what is dug and cut that second), and
  with the tools store full it makes just the tools that wear out. Smiths take
  their ore and wood first, then fletchers, then armourers (§21 *Making*).
- Fletchers and armourers are workers like the rest: they get tools too, after the miners.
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
| Farm | Every farm place is filled and grain plus flour fell over the last second |
| Woodcutter's camp | Every camp place is filled and wood is under 30% of its cap |

If several hold at once they are queued in the order Farm, House,
Woodcutter's camp. Building more of the same always costs the same.

## 7. Mood

One realm-wide number from 0 to 100. It moves toward a **target** by 0.5
points per second (4 a year).

**Target** = 50, plus each term below, limited to 0–100:

| Term | Effect on the target |
|---|---|
| Food quality | +20 × the share of food eaten as flour (by food units) |
| Hunger | −40 × shortfall s (§4) |
| Crowding | −10 while population ≥ housing |
| Realm size | −1 per 10 people past the first 30, at most −30 |
| Waiting petitions | −20 × backer share, for each open petition (§8) |
| Taverns | +20 × the share of people served by supplied Taverns |

Backer share = backers ÷ population. A Tavern serves up to 30 people while its
keeper's place is filled and it is supplied: it uses 0.2 flour/s, or 0.6
grain/s when there is no flour, taken after eating. An unsupplied Tavern
serves no one.

Each second a Tavern reads its food after the people have eaten and after the
millers have taken their grain, from what exists that second: the store plus
what is made, less what people eat. Supply is decided once a second, right after
the job sort, from the stores at the start of that second, and every step of the
second uses and serves by that one decision (a Tavern fed at the start of a
second stays fed to its end, and the result doesn't depend on how the second is
split into steps). Use is still limited to what is in store, which never goes
below 0. Taverns are supplied one whole Tavern at a time: first by flour
(0.2 each, from the flour left), then the rest by grain (0.6 each, from the
grain left), and a Tavern that gets neither is unsupplied. Neither store goes
below 0. The Mills grind that flour too, even at the flour cap.

**Bands:**

| Band | Mood | Growth | Work speed | Other |
|---|---|---|---|---|
| Joyful | 80 and over | × 1.5 | × 1.1 | — |
| Content | 50 to under 80 | × 1 | × 1 | — |
| Unhappy | 25 to under 50 | × 0.5 | × 0.85 | — |
| Angry | under 25 | none | × 0.7 | One person leaves every 8 s (idle first, then as in starvation) |

Work speed multiplies every job's output and builder work, farming included.
A change of band is written to the Chronicle ("Mood falls to Unhappy.").

The realm-size term is what makes the answers matter: a realm that never
grants flour or Taverns sinks to Unhappy from 40 people and stops growing around 290, when Angry starts emptying it. A realm with both stays Content at any size, even when crowded (target 50 at worst), and is Joyful while it is uncrowded, under about 100 people and has no petition waiting.

The stores bar shows mood as a number with its band word and the two biggest
current reasons ("Mood 46, Unhappy: crowded, Mill petition waiting"), never by
colour alone.

## 8. Petitions

For anything past the basic buildings, people petition the lord.

### When a petition opens

Checked once a second. A petition opens only for a building whose requirement is met (§5), so it can always be granted once there is room, and each needs its shortage to hold:

| Petition | Shortage |
|---|---|
| Mill | Population ≥ 20 and at least 10 people are not covered by the Mills (population − 18 × Mills ≥ 10) |
| Mine | Population ≥ 30 or wood has sat at its cap for a whole year, ore under 20, and every mine place filled (always true with no Mine) |
| Blacksmith | A Mine stands, at least 10 workers have no tool, the tools store holds fewer than 5, and every smith place filled |
| Storehouse | Wood or ore has sat at its cap for a whole year (8 s); asks for the next level. Grain and flour don't count: spare farmers fill them anyway |
| Tavern | Mood has been under 50 for a whole year and the Taverns serve fewer than everyone |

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
- Each card shows "N of M people ask for this", what it costs, what it gives,
  and an urgency bar of the backer share.

### The lord's answer

| Answer | What happens |
|---|---|
| **Grant** | The building joins the queue (behind any commands, §6); mood rises at once by 10 × backer share (kept within 100). Not possible while the queue is full, the cost is over a cap, a requirement is missing or the building is already queued. |
| **Refuse** | The petition closes; mood drops at once by 20 × backer share; the 5-year cool-off starts. |
| **Ignore** | The petition stays open. While it waits, it lowers the mood target by 20 × backer share (§7), and backers grow while the shortage lasts. |

A granted petition's site remembers its backer share and the mood the grant
lifted. Cancelling that site counts as refusing the petition (§6): the lift is
taken back, mood drops by 20 × the remembered share and the cool-off starts.
Finishing the site changes nothing more.

Petitions opened, granted, refused and withdrawn are written to the Chronicle.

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

### Away time

The economy idles, decisions wait. While you're away the village only grows.

- **Away** covers offline catch-up and a background tab coming back, for any
  absence of a minute or more. Live play is unchanged, and an absence under a
  minute (a reload) is replayed exactly as live play.
- **Replayed in full,** in the same 0.25 s steps: work, eating, caps, growth, tools, the queue, people building on their own and soldiers in training (§21).
- **Waits for the player** (skipped, not saved up):
  - mood is held at its value when you left: no band changes and no one
    leaves from mood while away;
  - no petition opens; open petitions keep their backers and add no
    waiting penalty; the count of seconds mood has been under 50 (§8) stops
    where it was;
  - hunger departures: no one leaves from hunger and the realm can't fall,
    though a shortfall still slows work and stops growth;
  - desertion (§21): no soldier deserts while away, even with no gold;
  - Plague and Festival.
- **Good events** (Bountiful harvest, Rich vein, Travellers settle) still
  happen, at most one per hour away: the first event
  slot after each full hour.
- Goals reached while away are written after the "Away" line.
- The "Away" Chronicle line sums up the absence: time away, the change in
  grain, flour, wood, ore and tools, and in people (with "(+3 soldiers)" after them when soldiers were trained
  meanwhile), the buildings finished and the good events (gold and weapons are left out, to keep the line short).

The test for every new system: does being away make the player's next
decision worse? If yes, it waits for the player.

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
  realm.

## 12. Events

One random event every 25 s, written to the Chronicle:

| Event | Effect | Only when |
|---|---|---|
| Bountiful harvest | +50 + 3 × population grain | — |
| Plague | −2 people | Population > 6 |
| Rich vein | +15 ore | A Mine stands |
| Travellers settle | +3 people | At least 3 free housing |
| Festival | +10 mood | — |

Each event that can happen is equally likely. None touches gold or rivals.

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
| Buildings | Sites started, finished and waiting for their cost, and the sites people plan |
| Events | Random events (§12) |
| Away | The time-away summary (§11) |
| Realm | Mood band changes, goals reached, desertions (§21), the realm's fall |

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

There are three areas under the stores bar: **Your decisions** (Petitions and
Buildings); **the village** (People, Goals, the Army and the build queue); and the
**Chronicle**.

- **Wide (1000 px and up, 700 px tall and up):** a dashboard, at most 1600 px
  wide and centred.
  Your decisions fill the left column, Petitions over Buildings; People over Goals fill the middle, one column that scrolls as one;
  the build queue runs under both, its five slots in
  one row; the Army sits at the top of the right column, over the Chronicle, which takes the rest. Keyboard and reading order
  go area by area: Petitions, Buildings, People, Goals, the Army, the queue, the
  Chronicle.
- **Medium (700 to 999 px, or wider but under 700 px tall):** Your decisions on the left; the village over
  the Chronicle on the right, half the height each. The village scrolls as
  one.
- **Phone (under 700 px):** a tab bar under the stores bar (**Build**,
  **Realm**, **Chronicle**; Build first) picks the area shown with the full
  height. The Build tab shows how many petitions wait ("Build 3"), from any
  tab.
- **Density:** tight spacing; Goals fold to the "Next:" line and start
  folded, so the next goal is always in view. Buttons are at least 44 px on
  touch screens.

1. **Stores bar:** the realm's name, the year, people with housing and mood
   with its band and reasons (§7) on one row; each good with its cap and rate
   on the next; and the **New game** button. It is always on screen. Gold and
   the weapon goods (§21) sit on a third row, each as its amount and cap with no rate,
   and only while they matter: a good shows once its store is over 0 or a
   building that makes it stands (bows and crossbows with a Fletcher; spears,
   halberds, swords, shields and armour with an Armory); gold shows once it is over 0.
   The row is always there and every good has its place in it: one that doesn't matter yet is only invisible
   (`visibility`, not removed), so the bar keeps its height from the first frame and nothing below it moves
   when one first appears.
2. **Notices:** the New game question and the fallen realm (§4). They float
   over the screen just under the stores bar, so they never push it down.
3. **Petitions:** what needs the lord's answer. A card per open petition, in
   the order they opened (see *A steady screen*), with Grant and Refuse.
   Petitions open only while the player is playing (§11), so the tile is
   often empty: "No petitions."
4. **Buildings:** one row per building, in the order of the building list
   (§5), always in the same place: its sprite (§15), name and how many stand
   (the Storehouse: its level), what it gives or employs ("Room for 15
   people", "6 of 6 farmers"), and its command (§9): how many to build
   (− ×1 +) and a Build or Upgrade button with the cost on one line. A
   building whose requirement isn't met is dimmed and its button says what it
   needs, so it's never told by colour alone.
5. **People:** one row per job, every job always shown, zeros included
   (farmers, millers, woodcutters, miners, smiths, Tavern keepers, builders,
   fletchers, armourers), then soldiers, recruits and the idle; then the tools line (§5) and what people are building on their own
   (§6: "People are building on their own: House, Farm."), each on its own
   row.
6. **Goals** (§10).
7. **Army** (§21): a row per unit type, always the same six, each with how many
   stand, its weapons in store and a **Train** button that says what it needs
   when it can't be pressed ("Needs: a Barracks", "Needs spears: 0 / 1", "Queue full"); under them the
   training list with a Cancel per recruit, and the line "12 soldiers · 12 armed · 5 armoured".
8. **Build queue:** a slot per site (§6), each with its progress, who asked
   for it and Cancel.
9. **Chronicle** pane (§13).

Every action works by keyboard, and nothing (urgency, mood, a greyed command)
is shown by colour alone.

**A steady screen.** Every panel keeps its size and place whatever the realm
is doing: what changes, changes inside a fixed box, so nothing moves under the
player's pointer or focus.

- The stores bar keeps one height: numbers are padded to a fixed width and
  the mood line is one row, cut short with its full text as a tooltip (and
  read in full by screen readers).
- Petition cards sit in a fixed-height area and scroll inside it. Each card
  has the same lines whatever the petition: "Can be granted now." or the
  reason it can't. A card keeps its petition until it closes, and a new
  petition takes the first free card, so Grant and Refuse never swap
  petitions under the pointer. While the pointer or focus is in the list, a
  closed card in front of an open one keeps its place, empty; once they
  leave, the gaps close up.
- Lines cut short on screen keep their full text as a tooltip; on a phone
  the mood line gets two rows instead.
- The build queue keeps a slot for each of its 5 sites; a free slot says so.
- Petitions keep a fixed-height tile whether or not any are open, so
  Buildings never moves when one opens.
- A building's row never changes size: on the dashboard its button is a
  fixed width, wide enough for the longest order; in narrower columns it
  fills the row under the name, two lines high.
- A command's button keeps one size whatever it says.
- The People tile keeps a row for every job.
- The Army tile keeps a row for every unit type, and its training list a fixed height of its own that scrolls inside.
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
- **Sprite set:** House, Farm, Woodcutter's camp, Mill, Mine, Blacksmith,
  Storehouse, Tavern, Barracks, Fletcher, Armory, building site, villager, ground and tree. Ground is the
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
   the grant and refuse mood swings.
5. Flour (worth 3 food), tools (+50%, 10-year wear), Tavern reach and supply.
6. Storehouse caps and costs, and the event mix.
7. The Army (§21): the making times and inputs, the 0.1 gold/s upkeep (not charged until the Market, #154), the counter
   multipliers and the armour bonus.

## 17. First build scope

A playable web build of §3–§15 with save and time away. Nothing in §20 is in
it. The Army (§21) was added after it (#156).

## 18. Tech

- Vite + TypeScript, plain DOM; no game engine.
- Simulation separate from UI: a pure `tick(realm, dt)` in `src/core/**`, so
  balance can be tested and time away simulated without rendering. RNG only
  through `src/core/rng.ts`.
- Unit tests on the simulation (Vitest).
- `npm run sim` plays a run headless with a named petition policy (grant all,
  refuse all, grant when affordable) and prints people, mood and stores per
  year (`--years N`, `--seed N`, `--policy NAME`; default 100 years on seed 1
  with `grant-affordable`; the others are `grant-all` and `refuse-all`),
  to compare balance changes run against run. The lord only answers
  petitions, once a second: grant when affordable grants a petition once the
  stores hold its cost; no commands are given. Under the table it says how the
  run ended: fallen, stalled (20 years with no new building, Storehouse level
  or population peak) or never stalled.
- Its table shows the five core goods (grain to tools); the scripted lord gives no commands, so it never builds an Army.
- Balance checks on the runner (§16): grant when affordable never stalls over
  100 years on seed 1; refuse all ends fallen or stagnant. As §7 expects, a
  refusing realm stalls near 290 people, which takes it about 280 years, so
  that check runs 400 years.

## 19. Next systems

After the playable build, ordered by how much they add to the endless loop:

1. **Research.** Scholars produce research points that unlock techs
   (farming, building, civic), such as better Houses that hold more people.
2. **Citizen tiers.** Peasants → artisans → scholars, each needing more goods
   and unlocking better jobs and new petitions.
3. **A village picture** again, once it can show the true counts, with walking villagers.
4. **The parked systems** (§20), each decided and redesigned here first. The Army is done (§21); its Wall, the Stable and the rivals are next.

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
below says "Army" or "§6", read §21.

### 7. Rivals

#### Generation

Each rival is a settlement on the map (§8) with a place name (never a person's
name), a level, one trait (§9), a power value, an army, stores, people, a
wall and a defence tower, a stance (hostile / at peace) and the facts you've
learned about it (see Scouting).

- **Stores and people** follow its power E: full stores are 3E food, 2E wood,
  E/2 iron and E gold, and it has ⌊E / 8⌋ people. Stores start full. Plundered
  stores refill by 2% of the current full value every year, up to full.

- Starting rivals: a Weak rival of power 20, an Average one of 45 and a Strong
  one of 90, placed in the first two rings of the map.
- Each rival has a 60% chance to start hostile.
- Further rivals come from new map rings (§8). Each new rival rolls its level
  by its ring (table below), and its starting power is the ring's base power ×
  its level factor (Weak 0.5, Average 1, Strong 2, Elite 3). Ring 1's base is
  45, and each ring's base is 1.5× the last. The supply of rivals is endless.
  Until map ring generation (§8) lands, a conquered rival is replaced by one
  on the next ring out from it (up to ring 1,000).
- Every rival grows by its level's rate each year and stops at its level's
  power ceiling (Levels, below).

#### Levels

Rivals are not equal: each has a level, so you can pick a target your army can
beat. The level sets the rival's growth, power ceiling and defences.

| Level | Power factor | Ceiling | Growth/yr | Purpose |
|---|---|---|---|---|
| Weak | 0.5 | 2× start | 2% | Always beatable; the first conquest |
| Average | 1 | 3× start | 3% | The mid-game goal |
| Strong | 2 | 4× start | 4% | Needs conquests and traits first |
| Elite | 3 | 5× start | 4% | Late game, outer rings |

- **Ceiling:** a rival's power never goes above starting power × its level's
  ceiling: not from yearly growth, a lost battle's +10% (Battle) or Golden age
  (§9). Golden age raises the growth rate, not the ceiling. So time away (§14)
  never makes the world unbeatable: after 8 hours every rival sits at its
  ceiling, and the Weak starting rival tops out at 40, which 30 Spearmen with
  armed soldiers at Forges level 1 (90 power) beat 84% of the time.
- **Starting rivals** have ceilings 40 (Weak), 135 (Average) and 360 (Strong).

| Ring | Weak | Average | Strong | Elite |
|---|---|---|---|---|
| 1 | 60% | 40% | — | — |
| 2 | 30% | 50% | 20% | — |
| 3 | 10% | 40% | 35% | 15% |
| 4+ | — | 25% | 45% | 30% |

| Level | Wall | Defence tower |
|---|---|---|
| Weak | 0 | 0 |
| Average | 0–1 | 0–1 |
| Strong | 1–2 | 1–2 |
| Elite | 2–3 | 2–3 |

Wall and tower levels are rolled within the range when the rival is created,
so two rivals of the same level can differ; only scouting tells them apart.

A rival's wall works like yours (§5): +20% defence per level when you attack
its capital, not its sites.

**Checked with the balance runner** (`npm run sim`, seeds 1–5, 200 years,
with flat builds, upgrades and weapons, §5 and §6):

- The first conquest comes on every seed, in years 30–44.
- Strong rivals start out of reach: until the first conquest the scripted
  player's best win chance against a Strong rival is at most 3%.
- No rival ever goes above its ceiling.
- Conquests: 5–7 per run. The longest stretch without one is 47–84 years,
  counting the years after the last, so **N = 84** for the first 200 years.
- The army ends at 36–67 soldiers; its power peaks at 427–601 between years
  136 and 200. Population reaches 330–436.
- Of the §9 milestones, 50 people, Storehouse level 3 and repel 5 raids are
  reached on every seed; win 10 battles is not, by year 200.
- **Past year 200 the gaps grow** (165–238 years by year 400): each conquest's
  replacement sits one ring farther out, 1.5× stronger per ring and mostly
  Strong or Elite, while the scripted army grows roughly in a straight line.
  A smaller ring scale or kinder outer-ring odds only trim the gaps (to
  130–190 years). Long-run pacing and the win 10 battles milestone are left
  to the pacing pass (#38).

#### Actions

You can attack, plunder or pay tribute to a rival once its settlement is next
to your territory on the map. You can scout any rival you can see. Attacking or
plundering a rival at peace is allowed and turns it hostile.

| Action | Cost | Effect |
|---|---|---|
| Scout | 15 × 2^(scout level − 1) gold (15, 30, 60, 120) | Reveals facts about it, see below |
| Tribute | 30 gold | A hostile rival becomes at peace (until an event changes it) |
| Attack | — (risks the army) | Battle; a win annexes the rival, see below |
| Plunder | — (risks the army) | Battle; a win takes loot but leaves the rival standing, see below |

#### Scouting

Scouting is how you learn about a rival. You pick the scout level when you
send the scout. Level 1 is always available; each Defence tower level (§5)
allows one more, up to level 4.

**Facts.** Everything about a rival is a fact, and each fact needs a minimum
scout level. Deeper levels give the same subject in more detail; learning a
more detailed fact replaces the rougher one and takes the rougher one out of
the pool still to be revealed.

| Subject | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| Level and trait | Level | Trait | | |
| Power | | Range | Exact | |
| Army | Size: small / medium / large | Exact count | Unit mix (§6) | |

(The Army rows here and in the rest of this section are superseded by §21.)
| Resources | Wealth: poor / modest / rich | Which stores it holds most of | Each store (range) | Each store, exact |
| People | | | Range | Exact |
| Defences | | Wall level | | Defence tower level |
| Land | | Sites held | | |

- **Army size:** small under 10 units, medium 10–29, large 30 or more.
- **Wealth:** total stores against full (above): poor under 33%, modest
  33–66%, rich over 66%.
- **Which stores it holds most of:** the two largest.
- **Ranges** are 50% of the true value wide, placed at a random offset (from
  the run's seed) so the true value lies somewhere inside, not at the centre.

**Each scout** at level L:

- reveals 2 facts at random from those you don't know yet whose level is at
  most L. Scouting again at the same level reveals more, but never anything
  deeper than L; for that you need a higher level;
- refreshes every fact you already know at level L or below to its current
  value;
- reveals nothing new once every fact up to L is known (refresh only).

**Failure.** A rival's Defence tower is its scout counter. A scout fails with
chance 20% × (rival's tower level − scout level + 1), and never below 0%. A
Weak rival (tower 0) never stops a scout; against a tower of 3 a level 1 scout
fails 60% of the time and a level 4 scout never does. A failed
scout costs its gold, reveals and refreshes nothing, and turns the rival
hostile. Before you send the scout, the fail chance is shown exactly once the
rival's tower level is known, as a range once only its level is known
(Levels), and as "?" before that.

**Facts age.** Each fact shows the year it was learned ("year 42"). Rivals
keep growing, so old numbers understate them.

**Win chance** is shown once you know the rival's exact power, unit mix and
wall level, computed from those facts against your army now. Otherwise it's
"?".

Every scout, successful or failed, is written to the Chronicle with what it
revealed.

#### Rivals tab

Rivals have their own tab. It lists every rival capital you can see on the
map: its name, stance, how far it is, and every fact you know about it with
the year it was learned. Unknown facts show as "?", so you can see at a glance
what's left to learn and which scout level it needs. Each rival has its
actions here: Scout (pick a level, with its cost and fail chance), Tribute,
Attack and Plunder.

#### Battle

Win chance = P² / (P² + E²), where P is your army power and E the defender's
power, both after counters (§6). Squaring the powers favours the stronger side: twice the enemy's power
gives an 80% win chance. The same formula is used against rival capitals,
garrisons and bandits. At a rival capital, E is multiplied by its wall bonus
(1 + 0.2 × wall level).

- **Win against a capital:** lose ⌈soldiers × (0.1 + 0.3 × (1 − win chance))⌉
  soldiers. Annex the rival: +10 housing, its people, its trait (§9), every
  site it held (§8), and as much of its stores as the army can carry (§6). The
  rest is lost in the sack.
- **Plunder win:** lose ⌈soldiers × (0.05 + 0.15 × (1 − win chance))⌉
  soldiers and take loot up to the army's carry capacity (§6). The rival keeps
  its capital, power and sites, loses the stores taken, and turns hostile.
  Plundering the same rival again within 20 years of the last plunder takes
  only half as much loot.
- **Loss:** lose ⌈50%⌉ of soldiers. The rival gains +10% power and turns hostile.

#### Raids

Every 45 s a random hostile rival raids with strength E × (0.4–0.8). It targets
your weakest garrisoned site next to its land, or your capital if none is.

- **Grace period:** there are no raids before year 10. From year 10 they
  come once your first Barracks is finished (one still in the construction
  queue doesn't count). From year 30 they come with or without a Barracks, so
  skipping it doesn't buy peace. A raid due during the grace period is
  skipped, not saved up.
- **Until your first conquest,** a raid's strength is at most
  max(1.5 × your field army power, 10), so an early realm faces raids it can
  answer. An empty army still loses to them (strength 10 against a defence
  of 0). After the first conquest the cap no longer applies.

- **Raid on the capital:** if field army power × (1 + 0.2 × your wall level)
  ≥ raid strength, the raid is repelled. Otherwise the raiders take 25% of the
  food and wood above the Storehouse's safe amount (§5), but no more than they
  can carry: raid strength × 10 in total, split between food and wood in
  proportion to what's exposed.
- **Raid on a site:** if the garrison's power ≥ raid strength, it holds.
  Otherwise the garrison is lost and the rival takes the site.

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

- The army doesn't defend the capital, so raids on the capital face only the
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
| Milestones | One-off goals: 50 people · hold 5 sites · win 10 battles · Storehouse level 3 · repel 5 raids | Pick 1 of 3 rolled traits |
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
  - raids;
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
| Raids     | Raids on the capital, repelled or not                         |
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
other (#156). It redesigns the parked Army (§20) for this game. Not here: the
Wall and battles (#157), rivals, and everything that needs the Market, the Stable
or Horse pastures (#154); those are marked where they would plug in.

**Every number below is a starting value and untested** (§16).

### Goods

Gold and seven weapon goods (§3): spears, bows, crossbows, halberds, swords,
shields and armour. Each has a Storehouse cap equal to Ore's at every level
(§5) and starts at 0. Gold has no income until the Market (#154).

### Buildings

The Barracks, Fletcher and Armory are in the §5 table: build more, a flat cost
each. They are ordered by command only (§9); no petition opens for them (§8).
The Barracks needs a Mine, the Armory a Blacksmith. The Fletcher employs 1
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
| Cavalry | 1 sword, 1 horse | 4 | 0.2 gold/s | Trained at a Stable |

The Stable and the horse (a good from the Horse pasture) come with #154. Cavalry
is in the table and the counters so invaders and rivals can field it later, but
the player can't train it yet.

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
that battles (#157) will use; nothing in this build reads it yet.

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
- TODO(#154 RF-425): Cavalry is trained at a Stable from a horse and a sword.
  The Train button for it says "Needs: a Stable" until then.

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
  in the table). He becomes idle, and the Chronicle writes it (Realm):
  "A Spearman deserted: no gold for upkeep." As soon as the upkeep is paid again
  the 2 s count starts over.
- **Away:** no soldier deserts while away (§11); the count waits for the player.
- **Not charged yet:** the whole upkeep step sits behind one check,
  `upkeepCharged(realm)`, which is false until the Market (#154) brings in gold:
  soldiers draw no gold and none desert. TODO(#154 RF-425): upkeep starts once
  the Market brings gold. The step itself, and its desertion, are in place and tested on their own.

### Screen

The Army tile and the arms row of the stores bar are in §14. The tile shows,
per unit type, how many stand, the goods it needs and in store, and its Train
button; the training list; and "N soldiers · N armed · M armoured", where armed is
every soldier (the weapon is taken when they are ordered, so none stands unarmed) and
armoured is the whole armour in store, up to the soldiers.
