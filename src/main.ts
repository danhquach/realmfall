import { type Realm } from './core/realm.ts';
import { mountLog } from './ui/log.ts';
import { mountLayout } from './ui/layout.ts';
import { mountNewGame } from './ui/newGame.ts';
import { mountRealmPanels } from './ui/realmPanels.ts';
import { mountSpeedControl } from './ui/speedControl.ts';
import { SAVE_KEY, browserStorage, startAutosave } from './storage/autosave.ts';
import { startGame } from './storage/game.ts';
import { loadBoxOrder, saveBoxOrder } from './storage/boxOrder.ts';
import { loadSpeed, saveSpeed } from './storage/speed.ts';

const root = document.getElementById('app');
if (!root) throw new Error('#app missing');

/** A seed from the platform's random source; Math.random is banned. */
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

// A saved realm resumes after replaying the time away since it was saved; with
// none, or a bad one, a new run starts on a random seed.
const game = startGame({ store: browserStorage, now: Date.now, newSeed: randomSeed });

// The player's game speed (§11), a setting of its own that a reload and a new game keep.
let speed = loadSpeed();

const layout = mountLayout(root);
mountSpeedControl(layout, speed, (next) => {
  speed = next;
  saveSpeed(next);
});

// Every change the player makes to the realm, shown at once.
const act = (change: (realm: Realm) => Realm): void => {
  game.act(change);
  render(game.realm);
};
// The stores bar's box order is a setting of its own: a new game leaves it alone (§14).
const renderPanels = mountRealmPanels(layout, act, {
  initial: loadBoxOrder(),
  save: (order) => saveBoxOrder(order),
});
const renderLog = mountLog(layout, act);
const renderNewGame = mountNewGame(layout, () => {
  game.newGame();
  render(game.realm);
});

function render(next: Realm): void {
  renderPanels(next);
  renderLog(next);
  renderNewGame(next);
}

// Fixed-step loop: real time (scaled by the speed; 0 is Pause) accumulates and the simulation
// consumes it in whole STEP-sized ticks, whatever the frame rate. A background
// tab gets no frames, so its return is one long gap, replayed as time away.
let last = performance.now();

function frame(now: number): void {
  game.frame((now - last) / 1000, speed);
  last = now;
  render(game.realm);
  requestAnimationFrame(frame);
}

// Autosave reads the game's realm when it runs, so after a new game it saves the new one.
startAutosave(() => game.save());
// A new game started in another tab replaces this tab's realm, so this tab's
// autosave can't write the old run back over it.
addEventListener('storage', (e) => {
  if (e.key === SAVE_KEY) game.sync();
});
render(game.realm);
requestAnimationFrame(frame);
