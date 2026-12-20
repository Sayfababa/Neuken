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
    if (!state.characters[r.rulerId]) err(`Reich ${r.id}: Herrscher fehlt`);
    if (r.alive && state.provinces[r.capitalProvinceId]?.ownerId !== r.id) err(`Reich ${r.id}: Hauptstadt gehört nicht dem Reich`);
  }
  for (const c of Object.values(state.characters)) if (!state.dynasties[c.dynastyId]) err(`Charakter ${c.id}: Dynastie fehlt`);
  for (const w of Object.values(state.wars)) {
    if (!state.realms[w.attackerId]?.alive || !state.realms[w.defenderId]?.alive) err(`Krieg ${w.id}: ungültige Partei`);
    if (w.attackerId === w.defenderId) err(`Krieg ${w.id}: gegen sich selbst`);
  }
  const uids = new Set<string>();
  for (const e of state.pendingEvents) { if (uids.has(e.uid)) err(`Ereignis ${e.uid} doppelt`); uids.add(e.uid); }
  try { JSON.stringify(state); } catch { err('GameState ist nicht serialisierbar'); }
  return errors;
}
