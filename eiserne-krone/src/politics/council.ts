// Königlicher Rat (Kap. 45): echte Charaktere in sechs Ämtern mit messbarer Wirkung.
import { addMemory } from '../characters/create';
import { effectiveSkill, isAdult, isRulerSomewhere, opinionOf } from '../characters/family';
import { compareIds } from '../core/queries';
import type { Character, CouncilRole, GameState, Realm } from '../core/types';
import { COUNCIL, COUNCIL_ORDER, POLITICS } from '../data/politics';

export function emptyCouncil(): Record<CouncilRole, string | null> {
  return { chancellor: null, marshal: null, steward: null, spymaster: null, chaplain: null, physician: null };
}

export function councillor(state: GameState, realm: Realm, role: CouncilRole): Character | null {
  const id = realm.council?.[role];
  const c = id ? state.characters[id] : undefined;
  return c && c.alive ? c : null;
}

/** Wirksame Fähigkeit eines Amtes (0 bei leerem Sitz; illoyale Räte wirken nur halb). */
export function councilSkill(state: GameState, realm: Realm, role: CouncilRole): number {
  const c = councillor(state, realm, role);
  if (!c) return 0;
  const v = effectiveSkill(c, COUNCIL[role].skill);
  return opinionOf(c, realm.rulerId) <= POLITICS.disloyalOpinion ? Math.floor(v / 2) : v;
}

const over5 = (v: number) => Math.max(0, v - 5);

export const councilEffects = {
  tax: (s: GameState, r: Realm) => Math.min(0.1, over5(councilSkill(s, r, 'steward')) * 0.01),
  command: (s: GameState, r: Realm) => Math.min(0.1, over5(councilSkill(s, r, 'marshal')) * 0.01),
  stability: (s: GameState, r: Realm) => over5(councilSkill(s, r, 'chaplain')) * 0.3,
  legitimacyYear: (s: GameState, r: Realm) => (councilSkill(s, r, 'chaplain') >= 10 ? 1 : 0),
  mortality: (s: GameState, r: Realm) => 1 - Math.min(0.3, councilSkill(s, r, 'physician') * 0.02),
  vision: (s: GameState, r: Realm) => (councilSkill(s, r, 'spymaster') >= 8 ? 1 : 0),
  /** Bonus bei Verhandlungen (Frieden, Verträge, Heirat) aus Sicht des Anbietenden. */
  diplomacy: (s: GameState, r: Realm) => (councillor(s, r, 'chancellor') ? councilSkill(s, r, 'chancellor') - 5 : -3),
};

/** Wer darf in den Rat? Erwachsene am eigenen Hof, nicht der Herrscher, nicht schon in einem anderen Amt. */
export function councilBlocker(state: GameState, realm: Realm, role: CouncilRole, c: Character | undefined): string | null {
  if (!c || !c.alive) return 'Unbekannte oder verstorbene Person.';
  if (c.courtId !== realm.id) return 'Nur Personen an Eurem Hof.';
  if (!isAdult(state, c)) return 'Nur Erwachsene können ein Amt bekleiden.';
  if (isRulerSomewhere(state, c.id)) return 'Ein Herrscher kann kein Ratsamt übernehmen.';
  if (COUNCIL_ORDER.some((r) => r !== role && realm.council[r] === c.id)) return 'Bekleidet bereits ein anderes Amt.';
  if (realm.council[role] === c.id) return 'Hat dieses Amt bereits inne.';
  return null;
}

export function councilCandidates(state: GameState, realm: Realm, role: CouncilRole): Character[] {
  return Object.values(state.characters)
    .filter((c) => !councilBlocker(state, realm, role, c) || realm.council[role] === c.id)
    .sort((a, b) => effectiveSkill(b, COUNCIL[role].skill) - effectiveSkill(a, COUNCIL[role].skill) || compareIds(a.id, b.id));
}

export function appoint(state: GameState, realm: Realm, role: CouncilRole, characterId: string | null): void {
  const old = councillor(state, realm, role);
  if (old && old.id !== characterId) addMemory(state, old, 'title_revoked', realm.rulerId, realm.rulerId, POLITICS.dismissMemory, 0.15);
  realm.council[role] = characterId;
  if (characterId) addMemory(state, state.characters[characterId], 'title_granted', realm.rulerId, realm.rulerId, POLITICS.appointMemory, 0.1);
}

/** Leere Sitze mit den fähigsten Kandidaten besetzen (Spielstart, KI, Migration). */
export function fillCouncil(state: GameState, realm: Realm): void {
  for (const role of COUNCIL_ORDER) {
    if (councillor(state, realm, role)) continue;
    realm.council[role] = null;
    const best = councilCandidates(state, realm, role)[0];
    if (best) appoint(state, realm, role, best.id);
  }
}

/** Monatliche Pflege: verstorbene oder fortgezogene Räte verlieren ihr Amt. */
export function councilUpkeep(state: GameState): string[] {
  const vacated: string[] = [];
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive) continue;
    for (const role of COUNCIL_ORDER) {
      const id = realm.council[role];
      if (!id) continue;
      const c = state.characters[id];
      if (!c || !c.alive || c.courtId !== realm.id || isRulerSomewhere(state, id)) {
        realm.council[role] = null;
        if (realm.isPlayer) vacated.push(`Das Amt des ${COUNCIL[role].gen} ist frei geworden${c ? ` (${c.firstName})` : ''}.`);
      }
    }
  }
  return vacated;
}
