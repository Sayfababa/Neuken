import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { issue } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import type { Character, GameState } from '../../src/core/types';
import { addCharacter, addMemory, finishEducation, marry } from '../../src/characters/create';
import { ageOf, governing, opinionOf } from '../../src/characters/family';
import { characterPhase, killCharacter } from '../../src/characters/lifecycle';
import { checkMarriage } from '../../src/characters/marriage';
import { successionLine } from '../../src/characters/succession';
import { provinceTax } from '../../src/economy/production';
import { advanceTurn } from '../../src/simulation/turn';
import { parseSave } from '../../src/storage/validate';
import { clone, newGame } from '../helpers';

const ruler = (st: GameState, r = 'k1') => st.characters[st.realms[r].rulerId];

/** Fügt dem Herrscher ein Kind mit gegebenem Alter hinzu (mit Ehepartner als zweitem Elternteil). */
function child(st: GameState, parent: Character, age: number, gender: 'male' | 'female', name: string): Character {
  const other = st.characters[parent.spouseId!];
  const father = parent.gender === 'male' ? parent : other;
  const mother = parent.gender === 'female' ? parent : other;
  const c = addCharacter(st, {
    firstName: name, dynastyId: parent.dynastyId, gender, courtId: parent.courtId, birthTurn: st.turn - age * 12,
    fatherId: father.id, motherId: mother.id, skills: { diplomacy: 0, administration: 0, military: 0, learning: 0 }, traits: [],
  });
  if (age >= 16) finishEducation(st, c, 5);
  return c;
}

/** Spiel mit Herrscher (45), Ehepartnerin (40) und ohne zufällige Startkinder. */
function family(seed = 'fam', law: 'primogeniture' | 'ultimogeniture' | 'elective' = 'primogeniture'): GameState {
  const st = newGame(seed, { age: 45, successionLaw: law });
  const r = ruler(st);
  for (const id of [...r.childIds]) {
    delete st.characters[id];
    for (const k of Object.keys(st.realms.k1.council) as (keyof typeof st.realms.k1.council)[]) if (st.realms.k1.council[k] === id) st.realms.k1.council[k] = null;
  }
  r.childIds = [];
  const sp = st.characters[r.spouseId!];
  sp.childIds = [];
  sp.birthTurn = st.turn - 40 * 12;
  return st;
}

describe('Startfamilien', () => {
  it('jeder Herrscher hat Hof, Herrschaft und gültige Familie; Hofadel vorhanden', () => {
    const st = newGame('dyn-start', { age: 40 });
    expect(checkInvariants(st)).toEqual([]);
    const r = ruler(st);
    expect(r.spouseId).not.toBeNull();
    expect(r.reigns).toHaveLength(1);
    for (const realm of Object.values(st.realms)) {
      const nobles = Object.values(st.characters).filter((c) => c.courtId === realm.id && st.dynasties[c.dynastyId].minor && !c.spouseId);
      expect(nobles.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Erbfolge', () => {
  it('Erstgeburtsrecht: ältestes Kind, dann dessen Nachkommen, dann jüngere Geschwister', () => {
    const st = family();
    const r = ruler(st);
    child(st, r, 18, 'male', 'Jung');
    const elder = child(st, r, 22, 'female', 'Alt');
    const sp = addCharacter(st, { firstName: 'Gatte', dynastyId: Object.values(st.characters).find((c) => c.id !== r.id && st.dynasties[c.dynastyId].minor)!.dynastyId, gender: 'male', courtId: 'k1', birthTurn: -25 * 12, skills: { diplomacy: 5, administration: 5, military: 5, learning: 5 }, traits: [] });
    marry(elder, sp);
    const grand = child(st, elder, 2, 'male', 'Enkel');
    const line = successionLine(st, st.realms.k1).map((c) => c.firstName);
    expect(line.slice(0, 3)).toEqual(['Alt', 'Enkel', 'Jung']);
    expect(grand.dynastyId).toBe(r.dynastyId);
  });
  it('Jüngstenrecht: jüngstes Kind zuerst', () => {
    const st = family('fam2', 'ultimogeniture');
    const r = ruler(st);
    child(st, r, 22, 'female', 'Alt');
    child(st, r, 18, 'male', 'Jung');
    expect(successionLine(st, st.realms.k1)[0].firstName).toBe('Jung');
  });
  it('Wahlmonarchie: das fähigste erwachsene Mitglied', () => {
    const st = family('fam3', 'elective');
    const r = ruler(st);
    const a = child(st, r, 22, 'female', 'Alt');
    const b = child(st, r, 18, 'male', 'Fähig');
    a.skills = { diplomacy: 2, administration: 2, military: 2, learning: 2 };
    b.skills = { diplomacy: 12, administration: 12, military: 12, learning: 12 };
    expect(successionLine(st, st.realms.k1)[0].id).toBe(b.id);
  });
  it('ABNAHME: Der Herrscher stirbt, der richtige Erbe übernimmt, das Spiel läuft fehlerfrei weiter', () => {
    const st = family('accept');
    const r = ruler(st);
    const heir = child(st, r, 20, 'male', 'Erbe');
    child(st, r, 17, 'female', 'Zweite');
    killCharacter(st, r, 'Fieber');
    expect(st.realms.k1.rulerId).toBe(heir.id);
    expect(r.alive).toBe(false);
    expect(r.reigns[0].endTurn).toBe(st.turn);
    expect(heir.reigns).toHaveLength(1);
    expect(st.realms.k1.legitimacy).toBe(75);
    expect(st.chronicle.some((c) => c.text.includes('Erbe') && c.text.includes('bestieg'))).toBe(true);
    expect(st.characters[r.spouseId!].spouseId).toBeNull(); // verwitwet
    expect(checkInvariants(st)).toEqual([]);
    for (let i = 0; i < 36; i++) { st.pendingEvents = st.pendingEvents.filter((e) => e.realmId !== 'k1'); expect(advanceTurn(st).ok).toBe(true); }
    expect(checkInvariants(st)).toEqual([]);
    expect(st.victory.defeated).toBe(false);
  });
  it('Minderjähriger Erbe erhält einen Regenten, der mit der Mündigkeit endet', () => {
    const st = family('minor');
    const r = ruler(st);
    const heir = child(st, r, 15, 'female', 'Kind');
    heir.birthTurn = st.turn - 15 * 12 - 11; // wird in einem Monat 16
    killCharacter(st, r, 'Unfall');
    expect(st.realms.k1.rulerId).toBe(heir.id);
    expect(st.realms.k1.regentId).toBe(r.spouseId); // die Mutter regiert
    expect(governing(st, st.realms.k1).id).toBe(r.spouseId);
    expect(st.realms.k1.legitimacy).toBe(65);
    expect(checkInvariants(st)).toEqual([]);
    st.pendingEvents = [];
    advanceTurn(st);
    expect(st.realms.k1.regentId).toBeNull();
    expect(heir.skills.administration).toBeGreaterThan(0);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Erlöschen der Spielerdynastie beendet das Spiel; KI-Reiche erhalten ein neues Haus', () => {
    const st = family('extinct');
    killCharacter(st, ruler(st), 'Schlacht');
    expect(st.victory.defeated).toBe(true);
    expect(st.victory.reason).toMatch(/erloschen/);
    const s2 = newGame('extinct-ai');
    const ai = ruler(s2, 'k2');
    for (const c of Object.values(s2.characters)) if (c.dynastyId === ai.dynastyId && c.id !== ai.id) killCharacter(s2, c, 'Seuche');
    killCharacter(s2, ruler(s2, 'k2'), 'Seuche');
    const next = ruler(s2, 'k2');
    expect(next.alive).toBe(true);
    expect(next.dynastyId).not.toBe(ai.dynastyId);
    expect(s2.dynasties[next.dynastyId].minor).toBe(false);
    expect(s2.realms.k2.legitimacy).toBe(40);
    expect(checkInvariants(s2)).toEqual([]);
  });
});

describe('Heirat, Geburt, Erziehung', () => {
  it('Heiratsregeln: Alter, Geschlecht, Verwandtschaft, bereits verheiratet', () => {
    const st = family('mar');
    const r = ruler(st);
    const daughter = child(st, r, 18, 'female', 'Tochter');
    const son = child(st, r, 19, 'male', 'Sohn');
    const kid = child(st, r, 10, 'male', 'Klein');
    const noble = Object.values(st.characters).find((c) => c.courtId === 'k1' && c.gender === 'male' && st.dynasties[c.dynastyId].minor && !c.spouseId)!;
    expect(checkMarriage(st, 'k1', daughter.id, son.id).blocker).toMatch(/verwandt|Mann und Frau/);
    expect(checkMarriage(st, 'k1', kid.id, noble.id).blocker).toMatch(/16/);
    expect(checkMarriage(st, 'k1', r.id, noble.id).blocker).toMatch(/verheiratet|Mann und Frau/);
    const gold = st.realms.k1.resources.gold;
    expect(issue(st, 'k1', { type: 'ARRANGE_MARRIAGE', characterId: daughter.id, spouseId: noble.id }).ok).toBe(true);
    expect(daughter.spouseId).toBe(noble.id);
    expect(st.realms.k1.resources.gold).toBe(gold - 40);
    expect(opinionOf(daughter, noble.id)).toBeGreaterThan(0);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Fremde Höfe bewerten Heiraten nachvollziehbar und lehnen im Krieg ab', () => {
    const st = family('mar2');
    const r = ruler(st);
    const son = child(st, r, 19, 'male', 'Sohn');
    const ai = ruler(st, 'k2');
    const princess = addCharacter(st, { firstName: 'Fremde', dynastyId: ai.dynastyId, gender: 'female', courtId: 'k2', birthTurn: -18 * 12, skills: { diplomacy: 5, administration: 5, military: 5, learning: 5 }, traits: [] });
    const ok = checkMarriage(st, 'k1', son.id, princess.id);
    expect(ok.blocker).toBeNull();
    expect(ok.reasons.length).toBeGreaterThan(1);
    const s2 = clone(st);
    s2.wars.w1 = { id: 'w1', attackerId: 'k1', defenderId: 'k2', goal: 'border_conquest', parentWarId: null, startTurn: 0, weariness: {}, losses: {}, battlesWon: {} };
    expect(checkMarriage(s2, 'k1', son.id, princess.id).accept).toBe(false);
    if (ok.accept) {
      const rel = st.relations['k1|k2'].opinion;
      expect(issue(st, 'k1', { type: 'ARRANGE_MARRIAGE', characterId: son.id, spouseId: princess.id }).ok).toBe(true);
      expect(st.relations['k1|k2'].opinion).toBe(rel + 20);
      expect(princess.courtId).toBe('k1');
    }
  });
  it('Geburten erzeugen gültige Kinder; Erziehung prägt die Fähigkeiten', () => {
    const st = family('birth');
    const r = ruler(st);
    st.characters[r.spouseId!].birthTurn = st.turn - 25 * 12;
    r.birthTurn = st.turn - 28 * 12; // junges Paar: geringes Sterberisiko im Testzeitraum
    let born = 0;
    for (let i = 0; i < 240 && born === 0; i++) { characterPhase(st); st.turn++; born = r.childIds.length; }
    expect(born).toBeGreaterThan(0);
    const kid = st.characters[r.childIds[0]];
    expect(kid.dynastyId).toBe(r.dynastyId);
    expect(kid.courtId).toBe('k1');
    expect(checkInvariants(st)).toEqual([]);
    kid.birthTurn = st.turn - 8 * 12;
    expect(issue(st, 'k1', { type: 'SET_EDUCATION', characterId: kid.id, focus: 'military' }).ok).toBe(true);
    kid.skills.military = 0;
    finishEducation(st, kid, 12);
    expect(kid.skills.military).toBeGreaterThanOrEqual(4 + 2); // Schwerpunkt +4, Lehrer +2
  });
});

describe('Erinnerungen, Merkmale, Ambitionen', () => {
  it('Erinnerungen verblassen jährlich und sind begrenzt; Loyale vergeben eher', () => {
    const st = family('mem');
    const r = ruler(st);
    const other = st.characters[r.spouseId!];
    other.traits = ['loyal'];
    other.memories = [];
    addMemory(st, other, 'claim_rejected', r.id, r.id, -40, 0.5);
    expect(opinionOf(other, r.id)).toBeLessThan(0);
    expect(opinionOf(other, r.id)).toBeGreaterThanOrEqual(-21); // Groll ×0,5
    for (let i = 0; i < 30; i++) addMemory(st, other, 'married', r.id, r.id, 1 + i, 0.1);
    expect(other.memories.length).toBeLessThanOrEqual(20);
    const before = other.memories.reduce((s, m) => s + Math.abs(m.intensity), 0);
    st.turn = 12; // Januar: Jahreswechsel
    characterPhase(st);
    expect(other.memories.reduce((s, m) => s + Math.abs(m.intensity), 0)).toBeLessThan(before);
  });
  it('Merkmale wirken: gierige Herrscher erheben mehr Steuern', () => {
    const st = newGame('trait');
    const cap = st.provinces[st.realms.k1.capitalProvinceId];
    ruler(st).traits = [];
    const base = provinceTax(st, cap, 'k1');
    ruler(st).traits = ['greedy'];
    expect(provinceTax(st, cap, 'k1')).toBeGreaterThan(base);
  });
  it('Ambition wählen und erfüllen bringt Prestige und Legitimität', () => {
    const st = newGame('amb', { age: 30 });
    expect(issue(st, 'k1', { type: 'CHOOSE_AMBITION', ambitionId: 'granary' }).ok).toBe(true);
    st.realms.k1.resources.food = 3000;
    const prestige = st.realms.k1.prestige;
    characterPhase(st);
    expect(st.realms.k1.prestige).toBeGreaterThanOrEqual(prestige + 10);
    expect(ruler(st).ambition).toBeNull();
    expect(ruler(st).reigns[0].ambitionsDone).toContain('granary');
    expect(issue(st, 'k1', { type: 'CHOOSE_AMBITION', ambitionId: 'granary' }).ok).toBe(false);
  });
});

describe('Spielstand-Migration', () => {
  it('ein echter Spielstand der Version 1 wird auf Version 2 gehoben und läuft weiter', () => {
    const text = readFileSync(new URL('../fixtures/save-v1.json', import.meta.url), 'utf8');
    expect(JSON.parse(text).schemaVersion).toBe(1);
    const st = parseSave(text);
    expect(st.schemaVersion).toBe(3);
    expect(checkInvariants(st)).toEqual([]);
    const r = ruler(st);
    expect(r.spouseId).not.toBeNull();
    expect(ageOf(st, r)).toBe(40);
    expect(st.realms.k1.successionLaw).toBe('ultimogeniture'); // Goldtal
    for (let i = 0; i < 24; i++) { st.pendingEvents = st.pendingEvents.filter((e) => e.realmId !== 'k1'); expect(advanceTurn(st).ok).toBe(true); }
    expect(checkInvariants(st)).toEqual([]);
    expect(JSON.stringify(parseSave(text))).toBe(JSON.stringify(parseSave(text))); // deterministisch
  });
});

describe('Aufräumen verstorbener Hofadliger', () => {
  it('entfernt nur unverbundene Tote und lässt keine verwaisten Ehe-Verweise zurück', () => {
    const st = newGame('prune');
    const nobles = Object.values(st.characters).filter((c) => c.courtId === 'k1' && st.dynasties[c.dynastyId].minor && !c.spouseId);
    const [a, b] = [nobles.find((c) => c.gender === 'male')!, nobles.find((c) => c.gender === 'female')!];
    marry(a, b);
    killCharacter(st, a, 'Test');
    killCharacter(st, b, 'Test');
    const lonely = Object.values(st.characters).find((c) => c.alive && st.dynasties[c.dynastyId].minor && !c.spouseId && c.courtId === 'k2')!;
    killCharacter(st, lonely, 'Test');
    st.turn = 12;
    characterPhase(st);
    expect(st.characters[a.id]).toBeDefined();
    expect(st.characters[b.id]).toBeDefined();
    expect(st.characters[lonely.id]).toBeUndefined();
    expect(checkInvariants(st)).toEqual([]);
  });
});
