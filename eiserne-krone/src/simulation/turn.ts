// Deterministische Rundenberechnung (1 Runde = 1 Monat) mit fester Phasenreihenfolge.
import { addChronicle, addNotice, compareIds, ownedProvinces, realmWars, seasonOf, sortedRealms } from '../core/queries';
import type { GameState, Realm } from '../core/types';
import { BALANCE } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { PEACE_OFFER_ID } from '../data/events';
import { runAi } from '../ai/ai';
import { councilEffects, councilUpkeep } from '../politics/council';
import { diplomacyPhase } from '../politics/diplomacy';
import { effectiveSkill, governing, traitSum } from '../characters/family';
import { characterPhase, comingOfAge } from '../characters/lifecycle';
import { currentReign, updateRegency } from '../characters/succession';
import { allocateAll, allocateProvince } from '../economy/labor';
import { bookMonth } from '../economy/production';
import { recoverMarket } from '../economy/trade';
import { eventPhase, playerPending } from '../events/engine';
import { checkElimination, updateWeariness } from '../military/war';
import { movementPhase, recruitmentPhase, siegePhase, supplyPhase } from './military-phase';
import { updateExplored } from './visibility';

export interface TurnResult { ok: boolean; error?: string; stops: string[] }

const P = BALANCE.population;
const S = BALANCE.stability;

/** Phase 8: Produktion und Verbrauch buchen. */
function economyPhase(state: GameState): void {
  allocateAll(state);
  for (const realm of sortedRealms(state)) {
    if (!realm.alive) continue;
    const res = bookMonth(state, realm.id);
    if (res.shortage.gold > 0) {
      realm.stability = Math.max(0, realm.stability - 3);
      for (const a of Object.values(state.armies)) if (a.ownerId === realm.id) a.morale = Math.max(0, a.morale - 0.1);
      addNotice(state, realm.id, `Die Kasse ist leer: ${res.shortage.gold} Gold Unterhalt blieben unbezahlt. Moral und Stabilität sinken.`, 'warning');
    }
    if (res.shortage.food > 0) addNotice(state, realm.id, `Nahrungsmangel: ${res.shortage.food} Einheiten fehlten.`, 'warning');
  }
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId && p.controllerId === p.ownerId && p.integration < 100) {
      p.integration = Math.min(100, p.integration + BALANCE.economy.integrationPerMonth);
    }
  }
}

/** Phase 9: Bauaufträge fortsetzen. */
function constructionPhase(state: GameState): void {
  for (const b of Object.values(state.buildings).sort((a, c) => compareIds(a.id, c.id))) {
    if (b.buildMonthsLeft <= 0) continue;
    if (state.provinces[b.provinceId].controllerId !== b.realmId) continue; // Bau ruht unter Besatzung
    b.buildMonthsLeft -= 1;
    if (b.buildMonthsLeft > 0) continue;
    if (b.upgrading) { b.level += 1; b.upgrading = false; }
    const rg = currentReign(state, b.realmId);
    if (rg) rg.buildingsBuilt++;
    b.paid = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
    const realm = state.realms[b.realmId];
    allocateProvince(state, state.provinces[b.provinceId], realm.laborMode);
    addNotice(state, b.realmId, `${BUILDINGS[b.type].name} in ${state.provinces[b.provinceId].name} fertiggestellt${b.level > 1 ? ` (Stufe ${b.level})` : ''}.`, 'info');
  }
}

function housingCap(state: GameState, provinceId: string): number {
  const p = state.provinces[provinceId];
  let cap = P.capFlat;
  for (const t of p.tiles) cap += state.tiles[t].fertility * P.capPerFertileTile;
  if (p.ownerId && state.realms[p.ownerId].capitalProvinceId === p.id) cap += P.capCapitalBonus;
  return Math.round(cap);
}
export { housingCap };

/** Phase 11: Bevölkerung (aggregiert, ganzzahlig mit Promille-Rest). */
function populationPhase(state: GameState): void {
  for (const p of Object.values(state.provinces).sort((a, b) => compareIds(a.id, b.id))) {
    const realm = p.ownerId ? state.realms[p.ownerId] : null;
    let perMille = 0;
    if (realm && realm.foodShortage > 0 && p.controllerId === realm.id) perMille = -P.starvationPerMille;
    else if (!realm || realm.stability >= P.minStabilityForGrowth) {
      const cap = housingCap(state, p.id);
      perMille = P.growthPerMille * Math.max(-1, 1 - p.population / cap);
    }
    if (p.controllerId !== p.ownerId) perMille = Math.min(perMille, 0); // Besatzung hemmt Wachstum
    const delta = p.population * perMille + p.popRemainder;
    const whole = Math.trunc(delta / 1000);
    p.popRemainder = delta - whole * 1000;
    p.population = Math.max(p.drafted, p.population + whole);
  }
}

function stabilityTarget(state: GameState, realm: Realm): number {
  const g = governing(state, realm);
  const admin = effectiveSkill(g, 'administration');
  let t = S.base + (admin - 5) * S.perAdminPoint + (realm.legitimacy - 50) * S.legitimacyWeight - 3 + traitSum(g, 'stability') + councilEffects.stability(state, realm);
  if (realm.regentId) t -= 3; // Regentschaft schwächt die Krone
  if (realm.foodShortage > 0) t -= S.shortagePenalty;
  for (const w of realmWars(state, realm.id)) t -= (w.weariness[realm.id] ?? 0) * S.warWearinessWeight;
  t -= ownedProvinces(state, realm.id).filter((p) => p.integration < 50).length * S.unintegratedPenalty;
  return Math.max(0, Math.min(100, t));
}
export { stabilityTarget };

/** Phase 14: Stabilität, Kriegsmüdigkeit, Märkte, verwaiste Angebote. */
function politicsPhase(state: GameState): void {
  updateWeariness(state);
  diplomacyPhase(state);
  for (const text of councilUpkeep(state)) addNotice(state, state.playerRealmId, text, 'warning');
  for (const realm of sortedRealms(state)) {
    if (!realm.alive) continue;
    const t = stabilityTarget(state, realm);
    const d = Math.max(-S.driftPerMonth, Math.min(S.driftPerMonth, t - realm.stability));
    realm.stability = Math.round((realm.stability + d) * 10) / 10;
  }
  state.pendingEvents = state.pendingEvents.filter((e) => e.eventId !== PEACE_OFFER_ID || state.wars[String(e.params.warId)]);
  recoverMarket(state);
}

/** Phase 16: Siegbedingungen. */
function victoryPhase(state: GameState): string[] {
  const stops: string[] = [];
  const player = state.realms[state.playerRealmId];
  if (!player.alive && !state.victory.defeated) {
    state.victory.defeated = true;
    stops.push('Euer Reich ist untergegangen.');
    return stops;
  }
  if (state.settings.mode !== 'conquest' || state.victory.winnerId) return stops;
  const main = Object.values(state.provinces).filter((p) => state.tiles[p.seatTile].landmass === state.world.mainLandmass);
  const share = main.filter((p) => p.controllerId === player.id).length / Math.max(1, main.length);
  state.victory.controlMonths = share >= BALANCE.victory.conquestShare ? state.victory.controlMonths + 1 : 0;
  const othersAlive = Object.values(state.realms).some((r) => r.alive && r.id !== player.id);
  if (state.victory.controlMonths >= BALANCE.victory.conquestMonths || !othersAlive) {
    state.victory.winnerId = player.id;
    addChronicle(state, `${player.name} errang die Vorherrschaft über das Land.`, [player.id]);
    stops.push('Sieg! Eure Dynastie beherrscht das Land.');
  }
  return stops;
}

/** Führt einen vollständigen Monat aus. Ungültig, solange Entscheidungen ausstehen. */
export function advanceTurn(state: GameState): TurnResult {
  // 1. Ausstehende Entscheidungen prüfen
  if (playerPending(state).length > 0) return { ok: false, error: 'Zuerst ausstehende Entscheidungen treffen.', stops: [] };
  if (state.victory.defeated) return { ok: false, error: 'Das Spiel ist beendet.', stops: [] };
  const noticeStart = state.notices.length;
  const shortageBefore = state.realms[state.playerRealmId].foodShortage;
  // 2. Spieleraufträge sind bereits über Commands validiert und reserviert.
  // 3./4. KI-Planung und Aktionen (gleiche Commands wie der Spieler)
  for (const realm of sortedRealms(state)) if (!realm.isPlayer && realm.alive) runAi(state, realm);
  // 5. Versorgung
  supplyPhase(state);
  // 6./7. Bewegung, Kämpfe, Belagerungen
  movementPhase(state);
  siegePhase(state);
  // 8. Produktion und Verbrauch
  economyPhase(state);
  // 9. Bau- und Rekrutierungsschlangen
  constructionPhase(state);
  recruitmentPhase(state);
  // 10. Forschung: im Prototyp nicht vorhanden.
  // 11. Bevölkerung
  populationPhase(state);
  // 12./13. Charaktere: Alterung, Geburten, Tod, Erbfolge, Regentschaft, Ambitionen
  characterPhase(state);
  // 14. Politik
  checkElimination(state);
  politicsPhase(state);
  // 15. Ereignisse
  eventPhase(state);
  // 16. Siegbedingungen
  const stops = victoryPhase(state);
  // 17. Chronik wird in den Phasen fortgeschrieben. 18. Autosave übernimmt die Oberfläche.
  state.turn += 1;
  // Mündigkeit gilt ab dem neuen Monat: Regentschaften sofort nachführen
  comingOfAge(state);
  for (const realm of sortedRealms(state)) if (realm.alive) updateRegency(state, realm);
  allocateAll(state); // Arbeitskräfte nach Bevölkerungsänderungen konsistent halten
  updateExplored(state);
  const pid = state.playerRealmId;
  for (const n of state.notices.slice(noticeStart)) {
    if (n.realmId === pid && (n.kind === 'war' || n.kind === 'battle' || (n.kind === 'dynasty' && /tot|erloschen|herrscht nun/.test(n.text)))) stops.push(n.text);
  }
  if (playerPending(state).length > 0) stops.push('Eine Entscheidung wartet.');
  if (state.victory.defeated && state.victory.reason && !stops.includes(state.victory.reason)) stops.push(state.victory.reason);
  if (state.realms[pid].foodShortage > 0 && shortageBefore === 0) stops.push('Nahrungsmangel!');
  return { ok: true, stops };
}

export type AdvanceMode = 'month' | 'season' | 'construction';

/** Mehrere Monate als einzelne vollständige Runden; Abbruch bei wichtigen Ereignissen. */
export function advance(state: GameState, mode: AdvanceMode): TurnResult & { months: number } {
  const startSeason = seasonOf(state.turn);
  const max = mode === 'month' ? 1 : mode === 'season' ? 3 : 12;
  const hadConstruction = () => Object.values(state.buildings).filter((b) => b.realmId === state.playerRealmId && b.buildMonthsLeft > 0).length;
  const before = hadConstruction();
  let months = 0;
  let last: TurnResult = { ok: true, stops: [] };
  for (let i = 0; i < max; i++) {
    last = advanceTurn(state);
    if (!last.ok) return { ...last, months };
    months++;
    if (last.stops.length) break;
    if (mode === 'season' && seasonOf(state.turn) !== startSeason) break;
    if (mode === 'construction' && (before === 0 || hadConstruction() < before)) break;
  }
  return { ...last, months };
}
