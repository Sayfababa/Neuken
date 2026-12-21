// Spielansicht: Ressourcenleiste, Weltkarte, Zeitsteuerung, Navigation, Sheets, Dialoge.
import { issue, type CommandPayload, type CommandResult } from '../core/commands';
import { armiesOnTile, dateLabel, ownedProvinces, playerRealm, seasonOf } from '../core/queries';
import type { GameState, SkillId, UnitType } from '../core/types';
import { MONTH_NAMES, SEASON_NAMES } from '../data/balance';
import { RECRUIT_LOT, RECRUIT_MAX } from '../data/units';
import { realmBalance } from '../economy/production';
import { describeEvent, playerPending } from '../events/engine';
import { estimateMonths } from '../military/army';
import { findPath, tileMoveCost } from '../military/pathfinding';
import type { TradeGood } from '../economy/trade';
import { attachMapInput } from '../rendering/input';
import { MapRenderer, type MapMode } from '../rendering/map';
import { advance, type AdvanceMode } from '../simulation/turn';
import { visibleTiles } from '../simulation/visibility';
import { explainStorageError, saveGame } from '../storage/saves';
import { confirmDialog, el, esc, fmt, modal, signed, toast } from './dom';
import { icon } from './icons';
import { economyPanel, warPanel } from './panels';
import { candidatesHtml, chancellorTaskHtml, councilPanel, treatyOfferHtml, warGoalHtml, type CouncilSub } from './council';
import { councillor } from '../politics/council';
import { COUNCIL, POLITICS, TREATIES, WAR_GOALS, roleTitle } from '../data/politics';
import type { CouncilRole, TreatyType, WarGoal } from '../core/types';
import { dynastyPanel, marriageHtml, profileHtml, type DynSub } from './dynasty';
import { sheetHtml, type SheetTab } from './sheet';
import { advise } from '../simulation/advisor';
import { kingdomById } from '../data/kingdoms';
import { crestSvg } from './heraldry';
import { CHANCELLOR } from './portrait';
import { WAX_SEAL, vignetteSvg } from './vignettes';
import type { BuildingType } from '../core/types';

type Tab = 'realm' | 'dynasty' | 'council' | 'economy' | 'war';

export interface GameHooks { openMenu(game: Game): void }

export class Game {
  state: GameState;
  private root: HTMLElement;
  private hooks: GameHooks;
  readonly renderer: MapRenderer;
  private tab: Tab = 'realm';
  private councilSub: CouncilSub = 'council';
  private tile: number | null = null;
  private armyId: string | null = null;
  private targeting = false;
  private target: { tile: number; path: number[]; months: number } | null = null;
  private recruitCount = 20;
  private tradeAmount = 100;
  private dynSub: DynSub = 'house';
  private treeZoom = 1;
  private ambitionList = false;
  private busy = false;
  private eventOpen = false;
  private endShown = false;
  private top!: HTMLElement;
  private sheet!: HTMLElement;
  private panel!: HTMLElement;
  private nav!: HTMLElement;
  private detach: (() => void) | null = null;
  private advisorEl!: HTMLElement;
  private adviceIndex = 0;
  private advisorMini = (() => { try { return localStorage.getItem('eiserne-krone:advisorClosed') === '1'; } catch { return false; } })();
  private sheetTab: SheetTab = 'overview';
  private highlight: BuildingType | null = null;
  private onResize = () => this.renderer.resize();

  constructor(root: HTMLElement, state: GameState, hooks: GameHooks) {
    this.root = root;
    this.state = state;
    this.hooks = hooks;
    const canvas = el('canvas');
    canvas.setAttribute('aria-label', 'Weltkarte');
    this.renderer = new MapRenderer(canvas);
    this.mount(canvas);
  }

  private mount(canvas: HTMLCanvasElement): void {
    this.top = el('div', 'topbar');
    const wrap = el('div', 'mapwrap');
    wrap.append(canvas);
    const modes = el('div', 'modes frame', ([['political', 'Reiche'], ['terrain', 'Gelände'], ['resources', 'Rohstoffe']] as Array<[MapMode, string]>)
      .map(([m, n]) => `<button data-mode="${m}" class="${m === 'political' ? 'sel' : ''}">${n}</button>`).join(''));
    modes.hidden = true;
    const mapbtn = el('div', 'mapbtn', `<button data-act="modes" aria-label="Kartenansicht wählen">${icon('map')}</button>`);
    const time = el('div', 'timectl', `<button class="more" data-act="more" aria-label="Weitere Zeitoptionen">${icon('more')}</button>
      <button class="primary seal" data-act="next" aria-label="Monat beenden">${icon('hourglass')}<span>Monat<br>beenden</span></button>`);
    this.advisorEl = el('div', 'advisor parch');
    this.advisorEl.addEventListener('click', (e) => this.onAdvisorClick(e));
    mapbtn.addEventListener('click', () => { modes.hidden = !modes.hidden; });
    this.sheet = el('div', 'sheet');
    this.sheet.hidden = true;
    this.panel = el('div', 'panel');
    this.panel.hidden = true;
    wrap.append(this.advisorEl, mapbtn, modes, time, this.sheet, this.panel);
    this.nav = el('div', 'nav', ([['realm', 'Reich'], ['dynasty', 'Dynastie'], ['council', 'Rat'], ['economy', 'Wirtschaft'], ['war', 'Krieg']] as Array<[Tab, string]>)
      .map(([t, n]) => `<button data-tab="${t}">${icon(t)}<span>${n}</span></button>`).join(''));
    this.root.replaceChildren(this.top, wrap, this.nav);
    modes.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      this.renderer.mode = b.dataset.mode as MapMode;
      modes.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b));
      modes.hidden = true;
      this.renderer.requestDraw();
    });
    time.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.act === 'next') this.endTurn('month');
      else this.timeMenu(wrap);
    });
    this.nav.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.setTab(b.dataset.tab as Tab);
    });
    this.top.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.act === 'menu') this.hooks.openMenu(this);
      else if (b.dataset.act === 'res') this.setTab('economy');
    });
    this.sheet.addEventListener('click', (e) => this.onSheetClick(e));
    this.panel.addEventListener('click', (e) => this.onPanelClick(e));
    this.detach = attachMapInput(this.renderer, canvas, {
      onTap: (t) => this.onTap(t),
      onLongPress: (t) => { if (t !== null) { this.onTap(t); this.sheet.classList.add('tall'); } },
    });
    window.addEventListener('resize', this.onResize);
    requestAnimationFrame(() => {
      this.renderer.resize();
      const cap = this.state.provinces[playerRealm(this.state).capitalProvinceId];
      this.renderer.focusTile(cap.seatTile, 1.1);
    });
    this.refresh();
  }

  /** Einmaliger Begrüßungsbrief zu Beginn einer neuen Partie (Einstieg, Kap. 60). */
  showIntro(): void {
    const key = `eiserne-krone:intro:${this.state.gameId}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* ohne Speicher trotzdem zeigen */ }
    const realm = playerRealm(this.state);
    const ruler = this.state.characters[realm.rulerId];
    this.eventOpen = true;
    modal(`${WAX_SEAL}<div class="cat">Ein Brief an ${ruler.gender === 'female' ? 'Ihre Majestät' : 'Seine Majestät'}</div><h2>Willkommen auf dem Thron von ${esc(realm.name)}</h2>
      ${vignetteSvg('Politik')}
      <p class="text">Majestät, Euer Reich ist klein: drei Provinzen, ${realm.resources.food} Scheffel Korn und dreißig Bauern unter Waffen. Die Nachbarn sind hungrig nach Land.</p>
      <p><b>Die Karte:</b> Tippt auf ein Feld, um es zu betrachten und dort zu bauen. Die Burgen sind die Verwaltungssitze – dort hebt Ihr Truppen aus.</p>
      <p><b>Mein Rat:</b> Oben auf der Karte stehe ich Euch bei. „Bauplatz zeigen“ führt Euch geradewegs dorthin, wo es sich lohnt.</p>
      <p><b>Die Zeit:</b> Das rote Siegel beendet den Monat. Erst dann wachsen Felder, Bauten und Heere.</p>
      <span class="ornament"></span><p class="muted">Ergebenst, Euer ${esc(this.advisorName())}</p>
      <button class="opt primary" data-act="ok" style="text-align:center">Ans Werk</button>`, (_b, close) => { close(); this.eventOpen = false; this.refresh(); }, false);
  }

  destroy(): void {
    this.detach?.();
    window.removeEventListener('resize', this.onResize);
  }

  setState(state: GameState): void {
    this.state = state;
    this.tile = null;
    this.armyId = null;
    this.endShown = false;
    this.renderer.setState(state, true);
    this.refresh();
  }

  // ---------- Darstellung ----------
  refresh(): void {
    this.renderTop();
    this.renderer.sel = { tile: this.tile, armyId: this.armyId, path: this.target?.path ?? [] };
    this.renderer.setState(this.state);
    this.renderSheet();
    this.renderPanel();
    this.renderAdvisor();
    this.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.tab === this.tab));
    this.showPending();
  }

  private renderTop(): void {
    const st = this.state;
    const realm = playerRealm(st);
    const bal = realmBalance(st, realm.id);
    const cell = (k: string, v: number, net: number | null, name: string) =>
      `<button data-act="res" aria-label="${name}: ${v}">${icon(k)}<b>${fmt(v)}</b>${net === null ? '<i>&nbsp;</i>' : `<i class="${net >= 0 ? 'pos' : 'neg'}">${signed(net)}</i>`}</button>`;
    const k = kingdomById(realm.templateId);
    this.top.innerHTML = `<div class="head">${crestSvg(k.charge, realm.color)}
      <span class="date">${dateLabel(st.turn, MONTH_NAMES)}<small>${SEASON_NAMES[seasonOf(st.turn)]} · ${esc(realm.name)} · Stabilität ${Math.round(realm.stability)}</small></span>
      <button class="icon" data-act="menu" aria-label="Menü">${icon('menu')}</button></div>
      <div class="res">${cell('gold', realm.resources.gold, bal.net.gold, 'Gold')}${cell('food', realm.resources.food, bal.net.food, 'Nahrung')}
      ${cell('wood', realm.resources.wood, bal.net.wood, 'Holz')}${cell('stone', realm.resources.stone, bal.net.stone, 'Stein')}
      ${cell('iron', realm.resources.iron, bal.net.iron, 'Eisen')}${cell('prestige', realm.prestige, null, 'Prestige')}</div>`;
  }

  private renderSheet(): void {
    if (this.tab !== 'realm' || this.tile === null) {
      this.sheet.hidden = true;
      if (this.renderer.bottomSlack) { this.renderer.bottomSlack = 0; this.renderer.clampCam(); this.renderer.requestDraw(); }
      return;
    }
    const keep = this.sheet.scrollTop;
    this.sheet.hidden = false;
    this.sheet.innerHTML = sheetHtml({
      state: this.state, tile: this.tile, armyId: this.armyId, recruitCount: this.recruitCount, targeting: this.targeting,
      tab: this.sheetTab, highlight: this.highlight,
      target: this.target ? { tile: this.target.tile, months: this.target.months, steps: this.target.path.length } : null,
      visible: visibleTiles(this.state, this.state.playerRealmId),
    });
    this.sheet.scrollTop = keep;
  }

  private renderPanel(): void {
    if (this.tab === 'realm') { this.panel.hidden = true; return; }
    const keep = this.panel.scrollTop;
    this.panel.hidden = false;
    this.panel.innerHTML = this.tab === 'economy' ? economyPanel(this.state, this.tradeAmount) : this.tab === 'war' ? warPanel(this.state)
      : this.tab === 'council' ? councilPanel(this.state, this.councilSub)
      : dynastyPanel(this.state, this.dynSub, this.treeZoom, this.ambitionList);
    this.panel.scrollTop = keep;
  }

  private setTab(t: Tab): void {
    if (t !== this.tab) this.panel.scrollTop = 0;
    this.tab = t;
    this.refresh();
  }

  // ---------- Eingaben ----------
  private onTap(t: number | null): void {
    if (this.tab !== 'realm') return;
    if (this.targeting && this.armyId && t !== null) {
      const army = this.state.armies[this.armyId];
      const path = army ? findPath(this.state, army.ownerId, army.tile, t) : null;
      if (!army || !path || !path.length) { toast('Dieses Ziel ist nicht erreichbar.', true); return; }
      this.target = { tile: t, path, months: estimateMonths(army, path.map((x) => tileMoveCost(this.state, x)!), this.state.turn) };
      this.targeting = false;
      this.refresh();
      return;
    }
    this.tile = t;
    this.target = null;
    this.targeting = false;
    this.sheetTab = 'overview';
    this.highlight = null;
    this.sheet.classList.remove('tall');
    this.sheet.scrollTop = 0;
    const own = t === null ? [] : armiesOnTile(this.state, t).filter((a) => a.ownerId === this.state.playerRealmId);
    this.armyId = own.length ? own[0].id : null;
    this.refresh();
    const portrait = window.innerWidth < 700 || window.innerHeight > window.innerWidth;
    if (t !== null && portrait) this.renderer.revealTile(t, 0.62);
  }

  private run(p: CommandPayload, silent = false): CommandResult {
    const res = issue(this.state, this.state.playerRealmId, p);
    if (!res.ok) {
      if (res.reasons?.length) modal(`<h2>Abgelehnt</h2><p class="text">${esc(res.error)}</p><ul>${res.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul><button data-act="ok">Verstanden</button>`, (_b, c) => c());
      else toast(res.error ?? 'Nicht möglich.', true);
    } else if (res.reasons?.length) {
      modal(`<h2>Angenommen</h2><p class="text">${esc(res.info)}</p><ul>${res.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul><button data-act="ok">Gut</button>`, (_b, c) => c());
    } else if (res.info && !silent) toast(res.info);
    this.refresh();
    return res;
  }

  private onSheetClick(e: Event): void {
    const b = (e.target as HTMLElement).closest('[data-act]') as HTMLButtonElement | null;
    if (!b || b.disabled || this.tile === null) return;
    const st = this.state;
    const tile = this.tile;
    const pid = st.tiles[tile].provinceId;
    switch (b.dataset.act) {
      case 'close': this.tile = null; this.armyId = null; this.target = null; this.targeting = false; this.refresh(); break;
      case 'stab': this.sheetTab = b.dataset.t as SheetTab; this.sheet.scrollTop = 0; this.refresh(); break;
      case 'build': if (pid) this.run({ type: 'BUILD_STRUCTURE', provinceId: pid, tile, building: b.dataset.type as never }); break;
      case 'upgrade': this.run({ type: 'UPGRADE_STRUCTURE', buildingId: b.dataset.id! }); break;
      case 'cancel': this.run({ type: 'CANCEL_CONSTRUCTION', buildingId: b.dataset.id! }); break;
      case 'workers': {
        const bl = st.buildings[b.dataset.id!];
        if (bl) this.run({ type: 'ASSIGN_WORKERS', buildingId: bl.id, workers: Math.max(0, bl.workers + Number(b.dataset.d)) }, true);
        break;
      }
      case 'rc': this.recruitCount = Math.max(RECRUIT_LOT, Math.min(RECRUIT_MAX, this.recruitCount + Number(b.dataset.d))); this.refresh(); break;
      case 'recruit': if (pid) this.run({ type: 'RECRUIT_UNITS', provinceId: pid, unit: b.dataset.unit as UnitType, count: this.recruitCount }); break;
      case 'army-select': this.armyId = b.dataset.id!; this.target = null; this.refresh(); break;
      case 'army-target': this.targeting = true; this.target = null; toast('Tippe auf das Marschziel.'); this.refresh(); break;
      case 'army-target-cancel': this.targeting = false; this.target = null; this.refresh(); break;
      case 'army-move':
        if (this.armyId && this.target) {
          const res = this.run({ type: 'MOVE_ARMY', armyId: this.armyId, targetTile: this.target.tile });
          if (res.ok) this.target = null;
          this.refresh();
        }
        break;
      case 'army-stop': if (this.armyId) this.run({ type: 'MOVE_ARMY', armyId: this.armyId, targetTile: st.armies[this.armyId].tile }); break;
      case 'army-merge': if (this.armyId) this.run({ type: 'MERGE_ARMIES', armyId: b.dataset.id!, intoArmyId: this.armyId }); break;
      case 'army-disband':
        if (this.armyId) {
          const id = this.armyId;
          void confirmDialog('Armee demobilisieren', 'Die Soldaten kehren als Arbeitskräfte in ihre Heimatprovinzen zurück.', 'Demobilisieren')
            .then((ok) => { if (ok && this.run({ type: 'DISBAND_ARMY', armyId: id }).ok) { this.armyId = null; this.refresh(); } });
        }
        break;
    }
  }

  private onPanelClick(e: Event): void {
    const b = (e.target as HTMLElement).closest('[data-act]') as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    if (this.onDynastyAction(b)) return;
    if (this.onCouncilAction(b)) return;
    switch (b.dataset.act) {
      case 'labor': this.run({ type: 'SET_LABOR_MODE', mode: b.dataset.mode as never }, true); break;
      case 'tamount': this.tradeAmount = Number(b.dataset.a); this.refresh(); break;
      case 'trade': this.run({ type: 'TRADE_RESOURCE', resource: b.dataset.g as TradeGood, amount: this.tradeAmount, direction: b.dataset.dir as 'buy' | 'sell' }); break;
      case 'peace': this.run({ type: 'PROPOSE_PEACE', warId: b.dataset.id!, terms: b.dataset.terms as 'white' | 'cede' }); break;
      case 'declare': this.politicsDialog(warGoalHtml(this.state, b.dataset.id!)); break;
      case 'goto-army': {
        const a = this.state.armies[b.dataset.id!];
        if (!a) break;
        this.tab = 'realm';
        this.tile = a.tile;
        this.armyId = a.id;
        this.renderer.focusTile(a.tile);
        this.refresh();
        break;
      }
    }
  }

  /** Aktionen der Rats- und Diplomatie-Ansicht. Liefert true, wenn behandelt. */
  private onCouncilAction(b: HTMLElement): boolean {
    const id = b.dataset.id ?? '';
    const role = b.dataset.role as CouncilRole;
    switch (b.dataset.act) {
      case 'csub': this.councilSub = b.dataset.s as CouncilSub; this.panel.scrollTop = 0; this.refresh(); return true;
      case 'council-open': this.politicsDialog(candidatesHtml(this.state, role)); return true;
      case 'council-dismiss': {
        const c = councillor(this.state, playerRealm(this.state), role);
        void confirmDialog(`${COUNCIL[role].name} entlassen`, `${c?.firstName ?? 'Der Amtsträger'} wird die Entlassung nicht vergessen (Meinung ${POLITICS.dismissMemory}). Das Amt bleibt unbesetzt, bis Ihr jemanden ernennt.`, 'Entlassen')
          .then((ok) => { if (ok) this.run({ type: 'APPOINT_COUNCILLOR', role, characterId: null }); });
        return true;
      }
      case 'task-open': this.politicsDialog(chancellorTaskHtml(this.state)); return true;
      case 'treaty-open': this.politicsDialog(treatyOfferHtml(this.state, id)); return true;
      case 'gift': this.run({ type: 'SEND_GIFT', targetRealmId: id }); return true;
      case 'treaty-cancel': {
        const t = this.state.treaties[id];
        if (!t) return true;
        const costly = t.type === 'alliance' || t.type === 'non_aggression';
        void confirmDialog(`${TREATIES[t.type].name} kündigen`, costly ? `Ein Bruch dieses Vertrages kostet ${-POLITICS.breakOpinion} Beziehung und ${POLITICS.breakPrestige} Prestige – und der fremde Herrscher wird es nicht vergessen.` : 'Der Vertrag endet sofort.', 'Kündigen')
          .then((ok) => { if (ok) this.run({ type: 'CANCEL_TREATY', treatyId: id }); });
        return true;
      }
    }
    return false;
  }

  /** Dialoge für Ernennung, Kanzlerauftrag, Vertragsangebote und Kriegsziele. */
  private politicsDialog(html: string): void {
    modal(html, (b, close) => {
      if (b instanceof HTMLButtonElement && b.disabled) return;
      const act = b.dataset.act;
      const id = b.dataset.id ?? '';
      if (act === 'close') { close(); return; }
      if (act === 'profile') { close(); this.characterDialog(profileHtml(this.state, id)); return; }
      if (act === 'appoint') { close(); this.run({ type: 'APPOINT_COUNCILLOR', role: b.dataset.role as CouncilRole, characterId: id }); return; }
      if (act === 'task') { close(); this.run({ type: 'SET_CHANCELLOR_TASK', targetRealmId: id || null }); return; }
      if (act === 'treaty') { close(); this.run({ type: 'PROPOSE_TREATY', targetRealmId: id, treaty: b.dataset.type as TreatyType }); return; }
      if (act === 'declare-goal') {
        close();
        const goal = b.dataset.goal as WarGoal;
        void confirmDialog('Krieg erklären', `Wollt Ihr ${this.state.realms[id].name} wirklich den Krieg erklären? Kriegsziel: ${WAR_GOALS[goal].name}. Die Stabilität sinkt um ${WAR_GOALS[goal].stability}.`, 'Krieg erklären')
          .then((ok) => { if (ok) this.run({ type: 'DECLARE_WAR', targetRealmId: id, goal }); });
      }
    });
  }

  /** Aktionen der Dynastie-Ansicht und ihrer Dialoge. Liefert true, wenn behandelt. */
  private onDynastyAction(b: HTMLElement): boolean {
    const id = b.dataset.id ?? '';
    switch (b.dataset.act) {
      case 'dsub': this.dynSub = b.dataset.s as DynSub; this.panel.scrollTop = 0; this.refresh(); return true;
      case 'tzoom': this.treeZoom = Math.max(0.4, Math.min(1.6, this.treeZoom + Number(b.dataset.d))); this.refresh(); return true;
      case 'amb-list': this.ambitionList = true; this.refresh(); return true;
      case 'amb-close': this.ambitionList = false; this.refresh(); return true;
      case 'ambition': if (this.run({ type: 'CHOOSE_AMBITION', ambitionId: id }).ok) { this.ambitionList = false; this.refresh(); } return true;
      case 'educate': this.run({ type: 'SET_EDUCATION', characterId: id, focus: b.dataset.f as SkillId }, true); return true;
      case 'profile': this.characterDialog(profileHtml(this.state, id)); return true;
      case 'marry-open': this.characterDialog(marriageHtml(this.state, id)); return true;
    }
    return false;
  }

  /** Dialog für Profile und Heiratskandidaten; Namen darin öffnen weitere Profile. */
  private characterDialog(html: string): void {
    modal(html, (b, close) => {
      const act = b.dataset.act;
      if (act === 'close') { close(); return; }
      if (act === 'profile') { close(); this.characterDialog(profileHtml(this.state, b.dataset.id!)); return; }
      if (act === 'marry') {
        close();
        this.run({ type: 'ARRANGE_MARRIAGE', characterId: b.dataset.a!, spouseId: b.dataset.b! });
      }
    });
  }

  /** Monatsbericht: was sich in Schatzkammer, Reich und Welt verändert hat (immer nach dem Monatswechsel). */
  private monthReport(startTurn: number, before: Record<string, number>, popBefore: number, stabBefore: number, noticeStart: number, chronStart: number): void {
    const st = this.state;
    const pid = st.playerRealmId;
    const realm = playerRealm(st);
    const after = realm.resources as unknown as Record<string, number>;
    const pop = ownedProvinces(st, pid).reduce((n, p) => n + p.population, 0);
    const months = st.turn - startTurn;
    const period = months > 1 ? `${dateLabel(startTurn, MONTH_NAMES)} – ${dateLabel(st.turn - 1, MONTH_NAMES)}` : dateLabel(startTurn, MONTH_NAMES);
    const names: Array<[string, string]> = [['gold', 'Gold'], ['food', 'Nahrung'], ['wood', 'Holz'], ['stone', 'Stein'], ['iron', 'Eisen']];
    const delta = (d: number) => `<b class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d === 0 ? '±0' : signed(d)}</b>`;
    const res = names.map(([k, n]) => `<div class="rrow">${icon(k)}<span>${n}</span><span>${before[k]} → ${after[k]}</span>${delta(after[k] - before[k])}</div>`).join('')
      + `<div class="rrow">${icon('people')}<span>Bevölkerung</span><span>${popBefore} → ${pop}</span>${delta(pop - popBefore)}</div>`
      + `<div class="rrow">${icon('stability')}<span>Stabilität</span><span>${Math.round(stabBefore)} → ${Math.round(realm.stability)}</span>${delta(Math.round(realm.stability - stabBefore))}</div>`;
    const mark: Record<string, string> = { war: '⚔', battle: '⚔', dynasty: '♛', warning: '!', info: '•' };
    const mine = st.notices.slice(noticeStart).filter((n) => n.realmId === pid);
    const seen = new Set<string>();
    const events = mine.filter((n) => !seen.has(n.text) && seen.add(n.text))
      .map((n) => `<li class="k-${n.kind}"><span class="mk">${mark[n.kind]}</span>${esc(n.text)}</li>`).join('');
    const world = st.chronicle.slice(chronStart).filter((c) => !c.realmIds.includes(pid)).slice(-5)
      .map((c) => `<li><span class="mk">•</span>${esc(c.text)}</li>`).join('');
    const next = advise(st)[0];
    this.eventOpen = true;
    modal(`${WAX_SEAL}<div class="cat">Bericht des Kanzlers</div><h2>${esc(period)}</h2>
      <h3>Schatzkammer und Volk</h3><div class="report">${res}</div>
      <h3>In ${esc(realm.name)}</h3>${events ? `<ul class="rlist">${events}</ul>` : '<p class="muted">Ein ruhiger Monat ohne besondere Vorkommnisse.</p>'}
      ${world ? `<h3>Aus der Welt</h3><ul class="rlist">${world}</ul>` : ''}
      ${next && next.target.kind !== 'endTurn' ? `<h3>Mein Rat</h3><p>${esc(next.text)}</p>` : ''}
      <button class="opt primary" data-act="ok" style="text-align:center">Weiter</button>`,
    (_b, close) => { close(); this.eventOpen = false; this.refresh(); }, false);
  }

  // ---------- Kanzler ----------
  /** Der Ratgeber spricht mit der Stimme des echten Kanzlers; ohne Kanzler berät der Hofschreiber. */
  private advisorName(): string {
    const c = councillor(this.state, playerRealm(this.state), 'chancellor');
    return c ? `${roleTitle('chancellor', c.gender)} ${c.firstName}` : 'Hofschreiber (kein Kanzler ernannt)';
  }

  private renderAdvisor(): void {
    const portrait = window.innerWidth < 700 || window.innerHeight > window.innerWidth;
    const hide = this.tab !== 'realm' || (portrait && this.tile !== null) || this.state.victory.defeated;
    this.advisorEl.hidden = hide;
    if (hide) return;
    const list = advise(this.state);
    if (!list.length) { this.advisorEl.hidden = true; return; }
    const a = list[this.adviceIndex % list.length];
    this.advisorEl.classList.toggle('urgent', a.urgent && !this.advisorMini);
    this.advisorEl.classList.toggle('mini', this.advisorMini);
    const news = '';
    const urgent = list.some((x) => x.urgent);
    if (this.advisorMini) {
      this.advisorEl.innerHTML = `<button class="who" data-act="adv-mini" aria-label="Kanzler öffnen">${CHANCELLOR}${urgent ? '<span class="dot"></span>' : ''}</button>`;
      return;
    }
    this.advisorEl.innerHTML = `<button class="icon advclose" data-act="adv-mini" aria-label="Kanzler schließen">${icon('close')}</button><button class="who" data-act="adv-mini" aria-label="Kanzler schließen">${CHANCELLOR}</button>
      <div class="txt"><b>${esc(this.advisorName())}${list.length > 1 ? ` · Rat ${(this.adviceIndex % list.length) + 1} von ${list.length}` : ''}</b>${news}${esc(a.text)}
      <div class="acts"><button class="${a.urgent ? 'primary' : 'gold'}" data-act="adv-go">${esc(a.action)}</button>${list.length > 1 ? '<button data-act="adv-next">Anderer Rat</button>' : ''}</div></div>`;
  }

  private onAdvisorClick(e: Event): void {
    const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!b) return;
    if (b.dataset.act === 'adv-mini') {
      this.advisorMini = !this.advisorMini;
      try { localStorage.setItem('eiserne-krone:advisorClosed', this.advisorMini ? '1' : '0'); } catch { /* egal */ }
      this.renderAdvisor();
      return;
    }
    if (b.dataset.act === 'adv-next') { this.adviceIndex++; this.renderAdvisor(); return; }
    const list = advise(this.state);
    const a = list[this.adviceIndex % list.length];
    if (!a) return;
   
    const t = a.target;
    if (t.kind === 'endTurn') { this.endTurn('month'); return; }
    if (t.kind === 'tab') { this.setTab(t.tab); return; }
    this.renderer.focusTile(t.tile, Math.max(this.renderer.cam.zoom, 1.1));
    this.onTap(t.tile);
    if (t.kind === 'build') { this.sheetTab = 'build'; this.highlight = t.building; }
    if (t.kind === 'tile' && t.armyId) this.armyId = t.armyId;
    this.refresh();
  }

  private timeMenu(wrap: HTMLElement): void {
    const existing = wrap.querySelector('.popmenu');
    if (existing) { existing.remove(); return; }
    const m = el('div', 'popmenu', `<button data-m="season">Bis zur nächsten Jahreszeit</button><button data-m="construction">Bis zum nächsten Bauabschluss</button>`);
    m.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      m.remove();
      this.endTurn(b.dataset.m as AdvanceMode);
    });
    wrap.append(m);
  }

  // ---------- Zeit ----------
  endTurn(mode: AdvanceMode): void {
    if (this.busy) return; // Mehrfachtippen verhindern
    if (playerPending(this.state).length) { this.showPending(); return; }
    this.busy = true;
    const noticeStart = this.state.notices.length;
    const before = { ...playerRealm(this.state).resources };
    const startTurn = this.state.turn;
    const chronStart = this.state.chronicle.length;
    const popBefore = ownedProvinces(this.state, this.state.playerRealmId).reduce((n, p) => n + p.population, 0);
    const stabBefore = playerRealm(this.state).stability;
    const overlay = el('div', 'busy', 'Die Zeit vergeht …');
    document.body.append(overlay);
    setTimeout(() => {
      try {
        const res = advance(this.state, mode);
        if (!res.ok) toast(res.error ?? 'Nicht möglich.', true);
        else {
          void this.autosave();
          this.adviceIndex = 0;
          this.monthReport(startTurn, before, popBefore, stabBefore, noticeStart, chronStart);
        }
        if (this.armyId && !this.state.armies[this.armyId]) this.armyId = null;
        this.target = null;
        this.refresh();
      } finally {
        overlay.remove();
        this.busy = false;
      }
    }, 20);
  }

  async autosave(): Promise<void> {
    try { await saveGame(this.state, 'autosave'); } catch (e) { toast(explainStorageError(e), true, 5000); }
  }

  private showPending(): void {
    if (this.eventOpen) return;
    const st = this.state;
    if ((st.victory.winnerId || st.victory.defeated) && !this.endShown) {
      this.endShown = true;
      const won = st.victory.winnerId === st.playerRealmId;
      this.eventOpen = true;
      modal(`<h2>${won ? 'Sieg' : 'Niederlage'}</h2><p class="text">${won ? 'Eure Dynastie beherrscht das Land. Die Chronik wird Euren Namen bewahren.' : esc(st.victory.reason ?? 'Euer Reich ist untergegangen. Keine spielbare Fortsetzung der Dynastie besteht.')}</p>
        ${won ? '<button class="primary opt" data-act="continue">Weiterspielen</button>' : ''}<button class="opt" data-act="menu">Zum Hauptmenü</button>`,
      (b, close) => { close(); this.eventOpen = false; if (b.dataset.act === 'menu') this.hooks.openMenu(this); else { st.victory.continued = true; } }, false);
      return;
    }
    const ev = playerPending(st)[0];
    if (!ev) return;
    const d = describeEvent(st, ev);
    this.eventOpen = true;
    modal(`${WAX_SEAL}<div class="cat">${esc(d.category)} · ${dateLabel(st.turn, MONTH_NAMES)}</div><h2>${esc(d.title)}</h2>${vignetteSvg(d.category)}<p class="text">${esc(d.text)}</p>
      <span class="ornament"></span><p class="muted">Wie entscheidet Ihr?</p>
      ${d.options.map((o, i) => `<button class="opt ${i === 0 ? 'gold' : ''}" data-act="opt" data-i="${i}" ${o.blocker ? 'disabled' : ''}>${esc(o.label)}<small>${esc(o.effects)}</small>${o.blocker ? `<small class="blocker">${esc(o.blocker)}</small>` : ''}</button>`).join('')}`,
    (b, close) => {
      close();
      this.eventOpen = false;
      this.run({ type: 'CHOOSE_EVENT_OPTION', eventUid: ev.uid, optionIndex: Number(b.dataset.i) });
    }, false);
  }
}
