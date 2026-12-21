// Simulationsinvarianten (Kapitel 69). Liefert eine Liste verständlicher Fehler; leer = gültig.
import { RESOURCE_IDS, type GameState } from './types';
import { armySize } from './queries';
import { UNIT_ORDER } from '../data/units';
import { BUILDINGS } from '../data/buildings';
import { civilianWorkforce } from '../economy/labor';

export function checkInvariants(state: GameState): string[] {
  const errors: string[] = [];
  const err = (m: string) => { if (errors.length < 50) errors.push(m); };
  const drafted: Record<string, number> = {};
  for (const a of Object.values(state.armies)) {
    if (!state.realms[a.ownerId]?.alive) err(`Armee ${a.id}: ungültiger Besitzer`);
    if (a.tile < 0 || a.tile >= state.tiles.length) err(`Armee ${a.id}: ungültige Position`);
    for (const u of UNIT_ORDER) if (a.units[u] < 0 || !Number.isInteger(a.units[u])) err(`Armee ${a.id}: negativer Bestand ${u}`);
    const lev = Object.values(a.levies).reduce((s, n) => s + n, 0);
    if (lev !== armySize(a)) err(`Armee ${a.id}: Herkunft (${lev}) ≠ Stärke (${armySize(a)})`);
    if (armySize(a) === 0) err(`Armee ${a.id}: leere Armee`);
    for (const [pid, n] of Object.entries(a.levies)) {
      if (!state.provinces[pid]) err(`Armee ${a.id}: unbekannte Herkunftsprovinz ${pid}`);
      drafted[pid] = (drafted[pid] ?? 0) + n;
    }
    for (const t of a.path) if (t < 0 || t >= state.tiles.length) err(`Armee ${a.id}: ungültiger Pfad`);
  }
  for (const r of Object.values(state.recruitments)) {
    if (!state.provinces[r.provinceId]) err(`Rekrutierung ${r.id}: verwaist`);
    else drafted[r.provinceId] = (drafted[r.provinceId] ?? 0) + r.count;
  }
  for (const p of Object.values(state.provinces)) {
    if ((drafted[p.id] ?? 0) !== p.drafted) err(`Provinz ${p.id}: eingezogen ${p.drafted} ≠ Soldaten ${drafted[p.id] ?? 0}`);
    if (p.population < 0 || p.drafted > p.population) err(`Provinz ${p.id}: Bevölkerung ${p.population} < Soldaten ${p.drafted}`);
    if (p.ownerId && !state.realms[p.ownerId]) err(`Provinz ${p.id}: ungültiger Eigentümer`);
    if (p.controllerId && !state.realms[p.controllerId]) err(`Provinz ${p.id}: ungültiger Kontrolleur`);
    if (p.ownerId === null && p.controllerId !== null) err(`Provinz ${p.id}: herrenlos, aber kontrolliert`);
    for (const t of p.tiles) if (state.tiles[t].provinceId !== p.id) err(`Feld ${t}: Provinzzuordnung widersprüchlich`);
    let assigned = 0;
    for (const b of Object.values(state.buildings)) if (b.provinceId === p.id) assigned += b.workers;
    if (assigned > civilianWorkforce(p)) err(`Provinz ${p.id}: ${assigned} Arbeiter zugewiesen, nur ${civilianWorkforce(p)} verfügbar`);
  }
  for (const t of state.tiles) if (t.provinceId && !state.provinces[t.provinceId].tiles.includes(t.index)) err(`Feld ${t.index}: nicht in Provinzliste`);
  for (const b of Object.values(state.buildings)) {
    const p = state.provinces[b.provinceId];
    if (!p) { err(`Gebäude ${b.id}: verwaist`); continue; }
    if (b.realmId !== p.ownerId) err(`Gebäude ${b.id}: Besitzer ≠ Provinzeigentümer`);
    if (b.workers < 0 || b.level < 1 || b.level > BUILDINGS[b.type].maxLevel) err(`Gebäude ${b.id}: ungültige Werte`);
    if (!p.tiles.includes(b.tile)) err(`Gebäude ${b.id}: Feld außerhalb der Provinz`);
  }
  for (const r of Object.values(state.realms)) {
    for (const k of RESOURCE_IDS) if (r.resources[k] < 0 || !Number.isInteger(r.resources[k])) err(`Reich ${r.id}: ungültiger Bestand ${k}=${r.resources[k]}`);
    const ruler = state.characters[r.rulerId];
    if (!ruler) err(`Reich ${r.id}: Herrscher fehlt`);
    else if (r.alive) {
      if (!ruler.alive) err(`Reich ${r.id}: Herrscher ist tot`);
      if (ruler.courtId !== r.id) err(`Reich ${r.id}: Herrscher lebt nicht am eigenen Hof`);
      const minor = state.turn - ruler.birthTurn < 16 * 12;
      if (minor && (!r.regentId || !state.characters[r.regentId]?.alive)) err(`Reich ${r.id}: minderjähriger Herrscher ohne Regenten`);
      if (!minor && r.regentId) err(`Reich ${r.id}: Regent trotz volljährigem Herrscher`);
    }
    if (r.alive && state.provinces[r.capitalProvinceId]?.ownerId !== r.id) err(`Reich ${r.id}: Hauptstadt gehört nicht dem Reich`);
  }
  checkFamilies(state, err);
  for (const w of Object.values(state.wars)) {
    if (!state.realms[w.attackerId]?.alive || !state.realms[w.defenderId]?.alive) err(`Krieg ${w.id}: ungültige Partei`);
    if (w.attackerId === w.defenderId) err(`Krieg ${w.id}: gegen sich selbst`);
  }
  // Rat und Verträge (Phase 3a)
  for (const r of Object.values(state.realms)) {
    if (!r.council) { err(`Reich ${r.id}: Rat fehlt`); continue; }
    const ids = Object.values(r.council).filter((x): x is string => !!x);
    if (new Set(ids).size !== ids.length) err(`Reich ${r.id}: eine Person bekleidet mehrere Ratsämter`);
    for (const id of ids) if (!state.characters[id]) err(`Reich ${r.id}: Ratsmitglied ${id} fehlt`);
    if (r.alive && ids.includes(r.rulerId)) err(`Reich ${r.id}: der Herrscher sitzt im eigenen Rat`);
  }
  const pairs = new Set<string>();
  for (const t of Object.values(state.treaties ?? {})) {
    if (!state.realms[t.a] || !state.realms[t.b] || t.a === t.b) err(`Vertrag ${t.id}: ungültige Parteien`);
    const key = `${[t.a, t.b].sort().join('|')}|${t.type}`;
    if (pairs.has(key)) err(`Vertrag ${t.id}: doppelt`);
    pairs.add(key);
    if ((t.type === 'alliance' || t.type === 'non_aggression') && Object.values(state.wars).some((w) =>
      (w.attackerId === t.a && w.defenderId === t.b) || (w.attackerId === t.b && w.defenderId === t.a))) err(`Vertrag ${t.id}: Krieg zwischen Vertragspartnern`);
  }
  const uids = new Set<string>();
  for (const e of state.pendingEvents) { if (uids.has(e.uid)) err(`Ereignis ${e.uid} doppelt`); uids.add(e.uid); }
  try { JSON.stringify(state); } catch { err('GameState ist nicht serialisierbar'); }
  return errors;
}

/** Familienbeziehungen: gültige Eltern, keine Zyklen, mögliche Altersabstände, symmetrische Ehen (Kap. 37). */
function checkFamilies(state: GameState, err: (m: string) => void): void {
  const chars = state.characters;
  const rulers = new Map<string, number>();
  for (const r of Object.values(state.realms)) if (r.alive) rulers.set(r.rulerId, (rulers.get(r.rulerId) ?? 0) + 1);
  for (const [id, n] of rulers) if (n > 1) err(`Charakter ${id} herrscht über mehrere Reiche`);
  for (const c of Object.values(chars)) {
    if (!state.dynasties[c.dynastyId]) err(`Charakter ${c.id}: Dynastie fehlt`);
    if (c.courtId && !state.realms[c.courtId]) err(`Charakter ${c.id}: unbekannter Hof`);
    if (c.alive === (c.deathTurn !== null)) err(`Charakter ${c.id}: Lebensstatus widersprüchlich`);
    for (const k of Object.values(c.skills)) if (k < 0 || k > 20 || !Number.isInteger(k)) err(`Charakter ${c.id}: Fähigkeit außerhalb 0–20`);
    for (const [pid, gender] of [[c.fatherId, 'male'], [c.motherId, 'female']] as const) {
      if (!pid) continue;
      const p = chars[pid];
      if (!p) { err(`Charakter ${c.id}: Elternteil ${pid} fehlt`); continue; }
      if (p.gender !== gender) err(`Charakter ${c.id}: Elternteil ${pid} mit falschem Geschlecht`);
      if (!p.childIds.includes(c.id)) err(`Charakter ${c.id}: fehlt in der Kinderliste von ${pid}`);
      if (c.birthTurn - p.birthTurn < 14 * 12) err(`Charakter ${c.id}: Elternteil ${pid} zu jung`);
      if (p.deathTurn !== null && p.deathTurn < c.birthTurn - (gender === 'male' ? 9 : 0)) err(`Charakter ${c.id}: nach dem Tod von ${pid} geboren`);
    }
    for (const k of c.childIds) {
      const child = chars[k];
      if (!child || (child.fatherId !== c.id && child.motherId !== c.id)) err(`Charakter ${c.id}: ungültiger Kindverweis ${k}`);
    }
    if (c.spouseId) {
      const sp = chars[c.spouseId];
      if (!sp) err(`Charakter ${c.id}: Ehepartner fehlt`);
      else if (c.alive && sp.alive && sp.spouseId !== c.id) err(`Charakter ${c.id}: Ehe nicht beidseitig`);
      else if (c.alive && c.spouseId && !sp.alive) err(`Charakter ${c.id}: noch mit Verstorbenem verheiratet`);
    }
    // Zyklenfreiheit des Stammbaums
    const seen = new Set<string>();
    const stack = [c.fatherId, c.motherId].filter((x): x is string => !!x);
    while (stack.length) {
      const x = stack.pop()!;
      if (x === c.id) { err(`Charakter ${c.id}: Zyklus im Stammbaum`); break; }
      if (seen.has(x) || !chars[x] || seen.size > 500) continue;
      seen.add(x);
      if (chars[x].fatherId) stack.push(chars[x].fatherId!);
      if (chars[x].motherId) stack.push(chars[x].motherId!);
    }
  }
}
