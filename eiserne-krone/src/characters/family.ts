// Lesende Hilfen für Charaktere: Alter, Verwandtschaft, Merkmalswirkungen, Meinungen, regierender Charakter.
import { compareIds } from '../core/queries';
import type { Character, GameState, Realm, SkillId, TraitId } from '../core/types';
import { LIFE } from '../data/dynasty';
import { TRAITS, type TraitDef } from '../data/traits';

export function ageOf(state: GameState, c: Character): number {
  const end = c.alive ? state.turn : (c.deathTurn ?? state.turn);
  return Math.floor((end - c.birthTurn) / 12);
}

export function isAdult(state: GameState, c: Character): boolean {
  return state.turn - c.birthTurn >= LIFE.adultAge * 12;
}

export function birthYearOf(c: Character): number {
  return 1080 + Math.floor(c.birthTurn / 12);
}

/** Wer tatsächlich regiert: bei minderjährigen Herrschern der Regent. */
export function governing(state: GameState, realm: Realm): Character {
  return state.characters[realm.regentId ?? realm.rulerId];
}

export function traitSum(c: Character, key: keyof TraitDef): number {
  let s = 0;
  for (const t of c.traits) { const v = TRAITS[t][key]; if (typeof v === 'number') s += v; }
  return s;
}

export function effectiveSkill(c: Character, skill: SkillId): number {
  let v = c.skills[skill];
  for (const t of c.traits) v += TRAITS[t].skill?.[skill] ?? 0;
  return Math.max(0, Math.min(20, v));
}

export function hasTrait(c: Character, t: TraitId): boolean {
  return c.traits.includes(t);
}

export function siblingsOf(state: GameState, c: Character): Character[] {
  const ids = new Set<string>();
  for (const pid of [c.fatherId, c.motherId]) {
    const p = pid ? state.characters[pid] : undefined;
    if (p) for (const k of p.childIds) if (k !== c.id) ids.add(k);
  }
  return [...ids].map((id) => state.characters[id]).filter(Boolean).sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
}

export function childrenOf(state: GameState, c: Character): Character[] {
  return c.childIds.map((id) => state.characters[id]).filter(Boolean).sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
}

export function ancestors(state: GameState, c: Character, depth = 6): Set<string> {
  const out = new Set<string>();
  const walk = (x: Character | undefined, d: number) => {
    if (!x || d === 0) return;
    for (const pid of [x.fatherId, x.motherId]) {
      if (pid && !out.has(pid)) { out.add(pid); walk(state.characters[pid], d - 1); }
    }
  };
  walk(c, depth);
  return out;
}

/** Nahe Verwandte (Eltern, Kinder, Geschwister, Großeltern, Enkel, Onkel/Tanten, Neffen/Nichten, Cousins). */
export function closeKin(state: GameState, a: Character, b: Character): boolean {
  if (a.id === b.id) return true;
  const ancA = ancestors(state, a, 2);
  const ancB = ancestors(state, b, 2);
  if (ancA.has(b.id) || ancB.has(a.id)) return true;
  for (const x of ancA) if (ancB.has(x)) return true;
  return false;
}

/** Meinung von a über b: Summe der Erinnerungen von a über b (−100 … +100). */
export function opinionOf(a: Character, bId: string): number {
  let s = 0;
  for (const m of a.memories) if (m.targetId === bId) s += m.intensity;
  return Math.max(-100, Math.min(100, Math.round(s)));
}

export function dynastyMembers(state: GameState, dynastyId: string, aliveOnly = true): Character[] {
  return Object.values(state.characters)
    .filter((c) => c.dynastyId === dynastyId && (!aliveOnly || c.alive))
    .sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
}

export function isRulerSomewhere(state: GameState, id: string): string | null {
  for (const r of Object.values(state.realms)) if (r.alive && r.rulerId === id) return r.id;
  return null;
}

export function titleFor(c: Character, ruler: boolean): string {
  if (ruler) return c.gender === 'female' ? 'Königin' : 'König';
  return c.gender === 'female' ? 'Prinzessin' : 'Prinz';
}

export function displayName(state: GameState, c: Character): string {
  return `${c.firstName}${c.epithet ? ` ${c.epithet}` : ''} ${state.dynasties[c.dynastyId]?.name ? `(${state.dynasties[c.dynastyId].name})` : ''}`.trim();
}
