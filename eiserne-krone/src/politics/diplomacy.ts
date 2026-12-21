// Verträge und Beziehungen (Kap. 47/48): nachvollziehbare Bewertung, dieselben Regeln für Spieler und KI.
import { addMemory } from '../characters/create';
import { marriageTie } from '../characters/marriage';
import {
  addChronicle, addNotice, armySize, atWar, compareIds, getRelation, newId, ownedProvinces, realmArmies, realmsBorder, realmWars,
} from '../core/queries';
import type { GameState, Treaty, TreatyType } from '../core/types';
import { POLITICS, TREATIES } from '../data/politics';
import { councilEffects } from './council';

export function treatiesOf(state: GameState, realmId: string): Treaty[] {
  return Object.values(state.treaties).filter((t) => t.a === realmId || t.b === realmId).sort((x, y) => compareIds(x.id, y.id));
}

export function treatyBetween(state: GameState, a: string, b: string, type: TreatyType): Treaty | undefined {
  return Object.values(state.treaties).find((t) => t.type === type && ((t.a === a && t.b === b) || (t.a === b && t.b === a)));
}

export function partnerOf(t: Treaty, realmId: string): string {
  return t.a === realmId ? t.b : t.a;
}

export function allies(state: GameState, realmId: string): string[] {
  return treatiesOf(state, realmId).filter((t) => t.type === 'alliance').map((t) => partnerOf(t, realmId)).sort(compareIds);
}

export function strength(state: GameState, realmId: string): number {
  return realmArmies(state, realmId).reduce((n, a) => n + armySize(a), 0) + ownedProvinces(state, realmId).length * 10;
}

export interface TreatyEvaluation { accept: boolean; score: number; needed: number; reasons: string[] }

/** Bewertung eines Vertragsangebots aus Sicht des Empfängers. */
export function evaluateTreaty(state: GameState, proposerId: string, targetId: string, type: TreatyType): TreatyEvaluation {
  const def = TREATIES[type];
  const target = state.realms[targetId];
  const reasons: string[] = [];
  const add = (v: number, text: string) => { if (v) reasons.push(`${text}: ${v > 0 ? '+' : ''}${Math.round(v)}`); return v; };
  let score = add(getRelation(state, proposerId, targetId).opinion, 'Beziehung');
  score += add(councilEffects.diplomacy(state, state.realms[proposerId]), 'Kanzler des Anbietenden');
  if (marriageTie(state, proposerId, targetId)) score += add(15, 'Heiratsbande');
  const p = target.personality;
  const persona: Record<TreatyType, Partial<Record<typeof p, number>>> = {
    non_aggression: { defender: 10, diplomat: 10, conqueror: -10 },
    trade: { merchant: 20, diplomat: 5, conqueror: -5 },
    access: { diplomat: 5, defender: -10 },
    alliance: { diplomat: 10, defender: 5, conqueror: -5 },
  };
  score += add(persona[type][p] ?? 0, 'Haltung des Herrschers');
  const ratio = strength(state, proposerId) / Math.max(1, strength(state, targetId));
  if (type === 'non_aggression' && ratio > 1.3) score += add(15, 'Furcht vor dem stärkeren Nachbarn');
  if (type === 'alliance') {
    const common = realmWars(state, proposerId).some((w) => [w.attackerId, w.defenderId].some((r) => r !== proposerId && atWar(state, targetId, r)));
    if (common) score += add(20, 'Gemeinsamer Feind');
    if (ratio < 0.5) score += add(-15, 'Der Anbietende ist schwach');
    if (realmWars(state, proposerId).length) score += add(-10, 'Der Anbietende führt Krieg');
    const own = allies(state, targetId).length;
    if (own) score += add(-15 * own, 'Hat bereits Verbündete');
  }
  if (type === 'trade' && !realmsBorder(state, proposerId, targetId)) score += add(-5, 'Keine gemeinsame Grenze');
  reasons.push(`Benötigt: ${def.threshold}`);
  return { accept: score >= def.threshold, score, needed: def.threshold, reasons };
}

export function treatyBlocker(state: GameState, proposerId: string, targetId: string, type: TreatyType): string | null {
  const t = state.realms[targetId];
  if (!t || !t.alive || targetId === proposerId) return 'Ungültiges Reich.';
  if (!TREATIES[type]) return 'Unbekannter Vertrag.';
  if (atWar(state, proposerId, targetId)) return 'Ihr befindet euch im Krieg.';
  if (treatyBetween(state, proposerId, targetId, type)) return 'Dieser Vertrag besteht bereits.';
  if (state.turn - (state.aiMemory[`${proposerId}|treaty:${targetId}:${type}`] ?? -999) < 6) return 'Erst kürzlich abgelehnt – frühestens in einigen Monaten erneut.';
  return null;
}

export function signTreaty(state: GameState, a: string, b: string, type: TreatyType): Treaty {
  const def = TREATIES[type];
  const t: Treaty = { id: newId(state, 't'), type, a, b, startTurn: state.turn, endTurn: def.months ? state.turn + def.months : null };
  state.treaties[t.id] = t;
  getRelation(state, a, b).opinion = Math.min(100, getRelation(state, a, b).opinion + def.signOpinion);
  addChronicle(state, `${state.realms[a].name} und ${state.realms[b].name} schlossen einen ${def.name}.`, [a, b]);
  addNotice(state, a, `${def.name} mit ${state.realms[b].name} geschlossen.`, 'info');
  addNotice(state, b, `${def.name} mit ${state.realms[a].name} geschlossen.`, 'info');
  return t;
}

/** Kündigung: Pakt und Bündnis zu brechen kostet Ansehen und Vertrauen. */
export function cancelTreaty(state: GameState, t: Treaty, by: string): void {
  delete state.treaties[t.id];
  const other = partnerOf(t, by);
  if (t.type === 'alliance' || t.type === 'non_aggression') {
    const rel = getRelation(state, by, other);
    rel.opinion = Math.max(-100, rel.opinion + POLITICS.breakOpinion);
    state.realms[by].prestige = Math.max(0, state.realms[by].prestige - POLITICS.breakPrestige);
    const ruler = state.characters[state.realms[other].rulerId];
    if (ruler) addMemory(state, ruler, 'treaty_broken', state.realms[by].rulerId, state.realms[by].rulerId, -30, 0.08, ['vertrag']);
  }
  addChronicle(state, `${state.realms[by].name} kündigte den ${TREATIES[t.type].name} mit ${state.realms[other].name}.`, [by, other]);
  addNotice(state, other, `${state.realms[by].name} hat den ${TREATIES[t.type].name} gekündigt.`, 'warning');
}

export function giftBlocker(state: GameState, from: string, to: string): string | null {
  if (!state.realms[to]?.alive || from === to) return 'Ungültiges Reich.';
  if (atWar(state, from, to)) return 'Im Krieg nimmt man keine Geschenke an.';
  if (state.realms[from].resources.gold < POLITICS.giftGold) return `Ein Geschenk kostet ${POLITICS.giftGold} Gold.`;
  return null;
}

export function sendGift(state: GameState, from: string, to: string): number {
  state.realms[from].resources.gold -= POLITICS.giftGold;
  const key = `${from}|gift:${to}`;
  const recent = state.turn - (state.aiMemory[key] ?? -999) < POLITICS.giftCooldown;
  state.aiMemory[key] = state.turn;
  const gain = Math.round((POLITICS.giftOpinion + Math.max(0, councilEffects.diplomacy(state, state.realms[from]))) / (recent ? 2 : 1));
  const rel = getRelation(state, from, to);
  rel.opinion = Math.min(100, rel.opinion + gain);
  addNotice(state, to, `${state.realms[from].name} sandte ein Geschenk.`, 'info');
  return gain;
}

/** Monatliches Handelsgold eines Reiches aus allen Handelsverträgen. */
export function tradeIncome(state: GameState, realmId: string): number {
  let g = 0;
  for (const t of treatiesOf(state, realmId)) {
    if (t.type !== 'trade') continue;
    const partner = partnerOf(t, realmId);
    if (!atWar(state, realmId, partner)) g += POLITICS.tradeIncomeBase + ownedProvinces(state, partner).length;
  }
  return g;
}

/** Bündnisverteidigung: Verbündete des Angegriffenen erklären dem Angreifer den Krieg (gleiche Regeln). */
export function alliesToJoin(state: GameState, attackerId: string, defenderId: string): string[] {
  return allies(state, defenderId).filter((a) => a !== attackerId && state.realms[a].alive && !atWar(state, a, attackerId)
    && !treatyBetween(state, a, attackerId, 'alliance'));
}

/** Phase 14: Meinungen nähern sich ihrem Grundwert, Kanzler pflegt Beziehungen, Verträge laufen ab. */
export function diplomacyPhase(state: GameState): void {
  const ids = Object.keys(state.realms).filter((r) => state.realms[r].alive).sort(compareIds);
  for (const a of ids) for (const b of ids) {
    if (a >= b) continue;
    const rel = getRelation(state, a, b);
    let base = 0;
    if (treatyBetween(state, a, b, 'alliance')) base += 25;
    if (treatyBetween(state, a, b, 'trade')) base += 10;
    if (marriageTie(state, a, b)) base += 10;
    if (atWar(state, a, b)) base -= 50;
    const d = Math.sign(base - rel.opinion) * Math.min(POLITICS.opinionDriftPerMonth, Math.abs(base - rel.opinion));
    rel.opinion = Math.round(rel.opinion + d);
  }
  for (const id of ids) {
    const r = state.realms[id];
    const target = r.chancellorTask;
    if (!target) continue;
    if (!state.realms[target]?.alive || target === id) { r.chancellorTask = null; continue; }
    const skill = r.council.chancellor ? (state.characters[r.council.chancellor]?.alive ? 1 : 0) : 0;
    if (!skill) continue;
    const rel = getRelation(state, id, target);
    const gain = councilEffects.diplomacy(state, r) >= 5 ? 3 : 2;
    rel.opinion = Math.min(100, rel.opinion + gain);
  }
  for (const t of Object.values(state.treaties).sort((x, y) => compareIds(x.id, y.id))) {
    if (!state.realms[t.a]?.alive || !state.realms[t.b]?.alive) { delete state.treaties[t.id]; continue; }
    if (t.endTurn !== null && state.turn >= t.endTurn) {
      delete state.treaties[t.id];
      addNotice(state, t.a, `Der ${TREATIES[t.type].name} mit ${state.realms[t.b].name} ist ausgelaufen.`, 'info');
      addNotice(state, t.b, `Der ${TREATIES[t.type].name} mit ${state.realms[t.a].name} ist ausgelaufen.`, 'info');
    }
  }
}
