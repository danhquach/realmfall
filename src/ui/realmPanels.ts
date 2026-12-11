import {
  BUILD_MAX,
  CONSTRUCTION_INFO,
  CONSTRUCTIONS,
  QUEUE_MAX,
  RESOURCES,
  atMax,
  built,
  orderBlock,
  cancelOrder,
  grant,
  housingCap,
  moodLine,
  needText,
  order,
  orderCost,
  orderWork,
  PETITIONABLE,
  peopleLine,
  toolsLine,
  population,
  queueView,
  petitionView,
  queued,
  rates,
  refuse,
  storeCaps,
  unmetNeeds,
  type Construction,
  type Cost,
  type Realm,
  type Requester,
} from '../core/realm.ts';
import { button, el, panel, setEnabled, setLabel, setText } from './dom.ts';
import { mountGoalsPanel } from './goalsPanel.ts';
import type { Layout } from './layout.ts';

/** Applies a player action: the caller swaps in the returned realm and redraws. */
export type Act = (change: (realm: Realm) => Realm) => void;

/** "360 wood, 40 ore"; "free" for an empty cost. */
function formatCost(cost: Cost): string {
  const parts = RESOURCES.filter((k) => cost[k] !== undefined).map((k) => `${cost[k]} ${k}`);
  return parts.length > 0 ? parts.join(', ') : 'free';
}

/** One petition card: the building whose petition it shows now, its lines and its controls. */
interface PetitionCard {
  building: Construction | null;
  li: HTMLLIElement;
  title: HTMLElement;
  asks: HTMLParagraphElement;
  urgency: HTMLMeterElement;
  urgencyText: HTMLSpanElement;
  cost: HTMLParagraphElement;
  gives: HTMLParagraphElement;
  blocked: HTMLParagraphElement;
  grant: HTMLButtonElement;
  refuse: HTMLButtonElement;
}

/** Who asked for a site, as the queue shows it (§14). */
const ASKED_BY: Record<Requester, string> = {
  command: 'your command',
  petition: 'a granted petition',
  people: 'the people',
};

/** One build-list row; buildings (not levels) also pick how many to build at once. */
interface BuildRow {
  c: Construction;
  li: HTMLLIElement;
  label: HTMLSpanElement;
  btn: HTMLButtonElement;
  count: number;
  picker: { less: HTMLButtonElement; shown: HTMLSpanElement; more: HTMLButtonElement } | null;
}

/**
 * Builds the stores bar (name, year, stores, people, mood), the Petitions and
 * Commands panel and the Goals panel inside `layout` once (docs/design.md §14),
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
  // Mood with its band and reasons, in words (§7).
  const mood = el('p', 'mood');
  layout.status.append(title, subtitle, storeList, census, mood);

  // One panel for the lord's decisions (§14): the People line on top, then the
  // petitions, the build queue and the Commands list.
  const actions = panel('Petitions and Commands');
  actions.classList.add('actions-panel');
  // People choose their own work (§4): the lines show who does what, with no controls.
  const peopleText = el('p');
  const toolsText = el('p');
  actions.append(peopleText, toolsText);

  const buildList = el('ul', 'rows');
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
    // The bar repeats the work count in the label, for a quick look.
    const progress = el('progress');
    progress.setAttribute('aria-hidden', 'true');
    const cancel = button('Cancel', () => act((r) => cancelOrder(r, i)));
    const li = el('li');
    li.append(label, progress, cancel);
    li.hidden = true;
    queueList.append(li);
    return { li, label, progress, cancel };
  });

  // Open petitions, highest backers first (§8, §14): a card each. One card per building that can
  // be petitioned for, made once and reused, so a focused Grant or Refuse button keeps focus; a
  // card answers for the petition it shows.
  const petitionStatus = el('p', 'note', 'No petitions.');
  const petitionList = el('ul', 'cards petitions');
  petitionList.setAttribute('role', 'list');
  const petitionCards = PETITIONABLE.map(() => {
    const card: PetitionCard = {
      building: null,
      li: el('li', 'card'),
      title: el('strong', 'card-title'),
      asks: el('p'),
      urgency: el('meter'),
      urgencyText: el('span'),
      cost: el('p'),
      gives: el('p'),
      blocked: el('p', 'note'),
      grant: button('Grant', () => card.building && act((r) => grant(r, card.building!))),
      refuse: button('Refuse', () => card.building && act((r) => refuse(r, card.building!))),
    };
    // The bar's length shows the backer share; the words beside it say the same, so
    // urgency is never shown by colour alone.
    card.urgency.min = 0;
    card.urgency.max = 1;
    card.urgency.setAttribute('aria-hidden', 'true');
    const urgency = el('p', 'urgency');
    urgency.append(card.urgency, card.urgencyText);
    const controls = el('span', 'controls');
    controls.append(card.grant, card.refuse);
    card.li.append(card.title, card.asks, urgency, card.cost, card.gives, card.blocked, controls);
    card.li.hidden = true;
    petitionList.append(card.li);
    return card;
  });
  actions.append(
    el('h3', undefined, 'Petitions'),
    petitionStatus,
    petitionList,
    el('h3', undefined, 'Queue'),
    queueStatus,
    queueList,
    el('h3', undefined, 'Commands'),
    buildList,
  );
  layout.actions.append(actions);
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

    setText(census, `Population ${population(realm)} / ${housingCap(realm)}`);
    setText(mood, moodLine(realm));
    setText(peopleText, peopleLine(realm));
    setText(toolsText, toolsLine(realm));

    const asked = petitionView(realm);
    setText(petitionStatus, asked.length === 0 ? 'No petitions.' : `${asked.length} open.`);
    petitionCards.forEach((card, i) => {
      const p = asked[i];
      card.building = p?.building ?? null;
      card.li.hidden = !p;
      if (!p) return;
      setText(card.title, p.label);
      setText(card.asks, `${p.asks}.`);
      if (card.urgency.value !== p.share) card.urgency.value = p.share;
      setText(card.urgencyText, `Urgency ${Math.round(p.share * 100)}% of the people`);
      setText(card.cost, `Costs ${formatCost(p.cost)}.`);
      setText(card.gives, p.gives ? `Gives: ${p.gives}.` : '');
      card.gives.hidden = !p.gives;
      // The reason a petition can't be granted is in the text, never only in the greyed button.
      setText(card.blocked, p.blocked === null ? '' : `Can't grant: ${p.blocked}.`);
      card.blocked.hidden = p.blocked === null;
      setEnabled(card.grant, p.blocked === null);
      setLabel(card.grant, `Grant ${p.label}`);
      setLabel(card.refuse, `Refuse ${p.label}`);
    });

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
      const block = orderBlock(realm, c, count);
      const price = `${formatCost(orderCost(realm, c, count))}; ${orderWork(realm, c, count)} work`;
      if (atMax(realm, c)) setText(btn, !done ? 'Queued' : levelled ? 'Top level' : 'Built');
      else if (locked) setText(btn, `Needs: ${needs.map(needText).join(', ')}`);
      // Greyed with the reason (§9): queue full, cost over a cap, too many for its limit.
      else if (block) setText(btn, block);
      else if (levelled) setText(btn, `Upgrade to level ${have + queued(realm, c) + 1} (${price})`);
      else if (row.picker) setText(btn, `Build ${count} (${price})`);
      else setText(btn, `Build (${price})`);
      setLabel(btn, `${name}: ${btn.textContent}`);
      setEnabled(btn, block === null);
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
        ? `Empty. Up to ${QUEUE_MAX} sites.`
        : realm.jobs.builder === 0
          ? `${view.length} / ${QUEUE_MAX} sites. Waiting: no builders.`
          : `${view.length} / ${QUEUE_MAX} sites.`,
    );
    queueRows.forEach(({ li, label, progress, cancel }, i) => {
      const o = view[i];
      li.hidden = !o;
      if (!o) return;
      const left =
        o.secondsLeft === null || !Number.isFinite(o.secondsLeft)
          ? 'waiting'
          : `${Math.ceil(o.secondsLeft)} s left`;
      // A site waits for its cost before work starts (§6).
      const who = `asked for by ${ASKED_BY[o.by]}`;
      setText(
        label,
        o.waitsFor !== null
          ? `${o.label}, ${who}: waits for ${o.waitsFor}`
          : `${o.label}, ${who}: ${Math.floor(o.done)} / ${o.work} work, ${left}`,
      );
      if (progress.max !== o.work) progress.max = o.work;
      if (progress.value !== o.done) progress.value = o.done;
      setLabel(cancel, `Cancel ${o.label}`);
    });
  };
}
