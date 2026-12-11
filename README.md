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

- **People and jobs.** People choose their own work: they fill the Farms
  first, then build while a site waits, then cut wood. Everyone eats flour
  first, then grain.
- **Build.** Houses raise the population cap, Farms and Woodcutter's camps add
  worker places; Storehouse levels raise every store's cap. People start their
  own Houses, Farms and camps when they need them. A site takes its cost when
  work starts and waits while the stores are short.
- **Events.** Harvests, plagues and rich veins come at random.
- **Chronicle.** A running history of your realm.

## License

[MIT](LICENSE)
