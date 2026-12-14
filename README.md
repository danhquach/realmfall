# Realmfall

A text-based idle village builder for the browser. You are the lord of the
land: your people work, build and ask; you decide.

## Status

In development, moving to the new design (`docs/design.md`). The core
simulation is in (jobs, growth, building, Storehouse levels, starvation,
mood, events, the Chronicle, save and time away) and the first petition (the
Storehouse); commands, the other petitions and the village view are coming next.

- **Test it:** <https://danhquach.github.io/realmfall/>, redeployed from `main`
  on every merge.

## Core loop

- **People and jobs.** People choose their own work: they fill the Wheat farms
  first, then build while a site waits, then cut wood. Everyone eats flour
  first, then grain.
- **Build.** Houses raise the population cap, Wheat farms and Woodcutter's camps add
  worker places; Storehouse levels raise every store's cap. Only the lord builds: nothing joins
  the build queue unless he orders it, and the people suggest a House, Wheat farm or camp when they need one. A site takes its cost when
  work starts and waits while the stores are short.
- **Mood.** One realm-wide mood follows how people live: flour, hunger,
  crowding and the realm's size. It speeds or slows growth and work; an Angry
  realm empties, and a realm with no one left has fallen.
- **Events.** Harvests, plagues and rich veins come at random.
- **Chronicle.** A running history of your realm.

## License

[MIT](LICENSE)
