import {
  BUILD_MAX,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  JOBS,
  QUEUE_MAX,
  RESOURCES,
  assign,
  atMax,
  built,
  canOrder,
  cancelOrder,
  housingCap,
  needText,
  order,
  orderCost,
  orderWork,
  population,
  queueView,
  queued,
  rates,
  storeCaps,
  unassign,
  unmetNeeds,
  type Construction,
  type Cost,
  type Job,
  type Realm,
} from '../core/realm.ts';
import { button, el, panel, setEnabled, setLabel, setText } from './dom.ts';
import { mountGoalsPanel } from './goalsPanel.ts';
import type { Layout } from './layout.ts';

/** Applies a player action: the caller swaps in the returned realm and redraws. */
export type Act = (change: (realm: Realm) => Realm) => void;

const JOB_LABELS: Record<Job, string> = {
  farmer: 'Farmers',
  woodcutter: 'Woodcutters',
  miner: 'Miners',
  builder: 'Builders',
};

/** "360 wood, 40 ore"; "free" for an empty cost. */
function formatCost(cost: Cost): string {
  const parts = RESOURCES.filter((k) => cost[k] !== undefined).map((k) => `${cost[k]} ${k}`);
  return parts.length > 0 ? parts.join(', ') : 'free';
}

/** One build-list row; Huts also pick how many to build at once. */
interface BuildRow {
  c: Construction;
  li: HTMLLIElement;
  label: HTMLSpanElement;
  btn: HTMLButtonElement;
  count: number;
  picker: { less: HTMLButtonElement; shown: HTMLSpanElement; more: HTMLButtonElement } | null;
}

/**
 * Builds the status bar (name, year, stores, people), the Goals dropdown and
 * the Build tab (People, Buildings) inside `layout` once (docs/design.md §18),
 * and returns the function that refreshes them from a realm. Controls are
 * created once and kept, so keyboard focus survives the per-frame redraw.
 */
export function mountRealmPanels(layout: Layout, act: Act): (realm: Realm) => void {
  const title = el('h1');
  const subtitle = el('p', 'subtitle');
  const storeList = el('dl', 'stores');
  storeList.setAttribute('aria-label', 'Stores');
  const storeRows = RESOURCES.map((k) => {
    const amount = el('span', 'amount');
    const rate = el('span', 'rate');
    const value = el('dd');
    value.append(amount, ' ', rate);
    // A div may group each name with its value inside a dl.
    const item = el('div');
    item.append(el('dt', undefined, k), value);
    storeList.append(item);
    return { k, amount, rate };
  });
  const census = el('p', 'census');
  layout.status.append(title, subtitle, storeList, census);

  const people = panel('People');
  const jobList = el('ul', 'rows');
  people.append(jobList);
  const jobRows = JOBS.map((job) => {
    const label = el('span', 'label');
    const less = button('−', () => act((r) => unassign(r, job)));
    less.setAttribute('aria-label', `Unassign one ${job}`);
    const more = button('+', () => act((r) => assign(r, job)));
    more.setAttribute('aria-label', `Assign one ${job}`);
    const li = el('li');
    li.append(label, el('span', 'controls'));
    li.lastElementChild!.append(less, more);
    jobList.append(li);
    return { job, label, less, more };
  });

  const buildings = panel('Buildings');
  const buildList = el('ul', 'rows');
  buildings.append(buildList);
  const buildRows = CONSTRUCTIONS.map((c) => {
    const label = el('span', 'label');
    const btn = button('', () => act((r) => order(r, c, row.count)));
    const row: BuildRow = { c, li: el('li'), label, btn, count: 1, picker: null };
    const controls = el('span', 'controls');
    if (CONSTRUCTION_INFO[c].max > 1 && !CONSTRUCTION_INFO[c].levelled) {
      const { name } = CONSTRUCTION_INFO[c];
      const less = button('−', () => (row.count = Math.max(1, row.count - 1)));
      less.setAttribute('aria-label', `Build fewer ${name}s`);
      const more = button('+', () => (row.count = Math.min(BUILD_MAX, row.count + 1)));
      more.setAttribute('aria-label', `Build more ${name}s`);
      const shown = el('span', 'count');
      row.picker = { less, shown, more };
      controls.append(less, shown, more);
    }
    controls.append(row.btn);
    row.li.append(label, controls);
    buildList.append(row.li);
    return row;
  });
  const queueStatus = el('p', 'note');
  const queueList = el('ul', 'rows queue');
  // Keeps `list-style: none` from dropping the list's semantics in Safari.
  queueList.setAttribute('role', 'list');
  // One row per queue slot, made once so a focused Cancel button keeps focus.
  const queueRows = Array.from({ length: QUEUE_MAX }, (_, i) => {
    const label = el('span', 'label');
    const cancel = button('Cancel', () => act((r) => cancelOrder(r, i)));
    const li = el('li');
    li.append(label, cancel);
    li.hidden = true;
    queueList.append(li);
    return { li, label, cancel };
  });
  buildings.append(el('h3', undefined, 'Queue'), queueStatus, queueList);

  layout.tabs.build.append(people, buildings);
  const renderGoals = mountGoalsPanel(layout.goals);

  return (realm) => {
    renderGoals(realm);
    setText(title, realm.name);
    setText(subtitle, `Year ${realm.year}`);

    const r = rates(realm);
    const caps = storeCaps(realm);
    for (const { k, amount, rate } of storeRows) {
      setText(amount, `${Math.floor(realm.stores[k])} / ${caps[k]}`);
      // Round first so a tiny drain doesn't show as a red "-0.0".
      const shown = Math.round(r[k] * 10) / 10;
      setText(rate, `${shown < 0 ? '−' : '+'}${Math.abs(shown).toFixed(1)}/s`);
      rate.classList.toggle('negative', shown < 0);
    }

    setText(census, `Population ${population(realm)} / ${housingCap(realm)} · Idle ${realm.idle}`);
    for (const { job, label, less, more } of jobRows) {
      setText(label, `${JOB_LABELS[job]} ${realm.jobs[job]}`);
      setEnabled(less, realm.jobs[job] > 0);
      setEnabled(more, realm.idle > 0);
    }

    for (const row of buildRows) {
      const { c, li, label, btn, count } = row;
      const { name, levelled } = CONSTRUCTION_INFO[c];
      const have = built(realm, c);
      setText(label, levelled ? `${name} level ${have}` : `${name} ${have}`);
      const needs = unmetNeeds(realm, c);
      // A building already at its max stays built even if its requirement is lost (§5).
      const locked = needs.length > 0 && !atMax(realm, c);
      li.classList.toggle('locked', locked);
      const done = have >= CONSTRUCTION_INFO[c].max;
      const price = `${formatCost(orderCost(realm, c, count))}; ${orderWork(realm, c, count)} work`;
      if (atMax(realm, c)) setText(btn, !done ? 'Queued' : levelled ? 'Top level' : 'Built');
      else if (locked) setText(btn, `Needs: ${needs.map(needText).join(', ')}`);
      else if (levelled) setText(btn, `Upgrade to level ${have + queued(realm, c) + 1} (${price})`);
      else if (row.picker) setText(btn, `Build ${count} (${price})`);
      else setText(btn, `Build (${price})`);
      setLabel(btn, `${name}: ${btn.textContent}`);
      setEnabled(btn, canOrder(realm, c, count));
      if (row.picker) {
        setText(row.picker.shown, `×${count}`);
        setEnabled(row.picker.less, count > 1);
        setEnabled(row.picker.more, count < BUILD_MAX);
      }
    }
    const view = queueView(realm);
    setText(
      queueStatus,
      view.length === 0
        ? `Empty. Up to ${QUEUE_MAX} orders.`
        : realm.jobs.builder === 0
          ? 'Waiting: no builders.'
          : `${view.length} / ${QUEUE_MAX} orders.`,
    );
    queueRows.forEach(({ li, label, cancel }, i) => {
      const o = view[i];
      li.hidden = !o;
      if (!o) return;
      const left =
        o.secondsLeft === null || !Number.isFinite(o.secondsLeft)
          ? 'waiting'
          : `${Math.ceil(o.secondsLeft)} s left`;
      setText(label, `${o.label}: ${Math.floor(o.done)} / ${o.work} work, ${left}`);
      setLabel(cancel, `Cancel ${o.label}`);
    });
  };
}
