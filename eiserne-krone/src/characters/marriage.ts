// Heiraten (Kap. 37): Kandidaten, Prüfung, Bewertung durch fremde Höfe, Durchführung.
import { atWar, compareIds, getRelation } from '../core/queries';
import type { Character, GameState } from '../core/types';
import { LIFE } from '../data/dynasty';
import { addMemory, marry } from './create';
import { closeKin, effectiveSkill, governing, isAdult, isRulerSomewhere } from './family';

/** Wen darf ein Reich verheiraten? Lebende, erwachsene, unverheiratete Mitglieder der Herrscherdynastie am eigenen Hof (inkl. Herrscher). */
export function marriageableMember(state: GameState, realmId: string, c: Character | undefined): string | null {
  const realm = state.realms[realmId];
  if (!c || !c.alive) return 'Unbekannte oder verstorbene Person.';
  if (c.dynastyId !== state.characters[realm.rulerId].dynastyId) return 'Nur Mitglieder des eigenen Herrscherhauses.';
  if (c.courtId !== realmId) return 'Die Person lebt nicht an Eurem Hof.';
  if (!isAdult(state, c)) return `Erst ab ${LIFE.adultAge} Jahren heiratsfähig.`;
  if (c.spouseId) return 'Bereits verheiratet.';
  return null;
}

export interface MarriageCheck { blocker: string | null; foreign: string | null; accept: boolean; reasons: string[] }

export function checkMarriage(state: GameState, realmId: string, memberId: string, spouseId: string): MarriageCheck {
  const member = state.characters[memberId];
  const spouse = state.characters[spouseId];
  const no = (blocker: string): MarriageCheck => ({ blocker, foreign: null, accept: false, reasons: [] });
  const b1 = marriageableMember(state, realmId, member);
  if (b1) return no(b1);
  if (!spouse || !spouse.alive) return no('Unbekannte oder verstorbene Person.');
  if (!isAdult(state, spouse)) return no('Die Person ist noch nicht volljährig.');
  if (spouse.spouseId) return no('Die Person ist bereits verheiratet.');
  if (spouse.gender === member.gender) return no('Eine Ehe wird zwischen Mann und Frau geschlossen.');
  if (closeKin(state, member, spouse)) return no('Zu nah verwandt.');
  if (!spouse.courtId) return no('Die Person lebt an keinem Hof.');
  if (isRulerSomewhere(state, member.id) && isRulerSomewhere(state, spouse.id)) return no('Zwei regierende Häupter können nicht heiraten.');
  if (state.realms[realmId].resources.gold < LIFE.marriageCost) return no(`Das Hochzeitsfest kostet ${LIFE.marriageCost} Gold.`);
  if (spouse.courtId === realmId) return { blocker: null, foreign: null, accept: true, reasons: ['Heirat am eigenen Hof'] };
  const other = state.realms[spouse.courtId];
  if (!other?.alive) return no('Dieses Reich existiert nicht mehr.');
  if (spouse.dynastyId !== state.characters[other.rulerId].dynastyId) return no('Am fremden Hof sind nur Mitglieder des Herrscherhauses Heiratskandidaten.');
  // Bewertung durch den fremden Hof (dieselbe Regel für Spieler und KI)
  const reasons: string[] = [];
  const rel = getRelation(state, realmId, other.id).opinion;
  const dipl = effectiveSkill(governing(state, state.realms[realmId]), 'diplomacy');
  let score = rel + (dipl - 5) * 2 + Math.min(10, state.realms[realmId].prestige / 5);
  reasons.push(`Beziehung der Reiche: ${rel >= 0 ? '+' : ''}${Math.round(rel)}`);
  reasons.push(`Diplomatie und Prestige: ${score - rel >= 0 ? '+' : ''}${Math.round(score - rel)}`);
  if (atWar(state, realmId, other.id)) { reasons.push('Die Reiche befinden sich im Krieg'); score -= 100; }
  if (isRulerSomewhere(state, member.id)) { reasons.push('Ehe mit einem regierenden Haupt: +15'); score += 15; }
  if (other.isPlayer) return { blocker: 'Heiratsangebote an Euren eigenen Hof entscheidet Ihr selbst.', foreign: other.id, accept: false, reasons };
  reasons.push('Annahme ab −5');
  return { blocker: null, foreign: other.id, accept: score >= -5, reasons };
}

/** Kandidaten für ein Mitglied: Hofadel des eigenen Hofes und Herrscherhäuser anderer Reiche. */
export function marriageCandidates(state: GameState, realmId: string, memberId: string): Character[] {
  const m = state.characters[memberId];
  return Object.values(state.characters)
    .filter((c) => c.alive && c.gender !== m.gender && !c.spouseId && isAdult(state, c) && c.courtId && c.id !== m.id)
    .filter((c) => {
      if (c.courtId === realmId) return c.dynastyId !== m.dynastyId;
      const o = state.realms[c.courtId!];
      return o?.alive && state.characters[o.rulerId].dynastyId === c.dynastyId;
    })
    .filter((c) => !closeKin(state, m, c))
    .sort((a, b) => (a.courtId === realmId ? 1 : 0) - (b.courtId === realmId ? 1 : 0) || compareIds(a.id, b.id));
}

/** Führt die Heirat aus (nach erfolgreicher Prüfung). */
export function performMarriage(state: GameState, realmId: string, memberId: string, spouseId: string, foreign: string | null): void {
  const realm = state.realms[realmId];
  const member = state.characters[memberId];
  const spouse = state.characters[spouseId];
  realm.resources.gold -= LIFE.marriageCost;
  marry(member, spouse);
  // Wohnort: wer nicht regiert, zieht an den Hof des Partners; sonst zieht der fremde Partner an den eigenen Hof.
  if (isRulerSomewhere(state, spouse.id)) member.courtId = spouse.courtId;
  else spouse.courtId = member.courtId;
  addMemory(state, member, 'married', spouse.id, spouse.id, 20, 0.05);
  addMemory(state, spouse, 'married', member.id, member.id, 20, 0.05);
  if (foreign) {
    getRelation(state, realmId, foreign).opinion += LIFE.foreignMarriageOpinion;
    realm.prestige += LIFE.foreignMarriagePrestige;
    const otherRuler = state.characters[state.realms[foreign].rulerId];
    addMemory(state, otherRuler, 'marriage_arranged', realm.rulerId, realm.rulerId, 15, 0.1, ['bündnis']);
  } else realm.prestige += LIFE.localMarriagePrestige;
}

/** Gibt es eine Heiratsverbindung zwischen zwei Reichen (lebende Ehepaare über beide Höfe/Dynastien)? */
export function marriageTie(state: GameState, a: string, b: string): boolean {
  const dynA = state.characters[state.realms[a].rulerId].dynastyId;
  const dynB = state.characters[state.realms[b].rulerId].dynastyId;
  return Object.values(state.characters).some((c) => c.alive && c.spouseId && c.dynastyId === dynA
    && state.characters[c.spouseId]?.alive && state.characters[c.spouseId].dynastyId === dynB);
}
