// `npm run sim`: the headless balance runner (design §18). Loads the TypeScript
// simulation through Vite's module runner, so it runs on every Node the
// project supports without a build step, and prints one row per year.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const started = performance.now();
const { module: sim } = await runnerImport('/src/core/sim.ts', {
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  logLevel: 'error',
});
const args = sim.parseArgs(process.argv.slice(2));
if ('error' in args) {
  console.error(args.error);
  process.exit(1);
}
const rows = sim.simulate(args.years, args.seed, args.policy);
console.log(sim.formatTable(rows));
console.log(`\n${sim.verdict(rows)}\n${sim.invasionLine(rows)}\n${sim.conquestLine(rows)}`);
const seconds = ((performance.now() - started) / 1000).toFixed(2);
console.log(
  `${args.years} years, seed ${args.seed}, policy ${args.policy}, in ${seconds} s total.`,
);
