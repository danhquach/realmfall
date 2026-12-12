import {
  BUILD_MAX,
  CONSTRUCTION_INFO,
  CATEGORIES,
  CATEGORY_NAMES,
  emptySlots,
  CORE_GOODS,
  GROUPED,
  QUEUE_MAX,
  RESOURCES,
  TRAIN,
  armyLine,
  cancelTraining,
  invasionWarning,
  wallLine,
  shownArms,
  train,
  trainingView,
  unitRows,
  UNITS,
  atMax,
  buildingDetail,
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
  JOB_ROW_NAMES,
  jobRows,
  toolsLine,
  population,
  queueView,
  petitionView,
  queued,
  rates,
  refuse,
  slotPetitions,
  storeCaps,
  unmetNeeds,
  type Category,
  type Construction,
  type Cost,
  type Realm,
  type Requester,
} from '../core/realm.ts';
import { button, el, fullText, panel, setEnabled, setLabel, setText } from './dom.ts';
import { mountGoalsPanel } from './goalsPanel.ts';
import { mountRivalsPanel } from './rivalsPanel.ts';
import type { Layout } from './layout.ts';
import { spriteUrl } from './sprites.ts';

/** Applies a player action: the caller swaps in the returned realm and redraws. */
export type Act = (change: (realm: Realm) => Realm) => void;

/**
 * When focus is inside `gone`, which is about to be emptied or hidden, moves it to `to`, so a
 * keyboard player isn't dropped to the top of the page (§14).
 */
function keepFocus(gone: HTMLElement, to: HTMLElement): void {
  if (gone.contains(document.activeElement)) to.focus();
}

/** Puts `status` beside the tile's heading. */
function withStatus(tile: HTMLElement, status: HTMLElement): void {
  const heading = tile.firstElementChild!;
  const head = el('div', 'panel-head');
  heading.replaceWith(head);
  head.append(heading, status);
}

/** "360 wood, 40 ore"; "free" for an empty cost. */
function formatCost(cost: Cost): string {
  const parts = RESOURCES.filter((k) => cost[k] !== undefined).map((k) => `${cost[k]} ${k}`);
  return parts.length > 0 ? parts.join(', ') : 'free';
}

/** A category's heading row inside a list (§5, §14). */
function groupHead(category: Category): HTMLLIElement {
  const li = el('li', 'group-head');
  li.append(el('h3', undefined, CATEGORY_NAMES[category]));
  return li;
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

/** One Buildings row: the building and its command; buildings (not levels) also pick how many to build at once. */
interface BuildRow {
  c: Construction;
  li: HTMLLIElement;
  label: HTMLSpanElement;
  detail: HTMLSpanElement;
  btn: HTMLButtonElement;
  count: number;
  picker: { less: HTMLButtonElement; shown: HTMLSpanElement; more: HTMLButtonElement } | null;
}

/**
 * Builds the stores bar (name, year, stores, people, mood) and the Petitions,
 * Buildings, People, Goals and build queue tiles inside `layout` once (docs/design.md §14),
 * and returns the function that refreshes them from a realm. Controls are
 * created once and kept, so keyboard focus survives the per-frame redraw.
 */
export function mountRealmPanels(layout: Layout, act: Act): (realm: Realm) => void {
  const title = el('h1');
  const subtitle = el('p', 'subtitle');
  const storeList = el('dl', 'stores');
  storeList.setAttribute('aria-label', 'Stores');
  const storeRows = CORE_GOODS.map((k) => {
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
  // Two rows (§14): the realm, its people and mood; then its stores.
  const realmRow = el('div', 'status-row');
  realmRow.append(title, subtitle, census, mood);
  const storesRow = el('div', 'status-row');
  storesRow.append(storeList);
  // Gold and the weapon goods (§14, §21) sit on a third row of their own, each its amount and cap,
  // only while they matter. The row is always there, every good laid out, and one that doesn't
  // matter yet is only invisible, so the bar never changes height.
  const armsList = el('dl', 'stores arms');
  armsList.setAttribute('aria-label', 'Gold and weapons');
  const armsRows = RESOURCES.slice(CORE_GOODS.length).map((k) => {
    const value = el('dd');
    const item = el('div');
    item.append(el('dt', undefined, k), value);
    armsList.append(item);
    return { k, item, value };
  });
  const armsRow = el('div', 'status-row');
  armsRow.append(armsList);
  layout.status.append(realmRow, storesRow, armsRow);

  // The tiles (§14): Petitions and Buildings are the lord's decisions; People and the build queue
  // show the village at work, which needs no answer.
  const petitionsPanel = panel('Petitions');
  const buildingsPanel = panel('Buildings');
  const peoplePanel = panel('People');
  const queuePanel = panel('Build queue');
  // People choose their own work (§4): a row per job, every job always shown, with no controls.
  const jobList = el('ul', 'rows jobs');
  jobList.setAttribute('role', 'list');
  const jobItems = JOB_ROW_NAMES.map((name) => {
    const count = el('span', 'count');
    const li = el('li');
    li.append(el('span', 'label', name), count);
    jobList.append(li);
    return count;
  });
  const toolsText = el('p', 'people-line');
  // People build their basic needs themselves (§6); everything else waits for the lord.
  const ownSites = el('p', 'own-sites');
  peoplePanel.append(jobList, toolsText, ownSites);

  const buildList = el('ul', 'rows building-list');
  buildList.setAttribute('role', 'list');
  // Grouped by category, each under its heading (§5, §14).
  let lastCategory: Category | null = null;
  const buildRows = GROUPED.map((c) => {
    if (CONSTRUCTION_INFO[c].category !== lastCategory) {
      lastCategory = CONSTRUCTION_INFO[c].category;
      buildList.append(groupHead(lastCategory));
    }
    const label = el('span', 'label');
    const detail = el('span', 'detail');
    const btn = button('', () => act((r) => order(r, c, row.count)));
    btn.classList.add('order');
    const row: BuildRow = { c, li: el('li'), label, detail, btn, count: 1, picker: null };
    // The sprite is decoration: the row's text names the building (§15).
    const sprite = el('img', 'sprite');
    sprite.src = spriteUrl(c);
    sprite.alt = '';
    sprite.width = 32;
    sprite.height = 32;
    const info = el('span', 'info');
    info.append(label, detail);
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
    row.li.append(sprite, info, controls);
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

  // The Army (§14, §21): a row per unit type, always the same six, then the training list, one
  // row per queue place made once so a focused Cancel keeps focus.
  const armyPanel = panel('Army');
  const armyText = el('p', 'army-line');
  // The Wall (§22) and the announced invasion (§22): the warning keeps three lines of height empty or not (§14).
  const wallText = el('p', 'wall-line');
  const warnText = el('p', 'warn-line');
  const unitList = el('ul', 'rows units');
  unitList.setAttribute('role', 'list');
  const unitUi = UNITS.map((unit) => {
    const label = el('span', 'label');
    const detail = el('span', 'detail');
    const info = el('span', 'info');
    info.append(label, detail);
    const btn = button('Train', () => act((r) => train(r, unit)));
    btn.classList.add('order');
    const li = el('li');
    li.append(info, btn);
    unitList.append(li);
    return { label, detail, btn };
  });
  const trainStatus = el('p', 'note');
  // Focus lands here when the recruit whose Cancel had it leaves the list.
  trainStatus.tabIndex = -1;
  const trainList = el('ul', 'rows training');
  trainList.setAttribute('role', 'list');
  const recruitUi = Array.from({ length: TRAIN.queueMax }, (_, i) => {
    const label = el('span', 'label');
    const cancel = button('Cancel', () => act((r) => cancelTraining(r, i)));
    const li = el('li');
    li.append(label, cancel);
    li.hidden = true;
    trainList.append(li);
    return { li, label, cancel };
  });
  withStatus(armyPanel, trainStatus);
  armyPanel.append(armyText, wallText, warnText, unitList, trainList);
  layout.army.append(armyPanel);

  // Open petitions, highest backers first (§8, §14): a card each. One card per building that can
  // be petitioned for, made once and reused, so a focused Grant or Refuse button keeps focus; a
  // card answers for the petition it shows.
  const petitionStatus = el('p', 'note', 'No petitions.');
  // Focus lands here when the petition whose Grant or Refuse had it closes.
  petitionStatus.tabIndex = -1;
  const petitionList = el('ul', 'cards petitions');
  petitionList.setAttribute('role', 'list');
  // The cards are grouped by category, each group keeping its own cards (§8, §14), so a card
  // never moves into another group; a card's title names its category.
  const petitionGroups = CATEGORIES.flatMap((category) => {
    const members = PETITIONABLE.filter((c) => CONSTRUCTION_INFO[c].category === category);
    return members.length === 0 ? [] : [{ category, cards: members.map(makeCard) }];
  });
  let petitionSlots = emptySlots(petitionGroups.map((g) => g.cards.length));
  function makeCard(): PetitionCard {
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
    urgency.append(card.urgencyText, card.urgency);
    const controls = el('span', 'controls');
    controls.append(card.grant, card.refuse);
    card.li.append(card.title, card.asks, urgency, card.cost, card.gives, card.blocked, controls);
    card.li.hidden = true;
    petitionList.append(card.li);
    return card;
  }
  // Each status line sits beside its tile's heading, so it takes no row of its own.
  withStatus(petitionsPanel, petitionStatus);
  withStatus(queuePanel, queueStatus);
  petitionsPanel.append(petitionList);
  buildingsPanel.append(buildList);
  queuePanel.append(queueList);
  layout.petitions.append(petitionsPanel);
  layout.buildings.append(buildingsPanel);
  layout.people.append(peoplePanel);
  layout.queue.append(queuePanel);
  const renderGoals = mountGoalsPanel(layout.goals);
  const renderRivals = mountRivalsPanel(layout.rivals, act);

  return (realm) => {
    renderGoals(realm);
    renderRivals(realm);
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

    const shown = new Set(shownArms(realm));
    for (const { k, item, value } of armsRows) {
      item.style.visibility = shown.has(k) ? 'visible' : 'hidden';
      setText(value, `${Math.floor(realm.stores[k])}/${caps[k]}`);
    }

    const pad = (n: number) => String(n).padStart(4);
    setText(
      census,
      `Population ${pad(population(realm))} / ${String(housingCap(realm)).padEnd(4)}`,
    );
    setText(mood, moodLine(realm));
    // The line is cut to one row on screen so the bar keeps its height; the full text is its title.
    fullText(mood);
    jobRows(realm).forEach(({ count }, i) => setText(jobItems[i]!, String(count).padStart(4)));
    setText(toolsText, toolsLine(realm));
    fullText(toolsText);

    setText(armyText, armyLine(realm));
    fullText(armyText);
    setText(wallText, wallLine(realm));
    fullText(wallText);
    setText(warnText, invasionWarning(realm) ?? '');
    fullText(warnText);
    unitRows(realm).forEach(({ name, count, stock, block }, i) => {
      const { label, detail, btn } = unitUi[i]!;
      setText(label, `${name}  ${count}`);
      setText(detail, stock);
      fullText(detail);
      setText(btn, block ?? 'Train');
      // Cut short on screen, its full text a tooltip (§14).
      fullText(btn);
      setLabel(btn, `${name}: ${btn.textContent}`);
      setEnabled(btn, block === null);
    });
    const recruits = trainingView(realm);
    setText(trainStatus, `${recruits.length} / ${TRAIN.queueMax} training`);
    recruitUi.forEach(({ li, label, cancel }, i) => {
      const r = recruits[i];
      if (!r) keepFocus(li, trainStatus);
      li.hidden = !r;
      if (!r) return;
      setText(
        label,
        `${r.name}: ${r.secondsLeft === null ? 'waits for a free Barracks' : `${r.secondsLeft} s left`}`,
      );
      setLabel(cancel, `Cancel ${r.name}`);
    });

    const asked = petitionView(realm);
    layout.setWaiting(asked.length);
    setText(petitionStatus, asked.length === 0 ? 'No petitions.' : `${asked.length} open.`);
    const byBuilding = new Map(asked.map((p) => [p.building, p]));
    const groupIndex = (c: Construction) =>
      petitionGroups.findIndex((g) => g.category === CONSTRUCTION_INFO[c].category);
    // Where each petition sits is decided in slotPetitions() (§14): nothing on show moves while
    // the player points at or is focused in the list; a screen with no hover (a touch screen keeps
    // :hover after a tap) counts focus only, and a waiting petition is seated after DEFER_MAX_MS.
    const hovers = matchMedia('(hover: hover)').matches;
    petitionSlots = slotPetitions(
      petitionSlots,
      asked.map((p) => p.building),
      groupIndex,
      !petitionList.matches(hovers ? ':hover, :focus-within' : ':focus-within'),
      performance.now(),
    );
    petitionGroups.forEach(({ category, cards }, g) => {
      cards.forEach((card, i) => {
        const building = petitionSlots.slots[g]![i] ?? null;
        if (card.building && card.building !== building && !byBuilding.has(card.building))
          keepFocus(card.li, petitionStatus);
        card.building = building;
        const p = building ? byBuilding.get(building) : undefined;
        card.li.hidden = i >= petitionSlots.shown[g]!;
        card.li.classList.toggle('closed', !p);
        card.li.inert = !p;
        if (!p) return;
        setText(card.title, `${p.label} · ${CATEGORY_NAMES[category]}`);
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
    });

    for (const row of buildRows) {
      const { c, li, label, detail, btn, count } = row;
      const { name, levelled } = CONSTRUCTION_INFO[c];
      const have = built(realm, c);
      setText(label, levelled ? `${name} level ${have}` : `${name}  ${have}`);
      setText(detail, buildingDetail(realm, c));
      const needs = unmetNeeds(realm, c);
      // A building already at its max stays built even if its requirement is lost (§5).
      const locked = needs.length > 0 && !atMax(realm, c);
      li.classList.toggle('locked', locked);
      const done = have >= CONSTRUCTION_INFO[c].max;
      const block = orderBlock(realm, c, count);
      const price = `${formatCost(orderCost(realm, c, count))}, ${orderWork(realm, c, count)} work`;
      const next = have + queued(realm, c) + 1;
      if (atMax(realm, c)) setText(btn, !done ? 'Queued' : levelled ? 'Top level' : 'Built');
      else if (locked) setText(btn, `Needs: ${needs.map(needText).join(', ')}`);
      // Greyed with the reason (§9): queue full, cost over a cap, too many for its limit.
      else if (block) setText(btn, block);
      else if (levelled) setText(btn, `Upgrade · ${price}`);
      else if (row.picker) setText(btn, `Build ${count} · ${price}`);
      else setText(btn, `Build · ${price}`);
      // The button keeps one width (§14): cut short on screen, its full text a tooltip.
      fullText(btn);
      setLabel(
        btn,
        levelled && !atMax(realm, c) && !locked && !block
          ? `${name}: Upgrade to level ${next} · ${price}`
          : `${name}: ${btn.textContent}`,
      );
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
        : "People build Houses, Wheat farms and Woodcutter's camps on their own when they need them.",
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
      // What matters most comes first, so a slot cut short still shows it. A site waits for its
      // cost before work starts (§6).
      const who = `asked for by ${ASKED_BY[o.by]}`;
      setText(
        label,
        o.waitsFor !== null
          ? `${o.label}: waits for ${o.waitsFor}, ${who}`
          : `${o.label}: ${Math.floor(o.done)} / ${o.work} work, ${left}, ${who}`,
      );
      fullText(label);
      if (progress.max !== o.work) progress.max = o.work;
      if (progress.value !== o.done) progress.value = o.done;
      setLabel(cancel, `Cancel ${o.label}`);
    });
  };
}
