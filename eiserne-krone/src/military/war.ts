// Kriege, Kriegspunkte, Kriegsmüdigkeit, Friedensschluss und Auslöschung von Reichen.
import {
  addChronicle, addNotice, armiesOnTile, compareIds, getRelation, newId, ownedProvinces, realmWars,
} from '../core/queries';
import type { GameState, Realm, War, WarGoal } from '../core/types';
import { POLITICS, WAR_GOALS } from '../data/politics';
import { councilEffects } from '../politics/council';
import { alliesToJoin, signTreaty, treatyBetween } from '../politics/diplomacy';
import { effectiveSkill, governing, traitSum } from '../characters/family';
import { currentReign } from '../characters/succession';
import { BALANCE } from '../data/balance';
import { allocateAll } from '../economy/labor';
import { canEnter } from './pathfinding';
import { disbandArmy } from './army';

const W = BALANCE.war;

export function enemyOf(war: War, realmId: string): string {
  return war.attackerId === realmId ? war.defenderId : war.attackerId;
}

/** Welches Kriegsziel kann dieser Anbietende durchsetzen? Verteidiger fordern besetzte Provinzen. */
export function goalFor(war: War, proposerId: string): WarGoal {
  if (war.goal === 'alliance_defense') return 'alliance_defense';
  return war.attackerId === proposerId ? war.goal : 'border_conquest';
}

/** Provinzen des Gegners, auf die der Anbietende Anspruch hat und die er besetzt hält. */
export function claimedOccupied(state: GameState, ownerId: string, claimant: string) {
  return Object.values(state.provinces).filter((p) => p.ownerId === ownerId && p.controllerId === claimant && (p.claims[claimant] ?? -1) > state.turn);
}

export function hasClaimOn(state: GameState, claimant: string, ownerId: string): boolean {
  return Object.values(state.provinces).some((p) => p.ownerId === ownerId && (p.claims[claimant] ?? -1) > state.turn);
}

export function occupiedBy(state: GameState, ownerId: string, controllerId: string): number {
  return Object.values(state.provinces).filter((p) => p.ownerId === ownerId && p.controllerId === controllerId).length;
}

export function warScore(state: GameState, war: War, realmId: string): number {
  const enemy = enemyOf(war, realmId);
  const s = W.provinceScore * (occupiedBy(state, enemy, realmId) - occupiedBy(state, realmId, enemy))
    + W.battleScore * ((war.battlesWon[realmId] ?? 0) - (war.battlesWon[enemy] ?? 0));
  return Math.max(-100, Math.min(100, s));
}

export function declareWar(state: GameState, attackerId: string, defenderId: string, goal: WarGoal = 'border_conquest', parentWarId: string | null = null): War {
  const war: War = {
    id: newId(state, 'w'), attackerId, defenderId, goal, parentWarId, startTurn: state.turn,
    weariness: { [attackerId]: 0, [defenderId]: 0 }, losses: { [attackerId]: 0, [defenderId]: 0 },
    battlesWon: { [attackerId]: 0, [defenderId]: 0 },
  };
  state.wars[war.id] = war;
  state.statistics.wars++;
  const rg = currentReign(state, attackerId);
  if (rg) rg.warsDeclared++;
  const a = state.realms[attackerId];
  const d = state.realms[defenderId];
  a.stability = Math.max(0, a.stability - WAR_GOALS[goal].stability);
  getRelation(state, attackerId, defenderId).opinion -= 40;
  for (const t of Object.values(state.treaties)) {
    if ((t.a === attackerId && t.b === defenderId) || (t.a === defenderId && t.b === attackerId)) delete state.treaties[t.id];
  }
  if (goal === 'alliance_defense') {
    addChronicle(state, `${a.name} trat als Verbündeter an der Seite von ${state.realms[state.wars[parentWarId!]?.defenderId ?? defenderId]?.name ?? ''} in den Krieg gegen ${d.name} ein.`, [attackerId, defenderId]);
    addNotice(state, defenderId, `${a.name} steht seinem Verbündeten bei und erklärt uns den Krieg!`, 'war');
    addNotice(state, attackerId, `Bündnispflicht: Wir ziehen gegen ${d.name} in den Krieg.`, 'war');
    return war;
  }
  addChronicle(state, `${a.name} erklärte ${d.name} den Krieg (Kriegsziel: ${WAR_GOALS[goal].name}).`, [attackerId, defenderId]);
  addNotice(state, defenderId, `${a.name} hat uns den Krieg erklärt! Kriegsziel: ${WAR_GOALS[goal].name}.`, 'war');
  addNotice(state, attackerId, `Wir befinden uns im Krieg mit ${d.name}.`, 'war');
  for (const ally of alliesToJoin(state, attackerId, defenderId)) declareWar(state, ally, attackerId, 'alliance_defense', war.id);
  return war;
}

export interface PeaceEvaluation { accept: boolean; reasons: string[]; score: number; needed: number }

/** Bewertung eines Friedensangebots aus Sicht des Empfängers; Gründe werden angezeigt. */
export function evaluatePeace(state: GameState, war: War, proposerId: string, terms: 'white' | 'cede'): PeaceEvaluation {
  const target = enemyOf(war, proposerId);
  const score = warScore(state, war, proposerId);
  const weary = war.weariness[target] ?? 0;
  const dipl = effectiveSkill(governing(state, state.realms[proposerId]), 'diplomacy') + councilEffects.diplomacy(state, state.realms[proposerId]) / 2;
  const pride = traitSum(governing(state, state.realms[target]), 'peace');
  const diplBonus = Math.round((dipl - 5) * 1.5);
  const reasons: string[] = [`Kriegspunkte des Anbietenden: ${score > 0 ? '+' : ''}${score}`];
  const allLost = ownedProvinces(state, target).every((p) => p.controllerId !== target);
  if (weary > 0) reasons.push(`Kriegsmüdigkeit des Empfängers: ${Math.round(weary)}`);
  if (diplBonus !== 0) reasons.push(`Diplomatie des Herrschers: ${diplBonus > 0 ? '+' : ''}${diplBonus}`);
  if (terms === 'cede') {
    const goal = goalFor(war, proposerId);
    const needed = WAR_GOALS[goal].threshold;
    const effective = score + weary * 0.3 + diplBonus;
    if (goal === 'alliance_defense') return { accept: false, reasons: [...reasons, 'Im Bündnisbeistand gibt es keine eigenen Forderungen'], score: effective, needed };
    const ceded = goal === 'reconquest' ? claimedOccupied(state, target, proposerId).length : occupiedBy(state, target, proposerId);
    if ((goal === 'border_conquest' || goal === 'reconquest') && ceded === 0) {
      return { accept: false, reasons: [...reasons, goal === 'reconquest' ? 'Keine beanspruchten Provinzen besetzt' : 'Keine besetzten Provinzen, die abgetreten werden könnten'], score: effective, needed };
    }
    if (allLost) return { accept: true, reasons: [...reasons, 'Alle eigenen Provinzen sind besetzt'], score: effective, needed };
    reasons.push(`Benötigt für „${WAR_GOALS[goal].name}“: ${needed}`);
    return { accept: effective >= needed, reasons, score: effective, needed };
  }
  const targetScore = -score;
  const needed = W.whitePeaceMaxScore;
  const effective = targetScore - weary * 0.3 - diplBonus - pride;
  if (pride) reasons.push(`Stolz des gegnerischen Herrschers: ${pride}`);
  reasons.push(`Ein Frieden ohne Bedingungen wird angenommen, wenn der Empfänger nicht deutlich überlegen ist (≤ ${needed})`);
  if (state.turn - war.startTurn < 3) {
    return { accept: false, reasons: [...reasons, 'Der Krieg hat gerade erst begonnen (mind. 3 Monate)'], score: effective, needed };
  }
  return { accept: effective <= needed, reasons, score: effective, needed };
}

function sendArmiesHome(state: GameState, realmId: string): void {
  const realm = state.realms[realmId];
  const capital = state.provinces[realm.capitalProvinceId];
  for (const a of Object.values(state.armies)) {
    if (a.ownerId !== realmId) continue;
    if (!canEnter(state, realmId, a.tile)) {
      a.tile = capital.seatTile;
      a.lastTile = capital.seatTile;
      a.path = [];
    }
  }
}

export function applyPeace(state: GameState, war: War, proposerId: string, terms: 'white' | 'cede'): void {
  const target = enemyOf(war, proposerId);
  const ceded: string[] = [];
  const goal = goalFor(war, proposerId);
  const claimed = new Set(claimedOccupied(state, target, proposerId).map((p) => p.id));
  const takesLand = terms === 'cede' && (goal === 'border_conquest' || goal === 'reconquest');
  let extra = '';
  if (terms === 'cede' && goal === 'tribute') {
    const t = state.realms[target];
    const gold = Math.min(t.resources.gold, 150 + 40 * ownedProvinces(state, target).length);
    t.resources.gold -= gold;
    state.realms[proposerId].resources.gold += gold;
    extra = ` und zahlte ${gold} Gold Tribut`;
  }
  if (terms === 'cede' && goal === 'trade_rights') {
    const t = state.realms[target];
    const gold = Math.min(t.resources.gold, 50);
    t.resources.gold -= gold;
    state.realms[proposerId].resources.gold += gold;
    delete state.wars[war.id];
    if (!treatyBetween(state, proposerId, target, 'trade')) signTreaty(state, proposerId, target, 'trade');
    extra = ' und gewährte Handelsrechte';
  }
  for (const p of Object.values(state.provinces).sort((a, b) => compareIds(a.id, b.id))) {
    if (takesLand && p.ownerId === target && p.controllerId === proposerId && (goal !== 'reconquest' || claimed.has(p.id))) {
      transferProvince(state, p.id, proposerId);
      ceded.push(p.name);
      continue;
    }
    if ((p.ownerId === target && p.controllerId === proposerId) || (p.ownerId === proposerId && p.controllerId === target)) {
      p.controllerId = p.ownerId;
    }
    if (p.siege && (p.siege.realmId === target || p.siege.realmId === proposerId)) p.siege = null;
  }
  delete state.wars[war.id];
  // Bündniskriege enden mit dem Hauptkrieg
  for (const w of Object.values(state.wars).sort((a, b) => compareIds(a.id, b.id))) {
    if (w.parentWarId !== war.id) continue;
    delete state.wars[w.id];
    getRelation(state, w.attackerId, w.defenderId).truceUntil = state.turn + W.truceMonths;
    for (const p of Object.values(state.provinces)) {
      if ((p.ownerId === w.attackerId && p.controllerId === w.defenderId) || (p.ownerId === w.defenderId && p.controllerId === w.attackerId)) p.controllerId = p.ownerId;
    }
    addChronicle(state, `Mit dem Frieden endete auch der Bündniskrieg zwischen ${state.realms[w.attackerId].name} und ${state.realms[w.defenderId].name}.`, [w.attackerId, w.defenderId]);
    sendArmiesHome(state, w.attackerId);
    sendArmiesHome(state, w.defenderId);
  }
  const rel = getRelation(state, war.attackerId, war.defenderId);
  rel.truceUntil = state.turn + W.truceMonths;
  rel.opinion += 20;
  state.statistics.peaceTreaties++;
  for (const r of [war.attackerId, war.defenderId]) { const rg = currentReign(state, r); if (rg) rg.peaces++; }
  const pa = state.realms[proposerId];
  const ta = state.realms[target];
  addChronicle(state, terms === 'cede' && (ceded.length || extra)
    ? `${ta.name} schloss Frieden mit ${pa.name}${ceded.length ? ` und trat ${ceded.join(', ')} ab` : ''}${extra}.`
    : `${pa.name} und ${ta.name} schlossen Frieden ohne Bedingungen.`, [proposerId, target]);
  addNotice(state, proposerId, `Frieden mit ${ta.name} geschlossen.`, 'war');
  addNotice(state, target, `Frieden mit ${pa.name} geschlossen.`, 'war');
  sendArmiesHome(state, proposerId);
  sendArmiesHome(state, target);
  checkElimination(state);
  allocateAll(state);
}

export function transferProvince(state: GameState, provinceId: string, newOwner: string): void {
  const p = state.provinces[provinceId];
  const old = p.ownerId;
  const gain = currentReign(state, newOwner);
  if (gain) gain.provincesGained++;
  const loss = old ? currentReign(state, old) : undefined;
  if (loss) loss.provincesLost++;
  if (old) p.claims[old] = state.turn + POLITICS.claimYears * 12;
  delete p.claims[newOwner];
  p.ownerId = newOwner;
  p.controllerId = newOwner;
  p.integration = Math.min(p.integration, 20);
  p.siege = null;
  for (const b of Object.values(state.buildings)) if (b.provinceId === provinceId) b.realmId = newOwner;
  if (old && state.realms[old]?.capitalProvinceId === provinceId) {
    const rest = ownedProvinces(state, old);
    if (rest.length) {
      state.realms[old].capitalProvinceId = rest.sort((a, b) => b.population - a.population || compareIds(a.id, b.id))[0].id;
      state.realms[old].legitimacy = Math.max(0, state.realms[old].legitimacy - 10);
    }
  }
}

export function checkElimination(state: GameState): void {
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive || ownedProvinces(state, realm.id).length > 0) continue;
    eliminate(state, realm);
  }
}

function eliminate(state: GameState, realm: Realm): void {
  realm.alive = false;
  realm.regentId = null;
  state.pendingEvents = state.pendingEvents.filter((e) => e.realmId !== realm.id);
  for (const c of Object.values(state.characters)) if (c.courtId === realm.id && c.id !== realm.rulerId) c.courtId = null;
  for (const a of Object.values(state.armies)) if (a.ownerId === realm.id) disbandArmy(state, a);
  for (const r of Object.values(state.recruitments)) {
    if (r.realmId === realm.id) { state.provinces[r.provinceId].drafted = Math.max(0, state.provinces[r.provinceId].drafted - r.count); delete state.recruitments[r.id]; }
  }
  for (const w of realmWars(state, realm.id)) delete state.wars[w.id];
  for (const t of Object.values(state.treaties)) if (t.a === realm.id || t.b === realm.id) delete state.treaties[t.id];
  for (const r of Object.values(state.realms)) if (r.chancellorTask === realm.id) r.chancellorTask = null;
  for (const p of Object.values(state.provinces)) delete p.claims[realm.id];
  for (const p of Object.values(state.provinces)) {
    if (p.controllerId === realm.id) p.controllerId = p.ownerId;
    if (p.siege?.realmId === realm.id) p.siege = null;
  }
  addChronicle(state, `Das Reich ${realm.name} ging unter.`, [realm.id]);
}

/** Monatliche Kriegsmüdigkeit. */
export function updateWeariness(state: GameState): void {
  for (const w of Object.values(state.wars)) {
    for (const r of [w.attackerId, w.defenderId]) {
      const occ = occupiedBy(state, r, enemyOf(w, r));
      w.weariness[r] = Math.min(100, (w.weariness[r] ?? 0) + W.wearinessPerMonth + occ * W.wearinessOccupied);
    }
  }
}

export function recordBattle(state: GameState, a: string | null, b: string | null, winner: string | null, lossA: number, lossB: number): void {
  if (!a || !b) return;
  const war = Object.values(state.wars).find((w) => (w.attackerId === a && w.defenderId === b) || (w.attackerId === b && w.defenderId === a));
  if (!war) return;
  war.losses[a] = (war.losses[a] ?? 0) + lossA;
  war.losses[b] = (war.losses[b] ?? 0) + lossB;
  war.weariness[a] = Math.min(100, (war.weariness[a] ?? 0) + lossA * W.wearinessPerLoss);
  war.weariness[b] = Math.min(100, (war.weariness[b] ?? 0) + lossB * W.wearinessPerLoss);
  if (winner) war.battlesWon[winner] = (war.battlesWon[winner] ?? 0) + 1;
}

export function hostileOnTile(state: GameState, realmId: string, tile: number): boolean {
  return armiesOnTile(state, tile).some((x) => x.ownerId !== realmId && realmWars(state, realmId).some((w) => enemyOf(w, realmId) === x.ownerId));
}
