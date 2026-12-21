// Erbfolge beim Tod eines Herrschers (Kap. 38) und Herrschaftsbeginn.
import { addChronicle, addNotice, compareIds } from '../core/queries';
import type { Character, GameState, Realm, Reign } from '../core/types';
import { HEIR_LEGITIMACY, LIFE, SUCCESSION_LAWS } from '../data/dynasty';
import { addMemory, addNoble } from './create';
import { ageOf, childrenOf, dynastyMembers, effectiveSkill, isAdult, isRulerSomewhere, siblingsOf } from './family';

export function startReign(state: GameState, c: Character, realmId: string): Reign {
  const r: Reign = { realmId, startTurn: state.turn, endTurn: null, battlesWon: 0, battlesLost: 0, provincesGained: 0, provincesLost: 0, buildingsBuilt: 0, warsDeclared: 0, peaces: 0, ambitionsDone: [] };
  c.reigns.push(r);
  return r;
}

/** Laufende Herrschaft des aktuellen Herrschers eines Reiches (für Errungenschaften). */
export function currentReign(state: GameState, realmId: string): Reign | undefined {
  const realm = state.realms[realmId];
  const c = realm ? state.characters[realm.rulerId] : undefined;
  return c?.reigns.find((r) => r.realmId === realmId && r.endTurn === null);
}

function eligible(state: GameState, c: Character, dynastyId: string, realmId: string): boolean {
  if (!c.alive || c.dynastyId !== dynastyId) return false;
  const rules = isRulerSomewhere(state, c.id);
  return rules === null || rules === realmId;
}

/** Linie von Nachkommen in Erbfolge-Reihenfolge (Tiefensuche, ältestes bzw. jüngstes zuerst). */
function lineOf(state: GameState, root: Character, youngestFirst: boolean, out: Character[], seen: Set<string>): void {
  const kids = childrenOf(state, root);
  if (youngestFirst) kids.reverse();
  for (const k of kids) {
    if (seen.has(k.id)) continue;
    seen.add(k.id);
    out.push(k);
    lineOf(state, k, youngestFirst, out, seen);
  }
}

/** Geordnete Liste gültiger Erben (nur Mitglieder der Herrscherdynastie, lebend, ohne fremden Thron). */
export function successionLine(state: GameState, realm: Realm, rulerOverride?: Character): Character[] {
  const ruler = rulerOverride ?? state.characters[realm.rulerId];
  const dyn = ruler.dynastyId;
  const youngest = realm.successionLaw === 'ultimogeniture';
  const order: Character[] = [];
  const seen = new Set<string>([ruler.id]);
  // eigene Nachkommen, dann Linien der Vorfahren (Geschwister und deren Nachkommen, dann Onkel/Tanten …)
  lineOf(state, ruler, youngest, order, seen);
  let anc: Character | undefined = ruler;
  for (let depth = 0; depth < 4 && anc; depth++) {
    const parent: Character | undefined = (anc.fatherId && state.characters[anc.fatherId]?.dynastyId === dyn ? state.characters[anc.fatherId] : undefined)
      ?? (anc.motherId && state.characters[anc.motherId]?.dynastyId === dyn ? state.characters[anc.motherId] : undefined);
    if (!parent) break;
    const sibs = siblingsOf(state, anc).filter((s) => !seen.has(s.id));
    if (youngest) sibs.reverse();
    for (const s of sibs) { seen.add(s.id); order.push(s); lineOf(state, s, youngest, order, seen); }
    if (!seen.has(parent.id)) { seen.add(parent.id); order.push(parent); }
    anc = parent;
  }
  for (const m of dynastyMembers(state, dyn)) if (!seen.has(m.id)) { seen.add(m.id); order.push(m); }
  let line = order.filter((c) => eligible(state, c, dyn, realm.id));
  if (realm.successionLaw === 'elective') {
    const adults = line.filter((c) => isAdult(state, c));
    if (adults.length) {
      const score = (c: Character) => effectiveSkill(c, 'diplomacy') + effectiveSkill(c, 'administration') + effectiveSkill(c, 'military') + effectiveSkill(c, 'learning');
      adults.sort((a, b) => score(b) - score(a) || a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
      line = [...adults, ...line.filter((c) => !adults.includes(c))];
    }
  }
  return line;
}

function relationText(state: GameState, heir: Character, dead: Character): { text: string; legit: number } {
  if (heir.fatherId === dead.id || heir.motherId === dead.id) return { text: heir.gender === 'female' ? 'Tochter' : 'Sohn', legit: HEIR_LEGITIMACY.child };
  const parents = [heir.fatherId, heir.motherId].map((p) => (p ? state.characters[p] : undefined));
  if (parents.some((p) => p && (p.fatherId === dead.id || p.motherId === dead.id))) return { text: heir.gender === 'female' ? 'Enkelin' : 'Enkel', legit: HEIR_LEGITIMACY.grandchild };
  if (siblingsOf(state, dead).some((s) => s.id === heir.id)) return { text: heir.gender === 'female' ? 'Schwester' : 'Bruder', legit: HEIR_LEGITIMACY.sibling };
  return { text: 'Verwandte' + (heir.gender === 'female' ? '' : 'r'), legit: HEIR_LEGITIMACY.other };
}

/** Beiname aus tatsächlichen Errungenschaften der Herrschaft (Kap. 55). */
export function epithetFor(c: Character, reign: Reign): string | null {
  const female = c.gender === 'female';
  const years = ((reign.endTurn ?? reign.startTurn) - reign.startTurn) / 12;
  if (reign.provincesGained >= 5) return female ? 'die Eroberin' : 'der Eroberer';
  if (reign.battlesWon >= 6) return female ? 'die Siegreiche' : 'der Siegreiche';
  if (reign.buildingsBuilt >= 12) return female ? 'die Baumeisterin' : 'der Baumeister';
  if (reign.peaces >= 2 && reign.warsDeclared === 0) return female ? 'die Friedensstifterin' : 'der Friedensstifter';
  if (reign.provincesLost >= 3) return female ? 'die Glücklose' : 'der Glücklose';
  if (years >= 30) return female ? 'die Beständige' : 'der Beständige';
  if (years < 2) return female ? 'die Kurze' : 'der Kurze';
  return null;
}

function obituary(state: GameState, c: Character, reign: Reign, realm: Realm): string {
  const years = Math.round(((reign.endTurn ?? state.turn) - reign.startTurn) / 12);
  const parts: string[] = [];
  if (reign.provincesGained) parts.push(`gewann ${reign.provincesGained} Provinz${reign.provincesGained > 1 ? 'en' : ''}`);
  if (reign.battlesWon) parts.push(`siegte in ${reign.battlesWon} Schlacht${reign.battlesWon > 1 ? 'en' : ''}`);
  if (reign.buildingsBuilt) parts.push(`vollendete ${reign.buildingsBuilt} Bauwerk${reign.buildingsBuilt > 1 ? 'e' : ''}`);
  if (reign.peaces) parts.push(`schloss ${reign.peaces}-mal Frieden`);
  if (reign.ambitionsDone.length) parts.push(`erfüllte ${reign.ambitionsDone.length} Ambition${reign.ambitionsDone.length > 1 ? 'en' : ''}`);
  const title = c.gender === 'female' ? 'Königin' : 'König';
  return `${title} ${c.firstName}${c.epithet ? ` ${c.epithet}` : ''} von ${realm.name} starb mit ${ageOfAt(c)} Jahren nach ${years} Jahr${years === 1 ? '' : 'en'} Herrschaft${c.deathCause ? ` (${c.deathCause})` : ''}.${parts.length ? ` ${c.gender === 'female' ? 'Sie' : 'Er'} ${parts.join(', ')}.` : ''}`;
}

function ageOfAt(c: Character): number {
  return Math.floor(((c.deathTurn ?? c.birthTurn) - c.birthTurn) / 12);
}

/** Bestimmt bei Bedarf einen Regenten (Kap. 38: minderjährige Herrscher). */
export function updateRegency(state: GameState, realm: Realm): void {
  const ruler = state.characters[realm.rulerId];
  if (isAdult(state, ruler)) {
    if (realm.regentId) {
      addChronicle(state, `${ruler.firstName} von ${realm.name} wurde mündig; die Regentschaft endete.`, [realm.id]);
      addNotice(state, realm.id, `${ruler.firstName} regiert nun selbst.`, 'dynasty');
    }
    realm.regentId = null;
    return;
  }
  const current = realm.regentId ? state.characters[realm.regentId] : null;
  if (current?.alive && current.courtId === realm.id && isAdult(state, current)) return;
  const atCourt = (c: Character | undefined | null) => !!c && c.alive && c.courtId === realm.id && isAdult(state, c) && !isRulerSomewhere(state, c.id);
  const parent = [ruler.motherId, ruler.fatherId].map((p) => (p ? state.characters[p] : null)).find(atCourt);
  const kin = dynastyMembers(state, ruler.dynastyId).filter(atCourt);
  const nobles = Object.values(state.characters).filter(atCourt).sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
  let regent = parent ?? kin[0] ?? nobles[0];
  if (!regent) regent = addNoble(state, realm.id, 'male');
  realm.regentId = regent.id;
  addChronicle(state, `${regent.firstName} übernahm die Regentschaft für ${ruler.firstName} von ${realm.name}.`, [realm.id]);
}

/** Tod eines Herrschers: Schritte 1–11 der Erbfolge. Liefert false, wenn keine Fortsetzung möglich ist. */
export function handleRulerDeath(state: GameState, realm: Realm, dead: Character): boolean {
  const reign = dead.reigns.find((r) => r.realmId === realm.id && r.endTurn === null);
  if (reign) { reign.endTurn = state.turn; dead.epithet = dead.epithet ?? epithetFor(dead, reign); }
  addChronicle(state, reign ? obituary(state, dead, reign, realm) : `${dead.firstName} von ${realm.name} starb.`, [realm.id]);
  const line = successionLine(state, realm, dead);
  const heir = line[0];
  realm.regentId = null;
  if (!heir) {
    if (realm.isPlayer) {
      state.victory.defeated = true;
      state.victory.reason = `Das Haus ${state.dynasties[dead.dynastyId].name} ist erloschen: kein gültiger Erbe.`;
      addChronicle(state, `Mit ${dead.firstName} erlosch das Haus ${state.dynasties[dead.dynastyId].name}.`, [realm.id]);
      addNotice(state, realm.id, state.victory.reason, 'dynasty');
      return false;
    }
    // KI-Reich: ein Hofadliger begründet ein neues Herrscherhaus
    const nobles = Object.values(state.characters).filter((c) => c.alive && c.courtId === realm.id && isAdult(state, c) && !isRulerSomewhere(state, c.id))
      .sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id));
    const founder = nobles[0] ?? addNoble(state, realm.id, 'male');
    state.dynasties[founder.dynastyId].minor = false;
    realm.rulerId = founder.id;
    leaveCouncils(state, founder.id);
    realm.legitimacy = HEIR_LEGITIMACY.newDynasty;
    startReign(state, founder, realm.id);
    addChronicle(state, `Das Haus ${state.dynasties[dead.dynastyId].name} erlosch in ${realm.name}. ${founder.firstName} ${state.dynasties[founder.dynastyId].name} bestieg den Thron.`, [realm.id]);
    realm.stability = Math.max(0, realm.stability + LIFE.successionStability * 2);
    return true;
  }
  // Erbe an den Hof holen (mit Ehepartner, sofern dieser nicht selbst herrscht)
  if (heir.courtId !== realm.id) {
    heir.courtId = realm.id;
    const sp = heir.spouseId ? state.characters[heir.spouseId] : null;
    if (sp?.alive && !isRulerSomewhere(state, sp.id)) sp.courtId = realm.id;
  }
  realm.rulerId = heir.id;
  leaveCouncils(state, heir.id);
  startReign(state, heir, realm.id);
  const rel = relationText(state, heir, dead);
  let legit = realm.successionLaw === 'elective' ? HEIR_LEGITIMACY.elected : rel.legit;
  if (!isAdult(state, heir)) legit += LIFE.minorLegitimacy;
  realm.legitimacy = Math.max(0, Math.min(LIFE.legitimacyCap, legit));
  realm.stability = Math.max(0, realm.stability + LIFE.successionStability);
  addMemory(state, heir, 'inherited_throne', dead.id, dead.id, 25, 0.1);
  // Ansprüche übergangener, älterer Geschwister des Erben (Jüngstenrecht/Wahl)
  for (const sib of siblingsOf(state, heir)) {
    if (sib.alive && sib.dynastyId === heir.dynastyId && sib.birthTurn < heir.birthTurn && isAdult(state, sib)) {
      addMemory(state, sib, 'heir_passed_over', heir.id, heir.id, -35, 0.08, ['anspruch']);
    }
  }
  const law = SUCCESSION_LAWS[realm.successionLaw].name;
  addChronicle(state, `${heir.firstName} (${rel.text} von ${dead.firstName}, ${ageOf(state, heir)} Jahre) bestieg nach ${law} den Thron von ${realm.name}.`, [realm.id]);
  addNotice(state, realm.id, `${dead.firstName} ist tot. ${heir.firstName} herrscht nun über ${realm.name}.`, 'dynasty');
  updateRegency(state, realm);
  return true;
}

/** Wer den Thron besteigt, legt jedes Ratsamt nieder (auch an fremden Höfen). */
function leaveCouncils(state: GameState, id: string): void {
  for (const r of Object.values(state.realms)) {
    if (!r.council) continue;
    for (const role of Object.keys(r.council) as (keyof typeof r.council)[]) if (r.council[role] === id) r.council[role] = null;
  }
}
