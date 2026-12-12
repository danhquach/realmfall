import {
  BUILD_MAX,
  CONSTRUCTION_INFO,
  CATEGORIES,
  CATEGORY_NAMES,
  CARD,
  CARD_IDS,
  cardViews,
  emptySlots,
  GROUPED,
  QUEUE_MAX,
  RESOURCES,
  TRAIN,
  armyLine,
  cancelTraining,
  invasionWarning,
  wallLine,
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
  armyBox,
  GOOD_LINES,
  militaryLineShown,
  moodBox,
  moreCue,
  peopleBox,
  storeBoxes,
  type BoxState,
  type HeaderLine,
  type HiddenMarks,
  needText,
  order,
  orderCost,
  orderWork,
  PETITIONABLE,
  JOB_ROW_NAMES,
  jobRows,
  toolsLine,
  queueView,
  petitionView,
  queued,
  refuse,
  slotPetitions,
  unmetNeeds,
  type CardId,
  type Construction,
  type Cost,
  type Realm,
  type Requester,
} from '../core/realm.ts';
import { standing, tabForKey, tabGroups } from './buildingTabs.ts';
import { button, el, fullText, keepFocus, panel, setEnabled, setLabel, setText } from './dom.ts';
import { makeEventCards, paintEventCard } from './eventCards.ts';
import { mountGoalsPanel } from './goalsPanel.ts';
import { mountRivalsPanel } from './rivalsPanel.ts';
import type { Layout } from './layout.ts';
import { spriteUrl } from './sprites.ts';

/** Applies a player action: the caller swaps in the returned realm and redraws. */
export type Act = (change: (realm: Realm) => Realm) => void;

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
  // The stores bar (§14): the realm's name and year, then a fixed-width box for its people, its mood
  // and every good in RESOURCES, so a new good gets a box without any change here. Gold and the
  // weapon goods are only invisible until they matter, so the bar keeps its height.
  const realmId = el('div', 'realm-id');
  // On a phone the cell also counts the boxes that don't fit in the bar (§14).
  // It is a button that opens the bar to show them all, and closes it again.
  let expanded = false;
  let cut: { hidden: number; marks: HiddenMarks } = { hidden: 0, marks: {} };
  // Written at once on a press, and again every frame, so the label never lags a frame behind.
  function paintMore(): void {
    const cue = moreCue(cut.hidden, expanded, cut.marks);
    more.hidden = !cue.visible;
    setText(more, cue.text);
    setLabel(more, cue.label);
    more.setAttribute('aria-expanded', String(expanded));
  }
  const more = button('', () => {
    expanded = !expanded;
    bar?.setAttribute('data-expanded', String(expanded));
    paintMore();
  });
  more.classList.add('more');
  realmId.append(title, subtitle, more);
  // Two lines (§14): the kingdom's goods, people and mood; then the military goods and the army. Which
  // line a good is on comes from GOOD_LINES. The military line is dropped while it has nothing to show.
  const makeLine = (name: string, label: string) => {
    const list = el('ul', `boxes ${name}`);
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', label);
    return list;
  };
  const lists: Record<HeaderLine, HTMLUListElement> = {
    kingdom: makeLine('kingdom', 'Kingdom: stores, people and mood'),
    military: makeLine('military', 'Military: weapons, horses and soldiers'),
  };
  const makeBox = (kind: string, line: HeaderLine) => {
    const name = el('span', 'box-name');
    const amount = el('span', 'box-amount');
    const note = el('span', 'box-note');
    const li = el('li', `box ${kind}`);
    li.dataset.line = line;
    if (kind !== 'good') li.dataset.shown = 'true';
    li.append(name, amount, note);
    lists[line].append(li);
    return { li, name, amount, note };
  };
  const goodUi = new Map(RESOURCES.map((k) => [k, makeBox('good', GOOD_LINES[k])]));
  const peopleUi = makeBox('people', 'kingdom');
  const moodUi = makeBox('mood', 'kingdom');
  const armyUi = makeBox('army', 'military');
  // Every box that can be cut off on a phone, in bar order.
  const cuttable = [...goodUi.values(), armyUi].sort(
    (a, b) => Number(a.li.dataset.line === 'military') - Number(b.li.dataset.line === 'military'),
  );
  const setState = (li: HTMLElement, state: BoxState, label: string) => {
    if (li.dataset.state !== state) li.dataset.state = state;
    if (li.title !== label) li.title = label;
  };
  const phone = matchMedia('(max-width: 699px)');
  const bar = layout.status.closest('header');
  const grid = el('div', 'box-grid');
  grid.append(realmId, lists.kingdom, lists.military);
  layout.status.append(grid);

  // The tiles (§14): Petitions and Buildings are the lord's decisions; People and the build queue
  // show the village at work, which needs no answer.
  const petitionsPanel = panel('Petitions and events');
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

  // One tab per category, in order, each with its own list (§5, §14). The chosen tab lives here, so
  // the redraws keep it.
  const tabList = el('div', 'building-tabs');
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Building categories');
  const tabs = tabGroups().map((group, i) => {
    const tab = button('', () => selectTab(i));
    tab.setAttribute('role', 'tab');
    tab.id = `building-tab-${group.category}`;
    const list = el('ul', 'rows building-list');
    list.setAttribute('role', 'list');
    const pane = el('div', 'tab-panel');
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', tab.id);
    pane.append(list);
    return { group, tab, list, pane };
  });
  let chosenTab = 0;
  const selectTab = (i: number, focus = false) => {
    chosenTab = i;
    tabs.forEach((t, j) => {
      t.tab.setAttribute('aria-selected', String(j === i));
      t.tab.tabIndex = j === i ? 0 : -1;
      t.pane.hidden = j !== i;
    });
    if (focus) tabs[i]!.tab.focus();
  };
  tabList.addEventListener('keydown', (e) => {
    const to = tabForKey(e.key, chosenTab, tabs.length);
    if (to === null) return;
    e.preventDefault();
    selectTab(to, true);
  });
  tabList.append(...tabs.map((t) => t.tab));
  selectTab(0);
  const buildRows = GROUPED.map((c) => {
    const { list: buildList } = tabs.find((t) => t.group.buildings.includes(c))!;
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
  const petitionStatus = el('p', 'note', 'Nothing open.');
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
  // The event cards (§12) are the last group of the same list, after the petitions (§14).
  const eventCards = makeEventCards(act);
  const eventGroup = petitionGroups.length;
  type Entry = Construction | CardId;
  let petitionSlots = emptySlots<Entry>([
    ...petitionGroups.map((g) => g.cards.length),
    CARD.maxOpen,
  ]);
  function makeCard(): PetitionCard {
    const card: PetitionCard = {
      building: null,
      li: el('li', 'card'),
      title: el('strong', 'card-title'),
      asks: el('p', 'asks'),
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
  petitionList.append(...eventCards.map((c) => c.li));
  petitionsPanel.append(petitionList);
  buildingsPanel.append(tabList, ...tabs.map((t) => t.pane));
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
    // Cut short in its fixed box, so the whole name is a tooltip.
    fullText(title);
    // Padded so a new digit doesn't reflow the bar (§14).
    setText(subtitle, `Year ${String(realm.year).padEnd(4)}`);

    for (const box of storeBoxes(realm)) {
      const ui = goodUi.get(box.good);
      if (!ui) continue;
      setText(ui.name, box.name);
      setText(ui.amount, box.amount);
      setText(ui.note, box.rate);
      // Invisible but reserved on a wide screen; taking no room on a phone (§14).
      if (ui.li.dataset.shown !== String(box.shown)) ui.li.dataset.shown = String(box.shown);
      setState(ui.li, box.state, box.label);
    }
    // Line 2 is gone, not an empty row, until a military good or a soldier shows (§14).
    const military = militaryLineShown(realm);
    if (lists.military.hidden === military) lists.military.hidden = !military;
    for (const [ui, box] of [
      [peopleUi, peopleBox(realm)],
      [moodUi, moodBox(realm)],
      [armyUi, armyBox(realm)],
    ] as const) {
      setText(ui.name, box.name);
      setText(ui.amount, box.value);
      setText(ui.note, box.note);
      setState(ui.li, box.state, box.label);
    }
    // Line 2 starts a new row of the phone grid: its first shown box is marked, and the CSS puts it in column 1.
    const first = cuttable.find(
      ({ li }) => li.dataset.line === 'military' && li.dataset.shown === 'true',
    );
    for (const { li } of cuttable) {
      if (li.dataset.line !== 'military') continue;
      const isFirst = li === first?.li;
      if ((li.dataset.first === 'true') !== isFirst) {
        if (isFirst) li.dataset.first = 'true';
        else delete li.dataset.first;
      }
    }
    // On a phone the bar is three rows and does not scroll: say how many shown goods don't fit.
    // Their marks (Out, Low, Full) are named on the button, so a mark is never out of sight.
    if (phone.matches && bar && !expanded) {
      const bottom = bar.getBoundingClientRect().bottom;
      cut = { hidden: 0, marks: {} };
      for (const { li } of cuttable) {
        if (li.dataset.shown !== 'true' || li.getBoundingClientRect().bottom <= bottom) continue;
        cut.hidden++;
        const state = li.dataset.state as BoxState | undefined;
        if (state && state !== 'ok') cut.marks[state] = (cut.marks[state] ?? 0) + 1;
      }
    } else if (!phone.matches) cut = { hidden: 0, marks: {} };
    paintMore();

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
    layout.setWaiting(asked.length + realm.cards.length);
    const events = cardViews(realm);
    const open = asked.length + events.length;
    setText(petitionStatus, open === 0 ? 'Nothing open.' : `${open} open.`);
    const byBuilding = new Map(asked.map((p) => [p.building, p]));
    const groupIndex = (c: Entry) =>
      (CARD_IDS as readonly string[]).includes(c)
        ? eventGroup
        : petitionGroups.findIndex(
            (g) => g.category === CONSTRUCTION_INFO[c as Construction].category,
          );
    // Where each petition sits is decided in slotPetitions() (§14): nothing on show moves while
    // the player points at or is focused in the list; a screen with no hover (a touch screen keeps
    // :hover after a tap) counts focus only, and a waiting petition is seated after DEFER_MAX_MS.
    const hovers = matchMedia('(hover: hover)').matches;
    petitionSlots = slotPetitions<Entry>(
      petitionSlots,
      [...asked.map((p) => p.building), ...events.map((v) => v.id)],
      groupIndex,
      !petitionList.matches(hovers ? ':hover, :focus-within' : ':focus-within'),
      performance.now(),
    );
    petitionGroups.forEach(({ category, cards }, g) => {
      cards.forEach((card, i) => {
        const building = (petitionSlots.slots[g]![i] as Construction | null) ?? null;
        if (card.building && card.building !== building && !byBuilding.has(card.building))
          keepFocus(card.li, petitionStatus);
        card.building = building;
        const p = building ? byBuilding.get(building) : undefined;
        card.li.hidden = i >= petitionSlots.shown[g]!;
        card.li.classList.toggle('closed', !p);
        card.li.inert = !p;
        if (!p) return;
        setText(card.title, `${p.label} · ${CATEGORY_NAMES[category]}`);
        // One line: faction, backers and what a grant would refuse (§8, §14); the whole text is a tooltip.
        const refuses = p.blocks.length > 0 ? ` · refuses ${p.blocks.join(', ')}` : '';
        setText(card.asks, `${p.faction} · ${p.backers} of ${p.people}${refuses}`);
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

    const byCard = new Map(events.map((v) => [v.id, v]));
    eventCards.forEach((card, i) => {
      const id = (petitionSlots.slots[eventGroup]![i] as CardId | null) ?? null;
      if (card.id && card.id !== id && !byCard.has(card.id)) keepFocus(card.li, petitionStatus);
      card.id = id;
      const view = id ? byCard.get(id) : undefined;
      card.li.hidden = i >= petitionSlots.shown[eventGroup]!;
      card.li.classList.toggle('closed', !view);
      card.li.inert = !view;
      if (view) paintEventCard(card, view);
    });

    for (const t of tabs) {
      setText(
        t.tab,
        `${CATEGORY_NAMES[t.group.category]} ${standing(t.group, (c) => built(realm, c))}`,
      );
    }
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
