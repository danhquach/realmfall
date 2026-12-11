# Realmfall

A text-based idle village builder for the browser. You are the lord of the
land: your people work, build and ask; you decide.

## Status

In development, moving to the new design (`docs/design.md`). The core
simulation is in (jobs, growth, building, Storehouse levels, starvation,
events, the Chronicle, save and time away); petitions, mood, commands and the
village view are coming next.

- **Test it:** <https://danhquach.github.io/realmfall/>, redeployed from `main`
  on every merge.

## Core loop

- **People and jobs.** Peasants farm grain, cut wood, mine ore and build.
  Everyone eats flour first, then grain.
- **Build.** Huts raise the population cap; Storehouse levels raise every
  store's cap.
- **Events.** Harvests, plagues and rich veins come at random.
- **Chronicle.** A running history of your realm.

## License

[MIT](LICENSE)
