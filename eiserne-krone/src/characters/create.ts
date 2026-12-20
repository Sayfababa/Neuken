// Erzeugung von Charakteren: Startfamilien, Hofadel, Geburten, Erziehungsabschluss, Erinnerungen.
import { rand, randInt } from '../core/rng';
import { newId } from '../core/queries';
import type { Character, GameState, Memory, MemoryType, SkillId, TraitId } from '../core/types';
import { LIFE } from '../data/dynasty';
import { FEMALE_NAMES, MALE_NAMES, PLACE_PREFIX, PLACE_SUFFIX } from '../data/names';
import { TRAITS, TRAIT_IDS } from '../data/traits';
import { childrenOf } from './family';

const SKILLS: SkillId[] = ['diplomacy', 'administration', 'military', 'learning'];

export function randomTraits(state: GameState, count: number, inherited: TraitId[] = []): TraitId[] {
  const out: TraitId[] = [];
  for (const t of inherited) {
    if (out.length < count && TRAITS[t].inheritable && !out.includes(t) && !out.includes(TRAITS[t].opposite as TraitId)
      && rand(state.rng, 'characters') < 0.25) out.push(t);
  }
  for (let guard = 0; out.length < count && guard < 40; guard++) {
    const t = TRAIT_IDS[Math.floor(rand(state.rng, 'characters') * TRAIT_IDS.length)];
    if (!out.includes(t) && !out.includes(TRAITS[t].opposite as TraitId)) out.push(t);
  }
  return out;
}

export function randomSkills(state: GameState, min: number, max: number): Record<SkillId, number> {
  const s = {} as Record<SkillId, number>;
  for (const k of SKILLS) s[k] = randInt(state.rng, 'characters', min, max);
  return s;
}

export function pickName(state: GameState, gender: 'male' | 'female', avoid: string[]): string {
  const list = gender === 'female' ? FEMALE_NAMES : MALE_NAMES;
  for (let i = 0; i < 10; i++) {
    const n = list[Math.floor(rand(state.rng, 'characters') * list.length)];
    if (!avoid.includes(n)) return n;
  }
  return list[0];
}

export interface NewCharacter {
  firstName: string; dynastyId: string; gender: 'male' | 'female'; birthTurn: number; courtId: string | null;
  skills: Record<SkillId, number>; traits: TraitId[]; fatherId?: string | null; motherId?: string | null;
}

export function addCharacter(state: GameState, o: NewCharacter): Character {
  const c: Character = {
    id: newId(state, 'c'), firstName: o.firstName, dynastyId: o.dynastyId, gender: o.gender, birthTurn: o.birthTurn,
    deathTurn: null, deathCause: null, alive: true, fatherId: o.fatherId ?? null, motherId: o.motherId ?? null,
    spouseId: null, childIds: [], courtId: o.courtId, skills: o.skills, traits: o.traits, health: 100,
    education: null, ambition: null, memories: [], reigns: [], epithet: null,
  };
  state.characters[c.id] = c;
  for (const pid of [c.fatherId, c.motherId]) if (pid) state.characters[pid].childIds.push(c.id);
  return c;
}

export function addMemory(state: GameState, holder: Character, type: MemoryType, actorId: string, targetId: string, intensity: number, decayRate: number, tags: string[] = []): void {
  // Loyale vergeben eher, Eifersüchtige tragen nach: Faktor nur auf negative Erinnerungen
  const factor = holder.traits.reduce((f, t) => f * (intensity < 0 ? TRAITS[t].grudge ?? 1 : 1), 1);
  const m: Memory = { id: newId(state, 'm'), type, actorId, targetId, createdTurn: state.turn, intensity: Math.round(intensity * factor), decayRate, tags };
  holder.memories.push(m);
  if (holder.memories.length > LIFE.memoryCap) {
    holder.memories.sort((a, b) => Math.abs(b.intensity) - Math.abs(a.intensity) || a.createdTurn - b.createdTurn);
    holder.memories.length = LIFE.memoryCap;
  }
}

export function marry(a: Character, b: Character): void {
  a.spouseId = b.id;
  b.spouseId = a.id;
}

/** Neue Kleinadelsfamilie (Dynastie) für Hofadlige oder neue Herrscherhäuser. */
export function newMinorDynasty(state: GameState, founderId = ''): string {
  const id = newId(state, 'd');
  const name = `von ${PLACE_PREFIX[Math.floor(rand(state.rng, 'characters') * PLACE_PREFIX.length)]}${PLACE_SUFFIX[Math.floor(rand(state.rng, 'characters') * PLACE_SUFFIX.length)]}`;
  state.dynasties[id] = { id, name, founderId, minor: true };
  return id;
}

export function addNoble(state: GameState, realmId: string, gender: 'male' | 'female'): Character {
  const dyn = newMinorDynasty(state);
  const c = addCharacter(state, {
    firstName: pickName(state, gender, []), dynastyId: dyn, gender, courtId: realmId,
    birthTurn: state.turn - randInt(state.rng, 'characters', 16, 30) * 12 - randInt(state.rng, 'characters', 0, 11),
    skills: randomSkills(state, 2, 9), traits: randomTraits(state, 2),
  });
  state.dynasties[dyn].founderId = c.id;
  return c;
}

/** Startfamilie eines Herrschers: Ehepartner (ab 20 Jahren) und dem Alter entsprechende Kinder. */
export function createStartFamily(state: GameState, ruler: Character, realmId: string): void {
  const age = Math.floor((state.turn - ruler.birthTurn) / 12);
  if (age < 20) return;
  const spouseGender = ruler.gender === 'male' ? 'female' : 'male';
  const spouseAge = Math.max(17, age + randInt(state.rng, 'characters', -6, 3));
  const sDyn = newMinorDynasty(state);
  const spouse = addCharacter(state, {
    firstName: pickName(state, spouseGender, [ruler.firstName]), dynastyId: sDyn, gender: spouseGender, courtId: realmId,
    birthTurn: state.turn - spouseAge * 12 - randInt(state.rng, 'characters', 0, 11), skills: randomSkills(state, 2, 9), traits: randomTraits(state, 2),
  });
  state.dynasties[sDyn].founderId = spouse.id;
  marry(ruler, spouse);
  const mother = ruler.gender === 'female' ? ruler : spouse;
  const father = ruler.gender === 'male' ? ruler : spouse;
  const motherAge = Math.floor((state.turn - mother.birthTurn) / 12);
  const fatherAge = Math.floor((state.turn - father.birthTurn) / 12);
  const years = Math.max(0, Math.min(motherAge, fatherAge, LIFE.maxMotherAge) - 19);
  const count = Math.min(4, Math.floor(years / 4) + (rand(state.rng, 'characters') < 0.5 ? 1 : 0));
  for (let i = 0; i < count; i++) {
    const childAge = Math.max(0, years - 1 - i * randInt(state.rng, 'characters', 2, 4));
    const gender = rand(state.rng, 'characters') < 0.5 ? 'male' : 'female';
    const child = addCharacter(state, {
      firstName: pickName(state, gender, childrenOf(state, father).map((c) => c.firstName).concat(ruler.firstName)),
      dynastyId: ruler.dynastyId, gender, courtId: realmId, fatherId: father.id, motherId: mother.id,
      birthTurn: state.turn - childAge * 12 - randInt(state.rng, 'characters', 0, 11),
      skills: { diplomacy: 0, administration: 0, military: 0, learning: 0 }, traits: randomTraits(state, 2, [...father.traits, ...mother.traits]),
    });
    if (childAge >= LIFE.adultAge) finishEducation(state, child, null);
  }
}

/** Abschluss der Erziehung mit 16: Fähigkeiten aus Anlagen, Schwerpunkt und Lehrer (Bildung des Hofes). */
export function finishEducation(state: GameState, c: Character, tutorLearning: number | null): void {
  const f = c.fatherId ? state.characters[c.fatherId] : null;
  const m = c.motherId ? state.characters[c.motherId] : null;
  const tutor = tutorLearning ?? 5;
  for (const k of SKILLS) {
    const parents = ((f?.skills[k] ?? 5) + (m?.skills[k] ?? 5)) / 2;
    const focus = c.education === k ? 4 : 0;
    c.skills[k] = Math.max(0, Math.min(20, Math.round(parents * 0.5) + randInt(state.rng, 'characters', 0, 4) + focus + Math.floor(tutor / 6)));
  }
  const bonusTrait: Partial<Record<SkillId, TraitId>> = { military: 'brave', learning: 'scholarly', administration: 'dutiful', diplomacy: 'cunning' };
  const t = c.education ? bonusTrait[c.education] : undefined;
  if (t && !c.traits.includes(t) && !c.traits.includes(TRAITS[t].opposite as TraitId) && rand(state.rng, 'characters') < 0.35) c.traits.push(t);
  c.education = null;
}
