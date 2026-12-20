// Inhalt des Auswahl-Sheets: Feld, Provinz (Bauen, Arbeit, Rekrutierung) und Armeen.
import { buildBlocker, canAfford, missingText, recruitBlocker, recruitCost, upgradeCost } from '../core/commands';
import { armiesOnTile, armySize } from '../core/queries';
import type { GameState, Resources } from '../core/types';
import { BUILDINGS, BUILDING_ORDER } from '../data/buildings';
import { kingdomById } from '../data/kingdoms';
import { TERRAIN } from '../data/terrain';
import { UNITS, UNIT_ORDER } from '../data/units';
import { civilianWorkforce, freeWorkers, workforce } from '../economy/labor';
import { buildingYield, estimateYield, provinceBuildings, provinceTax, requiredWorkers } from '../economy/production';
import { armyLabel, baseMorale } from '../military/army';
import { isSupplied } from '../simulation/military-phase';
import { esc } from './dom';
import { crestSvg } from './heraldry';

export interface SheetCtx {
  state: GameState;
  tile: number;
  armyId: string | null;
  recruitCount: number;
  target: { tile: number; months: number; steps: number } | null;
  targeting: boolean;
  visible: Set<number>;
}

export const RES_NAMES: Record<keyof Resources, string> = { gold: 'Gold', food: 'Nahrung', wood: 'Holz', stone: 'Stein', iron: 'Eisen' };

export function costText(c: Partial<Resources>): string {
  return (Object.keys(c) as Array<keyof Resources>).filter((k) => c[k]).map((k) => `${c[k]} ${RES_NAMES[k]}`).join(', ') || 'kostenlos';
}

function armyBlock(ctx: SheetCtx): string {
  const st = ctx.state;
  const pid = st.playerRealmId;
  const armies = armiesOnTile(st, ctx.tile).filter((a) => ctx.visible.has(a.tile));
  if (!armies.length) return '';
  return `<h3>Armeen</h3><div class="list">${armies.map((a) => {
    const realm = st.realms[a.ownerId];
    const own = a.ownerId === pid;
    const sel = a.id === ctx.armyId;
    if (!own) return `<div><b style="color:${esc(realm.color)}">■</b> ${esc(realm.name)}: ${armySize(a)} Mann <small>(${esc(armyLabel(a))})</small></div>`;
    const others = armies.filter((b) => b.ownerId === pid && b.id !== a.id);
    const head = `<div class="row"><span><b>${armySize(a)} Mann</b> · Moral ${Math.round(a.morale * 100)} % von ${Math.round(baseMorale(a) * 100)} %<br><small>${esc(armyLabel(a))}</small></span>
      ${sel ? '' : `<button data-act="army-select" data-id="${a.id}" style="flex:0 0 auto">Auswählen</button>`}</div>`;
    if (!sel) return `<div>${head}</div>`;
    const supplied = isSupplied(st, a);
    const marching = a.path.length ? `Marschiert: noch ${a.path.length} Felder.` : 'Hält Stellung.';
    let target = '';
    if (ctx.targeting) target = '<p class="warn">Tippe auf der Karte auf das Marschziel.</p><button data-act="army-target-cancel">Zielwahl abbrechen</button>';
    else if (ctx.target) {
      const p = st.tiles[ctx.target.tile].provinceId;
      target = `<p>Ziel: ${p ? esc(st.provinces[p].name) : 'Wildnis'} – ${ctx.target.steps} Felder, ca. ${ctx.target.months} Monat(e).</p>
        <div class="row"><button class="primary" data-act="army-move">Marsch befehlen</button><button data-act="army-target-cancel">Verwerfen</button></div>`;
    }
    return `<div>${head}<p class="muted">${marching} ${supplied ? 'Versorgung gesichert.' : '<span class="warn">Außerhalb der Versorgung: Abnutzung und Moralverlust.</span>'}</p>
      ${target || `<div class="row"><button class="gold" data-act="army-target">Marschziel wählen</button>${a.path.length ? '<button data-act="army-stop">Halt</button>' : ''}</div>`}
      <div class="row" style="margin-top:6px">${others.map((o) => `<button data-act="army-merge" data-id="${o.id}">Mit Armee (${armySize(o)}) vereinen</button>`).join('')}
      <button data-act="army-disband">Demobilisieren</button></div></div>`;
  }).join('')}</div>`;
}

function buildOptions(ctx: SheetCtx, provinceId: string): string {
  const st = ctx.state;
  const realm = st.realms[st.playerRealmId];
  const p = st.provinces[provinceId];
  const types = BUILDING_ORDER.filter((t) => (BUILDINGS[t].urban ? ctx.tile === p.seatTile : ctx.tile !== p.seatTile));
  const rows = types.map((t) => {
    const def = BUILDINGS[t];
    const block = buildBlocker(st, realm.id, provinceId, ctx.tile, t);
    if (block && !def.urban) return '';
    const est = estimateYield(st, realm.id, provinceId, ctx.tile, t);
    const afford = canAfford(realm.resources, def.cost);
    const reason = block ?? (afford ? null : `Es fehlen: ${missingText(realm.resources, def.cost)}.`);
    const effect = est.resource ? `ca. ${est.perMonth} ${RES_NAMES[est.resource]}/Monat im Jahresmittel` : (def.unlocks ?? '');
    return `<div class="bld"><span><b>${def.name}</b> <small>${def.buildMonths} Mon. · ${costText(def.cost)} · ${def.workers} Arbeiter · Unterhalt ${def.upkeepGold} Gold</small><br>
      <small>${esc(effect)}</small>${reason ? `<br><span class="blocker">${esc(reason)}</span>` : ''}</span>
      <button data-act="build" data-type="${t}" ${reason ? 'disabled' : ''}>Bauen</button></div>`;
  }).filter(Boolean);
  return rows.length ? `<h3>Bauen auf diesem Feld</h3><div class="list">${rows.map((r) => `<div>${r}</div>`).join('')}</div>` : '';
}

function provinceBuildingsBlock(ctx: SheetCtx, provinceId: string, own: boolean): string {
  const st = ctx.state;
  const bs = provinceBuildings(st, provinceId);
  if (!bs.length) return '';
  return `<h3>Gebäude der Provinz</h3><div class="list">${bs.map((b) => {
    const def = BUILDINGS[b.type];
    const y = buildingYield(st, b);
    const status = b.buildMonthsLeft > 0 ? (b.upgrading ? `Ausbau auf Stufe ${b.level + 1}: noch ${b.buildMonthsLeft} Mon.` : `Im Bau: noch ${b.buildMonthsLeft} Mon.`) : '';
    const out = y.resource ? `${y.amount} ${RES_NAMES[y.resource]} diesen Monat` : (def.unlocks ?? '');
    const here = b.tile === ctx.tile ? ' (dieses Feld)' : '';
    let actions = '';
    if (own) {
      if (b.buildMonthsLeft > 0) actions = `<button data-act="cancel" data-id="${b.id}">Abbrechen</button>`;
      else {
        const staff = `<div class="row" style="flex-wrap:nowrap"><button data-act="workers" data-id="${b.id}" data-d="-5" aria-label="Weniger Arbeiter">−</button>
          <span style="text-align:center">${b.workers}/${requiredWorkers(b)}</span><button data-act="workers" data-id="${b.id}" data-d="5" aria-label="Mehr Arbeiter">+</button></div>`;
        const canUp = b.level < def.maxLevel;
        const uc = upgradeCost(b.type, b.level);
        actions = staff + (canUp ? `<button data-act="upgrade" data-id="${b.id}" ${canAfford(st.realms[b.realmId].resources, uc) ? '' : 'disabled'}>Ausbau (${costText(uc)})</button>` : '');
      }
    }
    return `<div class="bld"><span><b>${def.name}${b.level > 1 ? ` Stufe ${b.level}` : ''}</b>${here}<br><small>${status || esc(out)}</small></span><span>${actions}</span></div>`;
  }).join('')}</div>`;
}

function recruitBlock(ctx: SheetCtx, provinceId: string): string {
  const st = ctx.state;
  const pid = st.playerRealmId;
  const n = ctx.recruitCount;
  return `<h3>Truppen ausheben</h3>
    <div class="stepper"><span>Anzahl Soldaten</span><button data-act="rc" data-d="-10" aria-label="Weniger">−</button><b>${n}</b><button data-act="rc" data-d="10" aria-label="Mehr">+</button></div>
    <div class="list">${UNIT_ORDER.map((u) => {
      const d = UNITS[u];
      const block = recruitBlocker(st, pid, provinceId, u, n);
      return `<div class="bld"><span><b>${d.name}</b> <small>Angriff ${d.attack} · Verteidigung ${d.defense}${d.ranged ? ` · Fernkampf ${d.ranged}` : ''} · ${d.trainMonths} Mon.</small><br>
        <small>${esc(d.description)} Kosten: ${costText(recruitCost(u, n))}</small>${block ? `<br><span class="blocker">${esc(block)}</span>` : ''}</span>
        <button data-act="recruit" data-unit="${u}" ${block ? 'disabled' : ''}>Ausbilden</button></div>`;
    }).join('')}</div>`;
}

export function sheetHtml(ctx: SheetCtx): string {
  const st = ctx.state;
  const t = st.tiles[ctx.tile];
  const explored = st.realms[st.playerRealmId].explored.includes(ctx.tile);
  if (!explored) {
    return `<div class="grab"></div><div class="head"><h2>Unerforschtes Land</h2><button class="close" data-act="close" aria-label="Schließen">✕</button></div>
      <p class="muted">Dieses Gebiet wurde noch nicht erkundet. Armeen und Grenzgebiete erweitern die Sicht.</p>${armyBlock(ctx)}`;
  }
  const terr = TERRAIN[t.terrain];
  const traits = [t.river ? 'Fluss' : '', t.coast ? 'Küste' : '', t.iron ? 'Eisenvorkommen' : ''].filter(Boolean).join(', ');
  const tileInfo = `<p class="muted">Feld: ${terr.name}${traits ? ` · ${traits}` : ''} · Fruchtbarkeit ${Math.round(t.fertility * 100)} %${terr.moveCost ? ` · Bewegung ${terr.moveCost}` : ' · unpassierbar'}</p>`;
  if (!t.provinceId) {
    return `<div class="grab"></div><div class="head"><h2>${terr.name}</h2><button class="close" data-act="close" aria-label="Schließen">✕</button></div>${tileInfo}${armyBlock(ctx)}`;
  }
  const p = st.provinces[t.provinceId];
  const owner = p.ownerId ? st.realms[p.ownerId] : null;
  const ctrl = p.controllerId ? st.realms[p.controllerId] : null;
  const own = owner?.id === st.playerRealmId && ctrl?.id === st.playerRealmId;
  const crest = owner ? crestSvg(kingdomById(owner.templateId).charge, owner.color) : '';
  const status = !owner ? `Herrenlos · Aufgebot ${p.neutralGarrison} Mann` : `${esc(owner.name)}${ctrl && ctrl.id !== owner.id ? ` · <span class="warn">besetzt von ${esc(ctrl.name)}</span>` : ''}`;
  const siege = p.siege ? `<p class="warn">Belagerung durch ${esc(st.realms[p.siege.realmId].name)}: ${p.siege.progress}. Monat.</p>` : '';
  const showDetails = ctx.visible.has(p.seatTile);
  const info = showDetails ? `<div class="kv">
      <span>Bevölkerung</span><span>${p.population}</span>
      <span>Erwerbsfähig / im Heer</span><span>${workforce(p)} / ${p.drafted}</span>
      ${own ? `<span>Zivile Arbeitskräfte (frei)</span><span>${civilianWorkforce(p)} (${freeWorkers(st, p)})</span>
      <span>Steuern pro Monat</span><span>${provinceTax(st, p, st.playerRealmId)} Gold</span>` : ''}
      <span>Integration</span><span>${p.integration} %</span>
      <span>Befestigung</span><span>${p.fortLevel ? `Stufe ${p.fortLevel}` : 'keine'}</span>
      <span>Region</span><span>${esc(st.regions[p.regionId]?.name ?? '')}</span></div>` : '<p class="muted">Keine aktuellen Kundschafterberichte.</p>';
  const isSeat = ctx.tile === p.seatTile;
  return `<div class="grab"></div><div class="head">${crest}<h2>${esc(p.name)}${isSeat ? '' : ' <small>(Umland)</small>'}</h2><button class="close" data-act="close" aria-label="Schließen">✕</button></div>
    <p>${status}</p>${siege}${tileInfo}${info}
    ${armyBlock(ctx)}
    ${own ? buildOptions(ctx, p.id) : ''}
    ${showDetails ? provinceBuildingsBlock(ctx, p.id, own) : ''}
    ${own && isSeat ? recruitBlock(ctx, p.id) : ''}
    ${own && !isSeat ? '<p class="muted">Städtische Gebäude und Rekrutierung: am Verwaltungssitz der Provinz (Burg- oder Stadtsymbol).</p>' : ''}`;
}
