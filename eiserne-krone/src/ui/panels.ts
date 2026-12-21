// Vollbild-Ansichten innerhalb der Spielansicht: Wirtschaft, Krieg & Diplomatie, Chronik.
import { warBlocker } from '../core/commands';
import {
  armySize, compareIds, dateLabel, getRelation, ownedProvinces, playerRealm, realmArmies, realmsBorder, realmWars, rulerName,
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
import { enemyOf, goalFor, occupiedBy, warScore } from '../military/war';
import { WAR_GOAL_ORDER, WAR_GOALS } from '../data/politics';
import { stabilityTarget } from '../simulation/turn';
import { seasonOf } from '../core/queries';
import { esc, fmt, signed } from './dom';
import { icon } from './icons';
import { crestSvg } from './heraldry';
import { RES_NAMES } from './sheet';

const SEP = '<span></span><span></span>';

export function economyPanel(st: GameState, tradeAmount: number): string {
  const realm = playerRealm(st);
  const bal = realmBalance(st, realm.id);
  const lines: Record<string, string> = {
    gold: `Steuern +${bal.taxes} · Märkte +${bal.production.gold}${bal.trade ? ` · Handelsverträge +${bal.trade}` : ''} · Unterhalt −${bal.upkeep.buildings + bal.upkeep.soldiers}`,
    food: `Ernte und Fang +${bal.production.food} · Volk und Heer essen −${bal.consumption.civilians + bal.consumption.soldiers}`,
    wood: `Holzfäller +${bal.production.wood}`, stone: `Steinbrüche +${bal.production.stone}`, iron: `Minen +${bal.production.iron}`,
  };
  const rows = `<div class="bcards">${RESOURCE_IDS.map((r) => `<div class="bcard"><svg viewBox="0 0 24 24" class="bigicon">${icon(r).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>
    <b>${RES_NAMES[r]}</b><span style="font-size:1.3rem;color:#f1e3c0">${realm.resources[r]}</span><span class="${bal.net[r] >= 0 ? 'pos' : 'neg'}">${signed(bal.net[r])} im Monat</span>
    <small>${lines[r]}</small></div>`).join('')}</div>`;
  const provs = ownedProvinces(st, realm.id);
  const totPop = provs.reduce((s, p) => s + p.population, 0);
  const totWf = provs.reduce((s, p) => s + workforce(p), 0);
  const totDraft = provs.reduce((s, p) => s + p.drafted, 0);
  const totAssigned = provs.reduce((s, p) => s + assignedWorkers(st, p), 0);
  const modes: Array<[string, string]> = [['balanced', 'Ausgewogen'], ['food', 'Nahrung zuerst'], ['manual', 'Manuell']];
  const target = stabilityTarget(st, realm);
  return `<div class="inner"><h2>Wirtschaft</h2>
    <div class="card"><h3>Schatzkammer und Speicher · ${SEASON_NAMES[seasonOf(st.turn)]}</h3>${rows}
      <p class="muted">Der Herbst bringt die reichste Ernte (×1,5), der Winter die ärmste (×0,6). Lager fassen höchstens ${RESOURCE_IDS.map((r) => `${fmt(BALANCE.economy.storageLimit[r])} ${RES_NAMES[r]}`).join(', ')}.</p></div>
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
  return `<div class="inner"><h2>Krieg</h2>
    <div class="card"><h3>Armeen</h3>${armies.length ? `<div class="list">${armies.map((a) => {
      const pid = st.tiles[a.tile].provinceId;
      return `<div class="bld"><span><b>${armySize(a)} Mann</b> in ${pid ? esc(st.provinces[pid].name) : 'der Wildnis'}<br><small>${esc(armyLabel(a))} · Moral ${Math.round(a.morale * 100)} %${a.path.length ? ` · auf dem Marsch (${a.path.length} Felder)` : ''}</small></span>
        <button data-act="goto-army" data-id="${a.id}">Zeigen</button></div>`;
    }).join('')}</div>` : '<p class="muted">Keine Armeen. Truppen werden am Verwaltungssitz einer Provinz ausgehoben.</p>'}
    ${recruits.length ? `<p class="muted">In Ausbildung: ${recruits.map((r) => `${r.count} ${UNITS[r.unit].plural} in ${esc(st.provinces[r.provinceId].name)} (${r.monthsLeft} Mon.)`).join('; ')}</p>` : ''}</div>
    <div class="card"><h3>Kriege</h3>${wars.length ? wars.map((w) => {
      const e = st.realms[enemyOf(w, realm.id)];
      const score = warScore(st, w, realm.id);
      const goal = goalFor(w, realm.id);
      const ally = w.goal === 'alliance_defense';
      return `<div class="list"><div><b>Gegen ${esc(e.name)}</b> <small>seit ${dateLabel(w.startTurn, MONTH_NAMES)}</small>
        <br><small>Kriegsziel: <b>${WAR_GOALS[w.goal].name}</b>${w.attackerId === realm.id ? '' : ' (des Angreifers)'}${ally ? ' – endet mit dem Hauptkrieg' : ''}</small>
        <div class="kv"><span>Kriegspunkte</span><span class="${score >= 0 ? 'pos' : 'neg'}">${signed(score)}</span>
        <span>Von uns besetzt / von ihnen besetzt</span><span>${occupiedBy(st, e.id, realm.id)} / ${occupiedBy(st, realm.id, e.id)}</span>
        <span>Gefallene (wir / sie)</span><span>${Math.round(w.losses[realm.id] ?? 0)} / ${Math.round(w.losses[e.id] ?? 0)}</span>
        <span>Kriegsmüdigkeit (wir / sie)</span><span>${Math.round(w.weariness[realm.id] ?? 0)} / ${Math.round(w.weariness[e.id] ?? 0)}</span></div>
        <div class="row" style="margin-top:6px"><button data-act="peace" data-id="${w.id}" data-terms="white">Frieden ohne Bedingungen</button>
        ${goal === 'alliance_defense' ? '' : `<button class="gold" data-act="peace" data-id="${w.id}" data-terms="cede">${WAR_GOALS[goal].demand}</button>`}</div>
        ${goal === 'alliance_defense' ? '' : `<small class="muted">Forderung „${WAR_GOALS[goal].demand}“ braucht etwa ${WAR_GOALS[goal].threshold} Kriegspunkte.</small>`}</div></div>`;
    }).join('') : '<p class="muted">Das Reich ist im Frieden.</p>'}</div>
    <div class="card"><h3>Reiche</h3><div class="list">${others.map((r) => {
      const block = WAR_GOAL_ORDER.every((g) => !WAR_GOALS[g].declarable || warBlocker(st, realm.id, r.id, g)) ? warBlocker(st, realm.id, r.id) : null;
      const rel = getRelation(st, realm.id, r.id);
      const k = kingdomById(r.templateId);
      const known = realm.explored.includes(st.provinces[r.capitalProvinceId].seatTile) || realmsBorder(st, realm.id, r.id);
      return `<div><div class="row" style="flex-wrap:nowrap">${crestSvg(k.charge, r.color)}<span><b>${esc(r.name)}</b><br><small>${known ? `${esc(rulerName(st, r))} · ${PERSONALITY_NAMES[r.personality]} · ${ownedProvinces(st, r.id).length} Provinzen` : 'Kaum Kunde über dieses Reich'} · Beziehung ${signed(rel.opinion)}${rel.truceUntil > st.turn ? ` · Waffenstillstand (${rel.truceUntil - st.turn} Mon.)` : ''}</small></span></div>
        ${realmWars(st, realm.id).some((w) => enemyOf(w, realm.id) === r.id) ? '<p class="warn">Im Krieg</p>' : `<button data-act="declare" data-id="${r.id}" ${block ? 'disabled' : ''}>Krieg erklären</button>${block ? `<br><span class="blocker">${esc(block)}</span>` : '<br><small>Ihr wählt danach das Kriegsziel.</small>'}`}</div>`;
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
