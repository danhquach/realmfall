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

/**
 * When focus is inside `gone`, which is about to be emptied or hidden, moves it to `to`, so a
 * keyboard player isn't dropped to the top of the page (§14).
 */
function keepFocus(gone: HTMLElement, to: HTMLElement): void {
  if (gone.contains(document.activeElement)) to.focus();
}

/** A line cut short on screen keeps its whole text as a tooltip. */
function fullText(line: HTMLElement): void {
  const text = line.textContent ?? '';
  if (line.title !== text) line.title = text;
}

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

  // Two panels (§14): the lord's decisions (petitions and Commands), and the village at work
  // (who does what, what people build on their own and the build queue), which needs no answer.
  const actions = panel('Your decisions');
  actions.classList.add('actions-panel');
  const work = panel('The village at work');
  work.classList.add('work-panel');
  // People choose their own work (§4): the lines show who does what, with no controls.
  const peopleText = el('p', 'people-line');
  const toolsText = el('p', 'people-line');
  // People build their basic needs themselves (§6); everything else waits for the lord.
  const ownSites = el('p', 'own-sites');
  work.append(peopleText, toolsText, ownSites);

  const buildList = el('ul', 'rows');
  const buildRows = CONSTRUCTIONS.map((c) => {
    const label = el('span', 'label');
    const btn = button('', () => act((r) => order(r, c, row.count)));
    btn.classList.add('order');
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
  // Focus lands here when the site whose Cancel had it leaves the queue.
  queueStatus.tabIndex = -1;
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
    queueList.append(li);
    return { li, label, progress, cancel };
  });

  // Open petitions, highest backers first (§8, §14): a card each. One card per building that can
  // be petitioned for, made once and reused, so a focused Grant or Refuse button keeps focus; a
  // card answers for the petition it shows.
  const petitionStatus = el('p', 'note', 'No petitions.');
  // Focus lands here when the petition whose Grant or Refuse had it closes.
  petitionStatus.tabIndex = -1;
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
    el('h3', undefined, 'Commands'),
    buildList,
  );
  work.append(el('h3', undefined, 'Build queue'), queueStatus, queueList);
  layout.actions.append(actions);
  layout.work.append(work);
  const renderGoals = mountGoalsPanel(layout.goals);

  return (realm) => {
    renderGoals(realm);
    setText(title, realm.name);
    // Padded so a new digit doesn't reflow the bar (§14).
    setText(subtitle, `Year ${String(realm.year).padEnd(4)}`);

    const r = rates(realm);
    const caps = storeCaps(realm);
    for (const { k, amount, rate } of storeRows) {
      // Padded to the cap's width so a changing number never reflows the bar.
      const cap = String(caps[k]);
      const width = Math.max(4, cap.length);
      setText(
        amount,
        `${String(Math.floor(realm.stores[k])).padStart(width)} / ${cap.padEnd(width)}`,
      );
      // Round first so a tiny drain doesn't show as a red "-0.0".
      const shown = Math.round(r[k] * 10) / 10;
      setText(rate, `${shown < 0 ? '−' : '+'}${Math.abs(shown).toFixed(1)}/s`.padStart(7));
      rate.classList.toggle('negative', shown < 0);
    }

    const pad = (n: number) => String(n).padStart(4);
    setText(
      census,
      `Population ${pad(population(realm))} / ${String(housingCap(realm)).padEnd(4)}`,
    );
    setText(mood, moodLine(realm));
    // The line is cut to one row on screen so the bar keeps its height; the full text is its title.
    fullText(mood);
    setText(peopleText, peopleLine(realm));
    setText(toolsText, toolsLine(realm));
    fullText(peopleText);
    fullText(toolsText);

    const asked = petitionView(realm);
    layout.setWaiting(asked.length);
    setText(petitionStatus, asked.length === 0 ? 'No petitions.' : `${asked.length} open.`);
    // A card keeps its petition until it closes and a new petition takes the first free card, so
    // a Grant or Refuse button never swaps petitions under the pointer (§14). A closed card in
    // front of an open one keeps its place, empty, so the cards after it don't move up.
    const byBuilding = new Map(asked.map((p) => [p.building, p]));
    for (const card of petitionCards)
      if (card.building && !byBuilding.has(card.building)) {
        keepFocus(card.li, petitionStatus);
        card.building = null;
      }
    for (const p of asked)
      if (!petitionCards.some((c) => c.building === p.building)) {
        const free = petitionCards.find((c) => c.building === null);
        if (free) free.building = p.building;
      }
    // Gaps left by closed cards close up while the player isn't pointing at or focused in the
    // list, so the cards move only when no one is about to press one.
    if (!petitionList.matches(':hover, :focus-within')) {
      const open = petitionCards.map((c) => c.building).filter((b) => b !== null);
      petitionCards.forEach((c, i) => (c.building = open[i] ?? null));
    }
    const lastUsed = petitionCards.findLastIndex((c) => c.building !== null);
    petitionCards.forEach((card, i) => {
      const p = card.building ? byBuilding.get(card.building) : undefined;
      card.li.hidden = !p && i > lastUsed;
      card.li.classList.toggle('closed', !p);
      card.li.inert = !p;
      if (!p) return;
      setText(card.title, p.label);
      setText(card.asks, `${p.asks}.`);
      if (card.urgency.value !== p.share) card.urgency.value = p.share;
      setText(card.urgencyText, `Urgency ${Math.round(p.share * 100)}% of the people`);
      setText(card.cost, `Costs ${formatCost(p.cost)}.`);
      setText(card.gives, p.gives ? `Gives: ${p.gives}.` : '');
      // The reason a petition can't be granted is in the text, never only in the greyed button.
      // Its line keeps its place either way, so the card never changes height (§14).
      setText(
        card.blocked,
        p.blocked === null ? 'Can be granted now.' : `Can't grant: ${p.blocked}.`,
      );
      for (const line of [card.asks, card.cost, card.gives, card.blocked]) fullText(line);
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
    const theirs = view.filter((o) => o.by === 'people').map((o) => o.label);
    setText(
      ownSites,
      theirs.length > 0
        ? `People are building on their own: ${theirs.join(', ')}.`
        : "People build Houses, Farms and Woodcutter's camps on their own when they need them.",
    );
    fullText(ownSites);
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
      // Every slot keeps its row, so a site coming or going moves nothing else (§14).
      li.classList.toggle('empty', !o);
      progress.hidden = !o;
      cancel.hidden = !o;
      if (!o) {
        keepFocus(li, queueStatus);
        setText(label, `Slot ${i + 1}: free`);
        return;
      }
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
      fullText(label);
      if (progress.max !== o.work) progress.max = o.work;
      if (progress.value !== o.done) progress.value = o.done;
      setLabel(cancel, `Cancel ${o.label}`);
    });
  };
}
