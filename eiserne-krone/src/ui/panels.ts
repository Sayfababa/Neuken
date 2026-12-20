// Vollbild-Ansichten innerhalb der Spielansicht: Wirtschaft, Krieg & Diplomatie, Chronik.
import { warBlocker } from '../core/commands';
import {
  armySize, compareIds, dateLabel, getRelation, ownedProvinces, playerRealm, realmArmies, realmsBorder, realmWars, rulerName, rulerOf,
} from '../core/queries';
import { RESOURCE_IDS, type GameState } from '../core/types';
import { BALANCE, MONTH_NAMES, SEASON_NAMES } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { kingdomById, PERSONALITY_NAMES } from '../data/kingdoms';
import { UNITS } from '../data/units';
import { assignedWorkers, civilianWorkforce, workforce } from '../economy/labor';
import { realmBalance, realmBuildings, buildingYield } from '../economy/production';
import { quote, TRADE_GOODS } from '../economy/trade';
import { armyLabel } from '../military/army';
import { enemyOf, occupiedBy, warScore } from '../military/war';
import { stabilityTarget } from '../simulation/turn';
import { seasonOf } from '../core/queries';
import { esc, fmt, signed } from './dom';
import { crestSvg } from './heraldry';
import { RES_NAMES } from './sheet';

const SEP = '<span></span><span></span>';

export function economyPanel(st: GameState, tradeAmount: number): string {
  const realm = playerRealm(st);
  const bal = realmBalance(st, realm.id);
  const rows = RESOURCE_IDS.map((r) => {
    const extra = r === 'gold' ? ` · Steuern +${bal.taxes} · Unterhalt −${bal.upkeep.buildings + bal.upkeep.soldiers}` : r === 'food' ? ` · Verbrauch −${bal.consumption.civilians + bal.consumption.soldiers}` : '';
    return `<span>${RES_NAMES[r]} <small>(Produktion ${bal.production[r]}${extra})</small></span><span>${realm.resources[r]} <b class="${bal.net[r] >= 0 ? 'pos' : 'neg'}">${signed(bal.net[r])}</b></span>`;
  }).join('');
  const provs = ownedProvinces(st, realm.id);
  const totPop = provs.reduce((s, p) => s + p.population, 0);
  const totWf = provs.reduce((s, p) => s + workforce(p), 0);
  const totDraft = provs.reduce((s, p) => s + p.drafted, 0);
  const totAssigned = provs.reduce((s, p) => s + assignedWorkers(st, p), 0);
  const modes: Array<[string, string]> = [['balanced', 'Ausgewogen'], ['food', 'Nahrung zuerst'], ['manual', 'Manuell']];
  const target = stabilityTarget(st, realm);
  return `<div class="inner"><h2>Wirtschaft</h2>
    <div class="card"><h3>Monatsbilanz (${SEASON_NAMES[seasonOf(st.turn)]})</h3><div class="kv">${rows}</div>
      <p class="muted">Lagergrenzen: ${RESOURCE_IDS.map((r) => `${RES_NAMES[r]} ${fmt(BALANCE.economy.storageLimit[r])}`).join(', ')}. Jahreszeiten verändern Ernte und Fischfang (Herbst ×1,5, Winter ×0,6).</p></div>
    <div class="card"><h3>Reich</h3><div class="kv">
      <span>Stabilität (Ziel)</span><span>${Math.round(realm.stability)} (${Math.round(target)})</span>
      <span>Legitimität</span><span>${realm.legitimacy}</span><span>Prestige</span><span>${realm.prestige}</span>
      ${SEP}<span>Bevölkerung</span><span>${totPop}</span><span>Erwerbsfähige</span><span>${totWf}</span>
      <span>Im Heer</span><span>${totDraft}</span><span>Zugewiesene Arbeiter</span><span>${totAssigned}</span>
      <span>Freie Arbeitskräfte</span><span>${Math.max(0, totWf - totDraft - totAssigned)}</span></div></div>
    <div class="card"><h3>Arbeitskräfte</h3><p class="muted">Jede Person arbeitet nur an einer Stelle. Soldaten fehlen der Wirtschaft.</p>
      <div class="row">${modes.map(([m, n]) => `<button data-act="labor" data-mode="${m}" class="${realm.laborMode === m ? 'gold' : ''}">${n}</button>`).join('')}</div>
      <div class="list">${provs.map((p) => `<div class="bld"><span>${esc(p.name)}<br><small>${p.population} Einw. · Integration ${p.integration} %${p.controllerId !== realm.id ? ' · besetzt' : ''}</small></span>
        <span>${assignedWorkers(st, p)}/${civilianWorkforce(p)} Arbeiter</span></div>`).join('')}</div></div>
    <div class="card"><h3>Handel</h3><p class="muted">Preise je Einheit für ${tradeAmount} Stück. Große Geschäfte verschieben den Markt; Kauf und Verkauf haben eine Spanne.</p>
      <div class="row">${[50, 100, 200].map((a) => `<button data-act="tamount" data-a="${a}" class="${a === tradeAmount ? 'gold' : ''}">${a}</button>`).join('')}</div>
      <div class="list">${TRADE_GOODS.map((g) => {
        const b = quote(st, realm.id, g, tradeAmount, 'buy');
        const s = quote(st, realm.id, g, tradeAmount, 'sell');
        return `<div class="bld"><span><b>${RES_NAMES[g]}</b> <small>Vorrat ${realm.resources[g]} · Markt ${Math.round(st.market[g] * 100)} %</small><br>
          <small>Kauf ${b.total} Gold · Verkauf ${s.total} Gold</small></span>
          <span class="row" style="flex-wrap:nowrap"><button data-act="trade" data-g="${g}" data-dir="buy" ${realm.resources.gold < b.total ? 'disabled' : ''}>Kaufen</button>
          <button data-act="trade" data-g="${g}" data-dir="sell" ${realm.resources[g] < tradeAmount ? 'disabled' : ''}>Verkaufen</button></span></div>`;
      }).join('')}</div></div>
    <div class="card"><h3>Gebäude</h3><div class="list">${realmBuildings(st, realm.id).sort((a, b) => compareIds(a.id, b.id)).map((b) => {
      const y = buildingYield(st, b);
      return `<div class="bld"><span>${BUILDINGS[b.type].name}${b.level > 1 ? ` ${b.level}` : ''} <small>in ${esc(st.provinces[b.provinceId].name)}</small></span>
        <span>${b.buildMonthsLeft > 0 && !b.upgrading ? `im Bau (${b.buildMonthsLeft})` : y.resource ? `${y.amount} ${RES_NAMES[y.resource]}` : '–'}</span></div>`;
    }).join('')}</div></div></div>`;
}

export function warPanel(st: GameState): string {
  const realm = playerRealm(st);
  const armies = realmArmies(st, realm.id);
  const recruits = Object.values(st.recruitments).filter((r) => r.realmId === realm.id);
  const wars = realmWars(st, realm.id);
  const others = Object.values(st.realms).filter((r) => r.id !== realm.id && r.alive).sort((a, b) => compareIds(a.id, b.id));
  return `<div class="inner"><h2>Krieg und Diplomatie</h2>
    <div class="card"><h3>Armeen</h3>${armies.length ? `<div class="list">${armies.map((a) => {
      const pid = st.tiles[a.tile].provinceId;
      return `<div class="bld"><span><b>${armySize(a)} Mann</b> in ${pid ? esc(st.provinces[pid].name) : 'der Wildnis'}<br><small>${esc(armyLabel(a))} · Moral ${Math.round(a.morale * 100)} %${a.path.length ? ` · auf dem Marsch (${a.path.length} Felder)` : ''}</small></span>
        <button data-act="goto-army" data-id="${a.id}">Zeigen</button></div>`;
    }).join('')}</div>` : '<p class="muted">Keine Armeen. Truppen werden am Verwaltungssitz einer Provinz ausgehoben.</p>'}
    ${recruits.length ? `<p class="muted">In Ausbildung: ${recruits.map((r) => `${r.count} ${UNITS[r.unit].plural} in ${esc(st.provinces[r.provinceId].name)} (${r.monthsLeft} Mon.)`).join('; ')}</p>` : ''}</div>
    <div class="card"><h3>Kriege</h3>${wars.length ? wars.map((w) => {
      const e = st.realms[enemyOf(w, realm.id)];
      const score = warScore(st, w, realm.id);
      return `<div class="list"><div><b>Gegen ${esc(e.name)}</b> <small>seit ${dateLabel(w.startTurn, MONTH_NAMES)}</small>
        <div class="kv"><span>Kriegspunkte</span><span class="${score >= 0 ? 'pos' : 'neg'}">${signed(score)}</span>
        <span>Von uns besetzt / von ihnen besetzt</span><span>${occupiedBy(st, e.id, realm.id)} / ${occupiedBy(st, realm.id, e.id)}</span>
        <span>Gefallene (wir / sie)</span><span>${Math.round(w.losses[realm.id] ?? 0)} / ${Math.round(w.losses[e.id] ?? 0)}</span>
        <span>Kriegsmüdigkeit (wir / sie)</span><span>${Math.round(w.weariness[realm.id] ?? 0)} / ${Math.round(w.weariness[e.id] ?? 0)}</span></div>
        <div class="row" style="margin-top:6px"><button data-act="peace" data-id="${w.id}" data-terms="white">Frieden ohne Bedingungen</button>
        <button class="gold" data-act="peace" data-id="${w.id}" data-terms="cede">Besetzte Provinzen fordern</button></div></div></div>`;
    }).join('') : '<p class="muted">Das Reich ist im Frieden.</p>'}</div>
    <div class="card"><h3>Reiche</h3><div class="list">${others.map((r) => {
      const block = warBlocker(st, realm.id, r.id);
      const rel = getRelation(st, realm.id, r.id);
      const k = kingdomById(r.templateId);
      const known = realm.explored.includes(st.provinces[r.capitalProvinceId].seatTile) || realmsBorder(st, realm.id, r.id);
      return `<div><div class="row" style="flex-wrap:nowrap">${crestSvg(k.charge, r.color, '')}<span><b>${esc(r.name)}</b><br><small>${known ? `${esc(rulerName(st, r))} · ${PERSONALITY_NAMES[r.personality]} · ${ownedProvinces(st, r.id).length} Provinzen` : 'Kaum Kunde über dieses Reich'} · Beziehung ${signed(rel.opinion)}${rel.truceUntil > st.turn ? ` · Waffenstillstand (${rel.truceUntil - st.turn} Mon.)` : ''}</small></span></div>
        ${realmWars(st, realm.id).some((w) => enemyOf(w, realm.id) === r.id) ? '<p class="warn">Im Krieg</p>' : `<button data-act="declare" data-id="${r.id}" ${block ? 'disabled' : ''}>Krieg erklären</button>${block ? `<br><span class="blocker">${esc(block)}</span>` : '<br><small>Kriegsziel: Grenzprovinzen erobern. Kostet 5 Stabilität.</small>'}`}</div>`;
    }).join('')}</div></div>
    <div class="card"><h3>Schlachtberichte</h3>${battleReports(st)}</div></div>`;
}

function battleReports(st: GameState): string {
  const pid = st.playerRealmId;
  const mine = st.battles.filter((b) => b.attackerId === pid || b.defenderId === pid).slice(-6).reverse();
  if (!mine.length) return '<p class="muted">Noch keine Schlachten.</p>';
  return `<div class="list">${mine.map((b) => {
    const prov = st.tiles[b.tile].provinceId;
    const won = b.winnerId === pid;
    const foe = b.attackerId === pid ? (b.defenderId ? st.realms[b.defenderId].name : 'Herrenloses Aufgebot') : st.realms[b.attackerId].name;
    const ourLoss = b.attackerId === pid ? b.attackerLosses : b.defenderLosses;
    const theirLoss = b.attackerId === pid ? b.defenderLosses : b.attackerLosses;
    return `<div><b class="${won ? 'pos' : 'neg'}">${won ? 'Sieg' : 'Niederlage'}</b> bei ${prov ? esc(st.provinces[prov].name) : 'unbekannt'} gegen ${esc(foe)} <small>(${dateLabel(b.turn, MONTH_NAMES)})</small><br>
      <small>${b.attackerId === pid ? 'Wir griffen an' : 'Wir verteidigten'} mit ${b.attackerId === pid ? b.attackerStart : b.defenderStart} gegen ${b.attackerId === pid ? b.defenderStart : b.attackerStart}. Verluste: ${ourLoss} eigene, ${theirLoss} gegnerische. ${b.phases} Kampfphasen.</small>
      <br><small>Gründe: ${b.factors.map(esc).join(' · ') || 'keine besonderen Umstände'}</small></div>`;
  }).join('')}</div>`;
}

export function chroniclePanel(st: GameState): string {
  const pid = st.playerRealmId;
  const realm = playerRealm(st);
  const ruler = rulerOf(st, realm);
  const notes = st.notices.filter((n) => n.realmId === pid).slice(-30).reverse();
  return `<div class="inner"><h2>Chronik</h2>
    <div class="card"><div class="row" style="flex-wrap:nowrap">${crestSvg(kingdomById(realm.templateId).charge, realm.color, '')}
      <span><b>${esc(rulerName(st, realm))}</b> aus dem Hause ${esc(st.dynasties[ruler.dynastyId].name)}<br>
      <small>Alter ${Math.floor(st.turn / 12) + (1080 - ruler.birthYear)} · Diplomatie ${ruler.skills.diplomacy} · Verwaltung ${ruler.skills.administration} · Militär ${ruler.skills.military}</small></span></div></div>
    <div class="card chron"><h3>Geschichte der Welt</h3>${st.chronicle.slice(-40).reverse().map((c) => `<p>${esc(c.text)}<small>${dateLabel(c.turn, MONTH_NAMES)}</small></p>`).join('')}</div>
    <div class="card chron"><h3>Meldungen</h3>${notes.map((n) => `<p class="${n.kind === 'warning' ? 'warn' : ''}">${esc(n.text)}<small>${dateLabel(n.turn, MONTH_NAMES)}</small></p>`).join('') || '<p class="muted">Keine Meldungen.</p>'}</div></div>`;
}
