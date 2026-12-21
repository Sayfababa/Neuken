// Rundenphasen 12/13: Alterung, Gesundheit, Geburten, Tod, Erziehung, Erinnerungen, Ambitionen, Erbfolge.
import { rand } from '../core/rng';
import { addChronicle, addNotice, compareIds, monthOf } from '../core/queries';
import type { Character, GameState, Realm } from '../core/types';
import { AMBITIONS, ambitionById } from '../data/ambitions';
import { LIFE } from '../data/dynasty';
import { COUNCIL_ORDER, POLITICS, roleTitle } from '../data/politics';
import { councilEffects } from '../politics/council';
import { addCharacter, addMemory, addNoble, finishEducation, pickName, randomTraits } from './create';
import { ageOf, childrenOf, effectiveSkill, governing, isAdult, isRulerSomewhere, traitSum } from './family';
import { handleRulerDeath, updateRegency } from './succession';

export function annualMortality(age: number): number {
  if (age < 5) return LIFE.infant;
  if (age < 16) return LIFE.child;
  return Math.min(LIFE.maxAnnual, LIFE.adultBase * Math.pow(2, (age - 20) / LIFE.doubling));
}

function monthlyDeathChance(state: GameState, c: Character): number {
  const court = c.courtId ? state.realms[c.courtId] : null;
  const q = annualMortality(ageOf(state, c)) * (1.5 - c.health / 200) * (court?.alive ? councilEffects.mortality(state, court) : 1);
  return 1 - Math.pow(1 - Math.min(0.95, q), 1 / 12);
}

export function killCharacter(state: GameState, c: Character, cause: string): void {
  c.alive = false;
  c.deathTurn = state.turn;
  c.deathCause = cause;
  c.ambition = null;
  const sp = c.spouseId ? state.characters[c.spouseId] : null;
  if (sp?.alive) sp.spouseId = null; // verwitwet; der Verstorbene behält den Verweis für den Stammbaum
  for (const k of childrenOf(state, c)) if (k.alive && ageOf(state, k) < 25) addMemory(state, k, 'parent_died', c.id, c.id, 15, 0.2, ['trauer']);
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    for (const role of COUNCIL_ORDER) {
      if (realm.council?.[role] !== c.id) continue;
      realm.council[role] = null;
      if (realm.isPlayer && realm.alive) addNotice(state, realm.id, `${c.firstName}, ${c.gender === 'female' ? 'Eure' : 'Euer'} ${roleTitle(role, c.gender)}, ist gestorben (${cause}). Das Amt ist frei.`, 'warning');
    }
  }
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive) continue;
    if (realm.rulerId === c.id) handleRulerDeath(state, realm, c);
    else if (realm.regentId === c.id) { realm.regentId = null; updateRegency(state, realm); }
    else if (c.courtId === realm.id && state.dynasties[c.dynastyId] && state.dynasties[c.dynastyId].id === state.characters[realm.rulerId].dynastyId) {
      addNotice(state, realm.id, `${c.firstName} aus dem Herrscherhaus ist gestorben (${cause}).`, 'dynasty');
    }
  }
}

function childDynasty(state: GameState, father: Character, mother: Character): string {
  const court = mother.courtId ? state.realms[mother.courtId] : null;
  const rulingDyn = court ? state.characters[court.rulerId]?.dynastyId : null;
  if (rulingDyn && mother.dynastyId === rulingDyn && father.dynastyId !== rulingDyn) return mother.dynastyId;
  return father.dynastyId;
}

function births(state: GameState): void {
  const mothers = Object.values(state.characters)
    .filter((c) => c.alive && c.gender === 'female' && c.spouseId && isAdult(state, c) && ageOf(state, c) <= LIFE.maxMotherAge)
    .sort((a, b) => compareIds(a.id, b.id));
  for (const mother of mothers) {
    const father = state.characters[mother.spouseId!];
    if (!father?.alive || father.courtId !== mother.courtId) continue;
    let chance = LIFE.birthChancePerMonth * (1 + traitSum(mother, 'fertility'));
    if (mother.childIds.length >= 4) chance *= LIFE.manyChildrenFactor;
    if (rand(state.rng, 'characters') >= chance) continue;
    const gender = rand(state.rng, 'characters') < 0.5 ? 'male' : 'female';
    const child = addCharacter(state, {
      firstName: pickName(state, gender, childrenOf(state, mother).map((k) => k.firstName)), dynastyId: childDynasty(state, father, mother),
      gender, courtId: mother.courtId, birthTurn: state.turn, fatherId: father.id, motherId: mother.id,
      skills: { diplomacy: 0, administration: 0, military: 0, learning: 0 }, traits: randomTraits(state, 2, [...father.traits, ...mother.traits]),
    });
    if (mother.courtId) {
      const realm = state.realms[mother.courtId];
      if (realm && state.characters[realm.rulerId]?.dynastyId === child.dynastyId) {
        addNotice(state, realm.id, `${mother.firstName} gebar ${gender === 'female' ? 'eine Tochter' : 'einen Sohn'}: ${child.firstName}.`, 'dynasty');
        addChronicle(state, `${child.firstName} wurde als Kind von ${father.firstName} und ${mother.firstName} geboren.`, [realm.id]);
      }
    }
    if (rand(state.rng, 'characters') < LIFE.childbirthDeath) killCharacter(state, mother, 'im Kindbett');
  }
}

function deaths(state: GameState): void {
  for (const c of Object.values(state.characters).sort((a, b) => compareIds(a.id, b.id))) {
    if (!c.alive) continue;
    if (rand(state.rng, 'characters') < monthlyDeathChance(state, c)) {
      const age = ageOf(state, c);
      killCharacter(state, c, age < 16 ? 'Krankheit im Kindesalter' : age >= 55 ? 'Altersschwäche' : 'Krankheit');
    }
  }
}

function tutorLearning(state: GameState, c: Character): number {
  const realm = c.courtId ? state.realms[c.courtId] : null;
  const parentBest = [c.fatherId, c.motherId].map((p) => (p ? state.characters[p] : null)).filter((p) => p?.alive)
    .reduce((m, p) => Math.max(m, effectiveSkill(p!, 'learning')), 0);
  return Math.max(parentBest, realm ? effectiveSkill(governing(state, realm), 'learning') : 0);
}

function yearly(state: GameState): void {
  for (const c of Object.values(state.characters)) {
    if (!c.alive) continue;
    const age = ageOf(state, c);
    c.health = Math.round(Math.max(5, Math.min(100, 100 - Math.max(0, age - LIFE.healthStartDecline) * LIFE.healthPerYear)));
    c.memories = c.memories
      .map((m) => ({ ...m, intensity: Math.round(m.intensity * (1 - m.decayRate)) }))
      .filter((m) => Math.abs(m.intensity) >= 2);
  }
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive) continue;
    const g = governing(state, realm);
    realm.prestige += traitSum(g, 'prestigeYear');
    realm.legitimacy = Math.min(LIFE.legitimacyCap, realm.legitimacy + traitSum(g, 'legitimacyYear') + 1 + councilEffects.legitimacyYear(state, realm));
    const nobles = Object.values(state.characters).filter((c) => c.alive && c.courtId === realm.id && isAdult(state, c) && state.dynasties[c.dynastyId]?.minor && !isRulerSomewhere(state, c.id)).length;
    if (nobles < POLITICS.courtNobles) addNoble(state, realm.id, nobles % 2 ? 'female' : 'male');
    // Hofadel ergänzen: mindestens je ein unverheirateter Erwachsener jedes Geschlechts
    for (const gender of ['male', 'female'] as const) {
      const pool = Object.values(state.characters).filter((c) => c.alive && c.courtId === realm.id && c.gender === gender && !c.spouseId
        && isAdult(state, c) && state.dynasties[c.dynastyId]?.minor && !isRulerSomewhere(state, c.id));
      if (pool.length < LIFE.noblePool / 2) addNoble(state, realm.id, gender);
    }
  }
  pruneCharacters(state);
}

/** Verstorbene Hofadlige ohne Ehe und Kinder werden entfernt (begrenztes Speicherwachstum, Kap. 67). */
function pruneCharacters(state: GameState): void {
  const remove = new Set<string>();
  const referenced = new Set<string>();
  for (const c of Object.values(state.characters)) if (c.spouseId) referenced.add(c.spouseId);
  for (const r of Object.values(state.realms)) for (const id of Object.values(r.council ?? {})) if (id) referenced.add(id);
  for (const c of Object.values(state.characters)) {
    if (referenced.has(c.id)) continue;
    if (c.alive || c.spouseId || c.childIds.length || c.reigns.length || c.fatherId || c.motherId) continue;
    if (!state.dynasties[c.dynastyId]?.minor) continue;
    if (Object.values(state.realms).some((r) => r.rulerId === c.id || r.regentId === c.id)) continue;
    remove.add(c.id);
  }
  if (!remove.size) return;
  for (const id of remove) {
    const dyn = state.characters[id].dynastyId;
    delete state.characters[id];
    if (!Object.values(state.characters).some((c) => c.dynastyId === dyn)) delete state.dynasties[dyn];
  }
  for (const c of Object.values(state.characters)) c.memories = c.memories.filter((m) => !remove.has(m.actorId) && !remove.has(m.targetId));
}

export function comingOfAge(state: GameState): void {
  for (const c of Object.values(state.characters).sort((a, b) => compareIds(a.id, b.id))) {
    if (!c.alive || state.turn - c.birthTurn !== LIFE.adultAge * 12) continue;
    finishEducation(state, c, tutorLearning(state, c));
    if (c.courtId) {
      const realm = state.realms[c.courtId];
      if (realm && state.characters[realm.rulerId]?.dynastyId === c.dynastyId) {
        addMemory(state, c, 'educated', realm.rulerId, realm.rulerId, 10, 0.15);
        addNotice(state, realm.id, `${c.firstName} ist volljährig geworden.`, 'dynasty');
      }
    }
  }
}

/** Ambitionen: Fortschritt prüfen, Erfüllung belohnen. */
export function ambitionProgress(state: GameState, realm: Realm): { current: number; target: number } | null {
  const ruler = state.characters[realm.rulerId];
  const def = ruler.ambition ? ambitionById(ruler.ambition.id) : undefined;
  return def ? def.progress(state, realm, ruler, ruler.ambition!.base) : null;
}

/** Startet eine Ambition (Fortschritt relativ zum aktuellen Stand). */
export function startAmbition(state: GameState, realm: Realm, id: string): void {
  const ruler = state.characters[realm.rulerId];
  const def = ambitionById(id)!;
  ruler.ambition = { id, startTurn: state.turn, base: def.base(state, realm, ruler) };
}

function ambitions(state: GameState): void {
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive) continue;
    const ruler = state.characters[realm.rulerId];
    if (!realm.isPlayer && !ruler.ambition && isAdult(state, ruler)) {
      const next = suggestedAmbitions(state, realm)[0];
      if (next) startAmbition(state, realm, next);
    }
    const p = ambitionProgress(state, realm);
    if (!p || p.current < p.target) continue;
    const def = ambitionById(ruler.ambition!.id)!;
    realm.prestige += def.prestige;
    realm.legitimacy = Math.min(LIFE.legitimacyCap, realm.legitimacy + def.legitimacy);
    ruler.reigns.find((r) => r.realmId === realm.id && r.endTurn === null)?.ambitionsDone.push(def.id);
    ruler.ambition = null;
    addChronicle(state, `${ruler.firstName} von ${realm.name} erfüllte die Ambition „${def.name}“.`, [realm.id]);
    addNotice(state, realm.id, `Ambition erfüllt: ${def.name} (+${def.prestige} Prestige, +${def.legitimacy} Legitimität).`, 'dynasty');
  }
}

/** Vorschlag für Ambitionen eines Herrschers (nach Persönlichkeit gewichtet; erste drei = Angebot). */
export function suggestedAmbitions(state: GameState, realm: Realm): string[] {
  const ruler = state.characters[realm.rulerId];
  const done = new Set(ruler.reigns.flatMap((r) => r.ambitionsDone));
  return AMBITIONS.filter((a) => !done.has(a.id))
    .map((a) => ({ id: a.id, w: 1 + ruler.traits.reduce((s, t) => s + (a.traits[t] ?? 0), 0) }))
    .sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : 1))
    .map((x) => x.id);
}

/** Phase 12/13 je Monat. */
export function characterPhase(state: GameState): void {
  if (monthOf(state.turn) === 0) yearly(state);
  births(state);
  deaths(state);
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) if (realm.alive) updateRegency(state, realm);
  ambitions(state);
}
