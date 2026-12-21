// Auswahl-Panel: Kopf mit Wappen, Reiter Übersicht / Bauen / Truppen, Gebäude und Truppen als Bildkarten.
import { buildBlocker, canAfford, recruitBlocker, recruitCost, upgradeCost } from '../core/commands';
import { armiesOnTile, armySize } from '../core/queries';
import { RESOURCE_IDS, type BuildingType, type GameState, type Resources } from '../core/types';
import { BUILDINGS, BUILDING_ORDER, WALL_NAMES } from '../data/buildings';
import { BALANCE } from '../data/balance';
import { kingdomById } from '../data/kingdoms';
import { TERRAIN } from '../data/terrain';
import { UNITS, UNIT_ORDER } from '../data/units';
import { civilianWorkforce, freeWorkers } from '../economy/labor';
import { buildingYield, estimateYield, fortLevelOf, provinceBuildings, provinceTax, requiredWorkers } from '../economy/production';
import { armyLabel } from '../military/army';
import { isSupplied } from '../simulation/military-phase';
import { esc } from './dom';
import { crestSvg } from './heraldry';
import { bigIcon, icon } from './icons';

export type SheetTab = 'overview' | 'build' | 'troops';

export interface SheetCtx {
  state: GameState;
  tile: number;
  armyId: string | null;
  recruitCount: number;
  target: { tile: number; months: number; steps: number } | null;
  targeting: boolean;
  visible: Set<number>;
  tab: SheetTab;
  highlight: BuildingType | null;
}

export const RES_NAMES: Record<keyof Resources, string> = { gold: 'Gold', food: 'Nahrung', wood: 'Holz', stone: 'Stein', iron: 'Eisen' };

export function costText(c: Partial<Resources>): string {
  return (Object.keys(c) as Array<keyof Resources>).filter((k) => c[k]).map((k) => `${c[k]} ${RES_NAMES[k]}`).join(', ') || 'kostenlos';
}

/** Kosten als Symbole; fehlende Mengen rot markiert. */
function costIcons(c: Partial<Resources>, have: Resources): string {
  return RESOURCE_IDS.filter((k) => c[k]).map((k) => `<span class="${have[k] < (c[k] ?? 0) ? 'short' : ''}" title="${RES_NAMES[k]}">${icon(k)}${c[k]}</span>`).join('');
}

function armyBlock(ctx: SheetCtx): string {
  const st = ctx.state;
  const pid = st.playerRealmId;
  const armies = armiesOnTile(st, ctx.tile).filter((a) => ctx.visible.has(a.tile));
  if (!armies.length) return '';
  return `<h3>Heer auf diesem Feld</h3><div class="list">${armies.map((a) => {
    const realm = st.realms[a.ownerId];
    const own = a.ownerId === pid;
    if (!own) return `<div class="row" style="flex-wrap:nowrap">${crestSvg(kingdomById(realm.templateId).charge, realm.color)}<span><b>${armySize(a)} Mann</b> aus ${esc(realm.name)}<br><small>${esc(armyLabel(a))}</small></span></div>`;
    const sel = a.id === ctx.armyId;
    const others = armies.filter((b) => b.ownerId === pid && b.id !== a.id);
    const head = `<div class="row" style="flex-wrap:nowrap">${bigIcon(a.units.light_cavalry ? 'light_cavalry' : a.units.spearmen ? 'spearmen' : 'militia', 'bigicon')}
      <span><b>${armySize(a)} Mann</b> · Moral ${Math.round(a.morale * 100)} %<br><small>${esc(armyLabel(a))}</small></span>
      ${sel ? '' : `<button data-act="army-select" data-id="${a.id}" style="flex:0 0 auto">Befehligen</button>`}</div>`;
    if (!sel) return `<div>${head}</div>`;
    const supplied = isSupplied(st, a);
    let order = '';
    if (ctx.targeting) order = '<p class="warn">Tippe auf der Karte auf das Ziel des Marsches.</p><button data-act="army-target-cancel">Abbrechen</button>';
    else if (ctx.target) {
      const p = st.tiles[ctx.target.tile].provinceId;
      order = `<p>Marsch nach <b>${p ? esc(st.provinces[p].name) : 'in die Wildnis'}</b>: ${ctx.target.steps} Felder, etwa ${ctx.target.months} ${ctx.target.months === 1 ? 'Monat' : 'Monate'}.</p>
        <div class="row"><button class="primary" data-act="army-move">Marsch befehlen</button><button data-act="army-target-cancel">Verwerfen</button></div>`;
    } else {
      order = `<div class="row"><button class="gold" data-act="army-target">Marschziel wählen</button>${a.path.length ? '<button data-act="army-stop">Halt</button>' : ''}</div>`;
    }
    return `<div>${head}<p class="muted">${a.path.length ? `Auf dem Marsch, noch ${a.path.length} Felder.` : 'Hält Stellung.'} ${supplied ? 'Gut versorgt.' : '<span class="warn">Fern der Heimat: Hunger und Desertion.</span>'}</p>
      ${order}<div class="row" style="margin-top:6px">${others.map((o) => `<button data-act="army-merge" data-id="${o.id}">Mit ${armySize(o)} Mann vereinen</button>`).join('')}
      <button data-act="army-disband">Heimschicken</button></div></div>`;
  }).join('')}</div>`;
}

function buildTab(ctx: SheetCtx, provinceId: string): string {
  const st = ctx.state;
  const realm = st.realms[st.playerRealmId];
  const p = st.provinces[provinceId];
  const seat = ctx.tile === p.seatTile;
  const types = BUILDING_ORDER.filter((t) => (BUILDINGS[t].urban ? seat : !seat));
  const cards = types.map((t) => {
    const def = BUILDINGS[t];
    const block = buildBlocker(st, realm.id, provinceId, ctx.tile, t);
    if (block && !def.urban) return '';
    const est = estimateYield(st, realm.id, provinceId, ctx.tile, t);
    const reason = block ?? (canAfford(realm.resources, def.cost) ? null : 'Nicht genug Mittel.');
    const effect = est.resource ? `<span class="yield">+${est.perMonth} ${RES_NAMES[est.resource]} / Monat</span>` : `<small>${esc(def.unlocks ?? '')}</small>`;
    return `<div class="bcard ${ctx.highlight === t ? 'hl' : ''}">${bigIcon(t)}<b>${def.name}</b>${effect}
      <div class="cost">${costIcons(def.cost, realm.resources)}<span>${icon('hourglass')}${def.buildMonths}</span><span>${icon('people')}${def.workers}</span></div>
      ${reason ? `<span class="blocker">${esc(reason)}</span>` : ''}<button data-act="build" data-type="${t}" ${reason ? 'disabled' : ''}>Errichten</button></div>`;
  }).filter(Boolean);
  const here = provinceBuildings(st, provinceId).find((b) => b.tile === ctx.tile && !BUILDINGS[b.type].urban);
  if (!cards.length) {
    const terr = TERRAIN[st.tiles[ctx.tile].terrain].name;
    return here ? '' : `<p class="muted">Auf ${terr} lässt sich hier nichts errichten. Wählt ein anderes Feld der Provinz – Ackerland und Grasland für Höfe, Wälder für Holz, Hügel und Berge für Stein und Eisen, Küsten für Fischerei. Städtische Gebäude entstehen an der Burg.</p>`;
  }
  return `<p class="muted">${seat ? 'An der Burg: Markt, Amtshaus, Kaserne und Stadtmauer.' : 'Wählt ein Gebäude für dieses Feld. Erträge gelten im Jahresmittel bei voller Besetzung.'}</p><div class="bcards">${cards.join('')}</div>`;
}

function buildingsList(ctx: SheetCtx, provinceId: string, own: boolean): string {
  const st = ctx.state;
  const bs = provinceBuildings(st, provinceId);
  if (!bs.length) return '<p class="muted">Noch keine Gebäude in dieser Provinz.</p>';
  return `<div class="list">${bs.map((b) => {
    const def = BUILDINGS[b.type];
    const y = buildingYield(st, b);
    const status = b.buildMonthsLeft > 0 ? (b.upgrading ? `Ausbau auf Stufe ${b.level + 1}: noch ${b.buildMonthsLeft} Mon.` : `Im Bau: noch ${b.buildMonthsLeft} Mon.`)
      : y.resource ? `<span class="pos">+${y.amount} ${RES_NAMES[y.resource]}</span> diesen Monat` : esc(def.unlocks ?? '');
    let actions = '';
    if (own) {
      if (b.buildMonthsLeft > 0 && !b.upgrading) actions = `<button data-act="cancel" data-id="${b.id}">Abbrechen</button>`;
      else if (requiredWorkers(b) === 0) {
        const uc = upgradeCost(b.type, b.level);
        actions = b.level < def.maxLevel && b.buildMonthsLeft === 0 ? `<button data-act="upgrade" data-id="${b.id}" ${canAfford(st.realms[b.realmId].resources, uc) ? '' : 'disabled'}>${b.type === 'walls' ? `Zur ${WALL_NAMES[b.level + 1]}` : 'Ausbauen'} <small>(${costText(uc)})</small></button>` : '';
      } else {
        const uc = upgradeCost(b.type, b.level);
        actions = `<div class="row" style="flex-wrap:nowrap;gap:4px"><button class="icon" data-act="workers" data-id="${b.id}" data-d="-5" aria-label="Weniger Arbeiter">−</button>
          <span style="text-align:center;min-width:3.6em"><small>Arbeiter</small><br>${b.workers}/${requiredWorkers(b)}</span><button class="icon" data-act="workers" data-id="${b.id}" data-d="5" aria-label="Mehr Arbeiter">+</button></div>
          ${b.level < def.maxLevel && b.buildMonthsLeft === 0 ? `<button data-act="upgrade" data-id="${b.id}" ${canAfford(st.realms[b.realmId].resources, uc) ? '' : 'disabled'} style="margin-top:4px">Ausbauen <small>(${costText(uc)})</small></button>` : ''}`;
      }
    }
    return `<div class="bld bstack"><span class="row" style="flex-wrap:nowrap">${bigIcon(b.type)}<span><b>${b.type === 'walls' ? `${WALL_NAMES[b.level]} (Stadtmauer ${b.level}/3)` : `${def.name}${b.level > 1 ? ` (Stufe ${b.level})` : ''}`}</b>${b.tile === ctx.tile ? ' <small>· dieses Feld</small>' : ''}<br><small>${status}</small></span></span><span>${actions}</span></div>`;
  }).join('')}</div>`;
}

function troopsTab(ctx: SheetCtx, provinceId: string): string {
  const st = ctx.state;
  const pid = st.playerRealmId;
  const realm = st.realms[pid];
  const n = ctx.recruitCount;
  return `<p class="muted">Soldaten kommen aus der Bevölkerung dieser Provinz und fehlen danach als Arbeiter. Ausgebildete Truppen brauchen eine Kaserne.</p>
    <div class="stepper"><span>Wie viele Männer?</span><button data-act="rc" data-d="-10" aria-label="Weniger">−</button><b>${n}</b><button data-act="rc" data-d="10" aria-label="Mehr">+</button></div>
    <div class="bcards">${UNIT_ORDER.map((u) => {
      const d = UNITS[u];
      const block = recruitBlocker(st, pid, provinceId, u, n);
      return `<div class="bcard">${bigIcon(u)}<b>${d.name}</b><small>${esc(d.description)}</small>
        <div class="cost"><span>Angriff ${d.attack}</span><span>Abwehr ${d.defense}</span>${d.ranged ? `<span>Fern ${d.ranged}</span>` : ''}</div>
        <div class="cost">${costIcons(recruitCost(u, n), realm.resources)}<span>${icon('hourglass')}${d.trainMonths}</span></div>
        ${block ? `<span class="blocker">${esc(block)}</span>` : ''}<button data-act="recruit" data-unit="${u}" ${block ? 'disabled' : ''}>Ausheben</button></div>`;
    }).join('')}</div>`;
}

export function sheetHtml(ctx: SheetCtx): string {
  const st = ctx.state;
  const t = st.tiles[ctx.tile];
  const close = `<button class="icon close" data-act="close" aria-label="Schließen">${icon('close')}</button>`;
  if (!st.realms[st.playerRealmId].explored.includes(ctx.tile)) {
    return `<div class="grab"></div><div class="head"><h2>Unerforschtes Land<span class="sub">Nebel liegt über diesem Gebiet. Grenzland und Armeen erweitern die Sicht.</span></h2>${close}</div>${armyBlock(ctx)}`;
  }
  const terr = TERRAIN[t.terrain];
  const traits = [terr.name, t.river ? 'Fluss' : '', t.coast ? 'Küste' : '', t.iron ? 'Eisenerz' : '', `Fruchtbarkeit ${Math.round(t.fertility * 100)} %`].filter(Boolean).join(' · ');
  if (!t.provinceId) {
    return `<div class="grab"></div><div class="head"><h2>${terr.name}<span class="sub">${terr.moveCost ? 'Wildnis ohne Herrn' : 'Für Heere unpassierbar'}</span></h2>${close}</div>${armyBlock(ctx)}`;
  }
  const p = st.provinces[t.provinceId];
  const owner = p.ownerId ? st.realms[p.ownerId] : null;
  const ctrl = p.controllerId ? st.realms[p.controllerId] : null;
  const own = owner?.id === st.playerRealmId && ctrl?.id === st.playerRealmId;
  const seat = ctx.tile === p.seatTile;
  const crest = owner ? crestSvg(kingdomById(owner.templateId).charge, owner.color) : "";
  const who = !owner ? `Herrenloses Land · ${p.neutralGarrison} Bauern unter Waffen` : `${esc(owner.name)}${ctrl && ctrl.id !== owner.id ? ` · <span class="warn">besetzt von ${esc(ctrl.name)}</span>` : ''}`;
  const head = `<div class="grab"></div><div class="head">${owner ? crest : icon('castle', 'crest')}<h2>${esc(p.name)}${seat ? '' : ' <small style="font-family:var(--body);font-weight:400">· Umland</small>'}<span class="sub">${who}</span></h2>${close}</div>`;
  const siege = p.siege ? `<p class="warn">Belagert von ${esc(st.realms[p.siege.realmId].name)} – Monat ${p.siege.progress} von ${BALANCE.military.siegeMonths + fortLevelOf(st, p.id)}. Ein Entsatzheer auf der Burg bricht die Belagerung.</p>` : '';
  const tabs: Array<[SheetTab, string]> = own ? [['overview', 'Übersicht'], ['build', 'Bauen'], ...(seat ? [['troops', 'Truppen'] as [SheetTab, string]] : [])] : [];
  const tab = tabs.some(([k]) => k === ctx.tab) ? ctx.tab : 'overview';
  const tabBar = tabs.length > 1 ? `<div class="tabs">${tabs.map(([k, n]) => `<button data-act="stab" data-t="${k}" class="${k === tab ? 'sel' : ''}">${n}</button>`).join('')}</div>` : '';
  let body = '';
  if (tab === 'build') body = buildTab(ctx, p.id);
  else if (tab === 'troops') body = troopsTab(ctx, p.id);
  else {
    const visible = ctx.visible.has(p.seatTile);
    const facts = visible ? `<div class="facts"><div><b>${p.population}</b><small>Einwohner</small></div>
      ${own ? `<div><b>${freeWorkers(st, p)}</b><small>freie Hände von ${civilianWorkforce(p)}</small></div><div><b>${provinceTax(st, p, st.playerRealmId)}</b><small>Gold Steuern</small></div><div><b>${fortLevelOf(st, p.id) || '–'}</b><small>Befestigung</small></div>`
        : `<div><b>${p.integration} %</b><small>Integration</small></div><div><b>${fortLevelOf(st, p.id) || '–'}</b><small>Befestigung</small></div>`}</div>` : '<p class="muted">Keine frischen Kundschafterberichte.</p>';
    const hint = !owner ? '<p>Besiegt das Aufgebot mit einem Heer und haltet die Burg einen Monat – dann gehört das Land Euch.</p>'
      : own && !seat ? '<p class="muted">Im Reiter „Bauen“ seht Ihr, was auf diesem Feld entstehen kann.</p>' : '';
    body = `<p class="muted">Feld: ${esc(traits)}</p>${siege}${facts}${hint}${armyBlock(ctx)}${visible ? `<h3>Gebäude</h3>${buildingsList(ctx, p.id, own)}` : ''}`;
  }
  return `${head}${tabBar}${body}`;
}
