// Prüfung und Migration von Spielständen (Import und Laden). Es wird nie Code ausgeführt.
import { checkInvariants } from '../core/invariants';
import { RESOURCE_IDS, type GameState } from '../core/types';
import { SCHEMA_VERSION, START_YEAR } from '../data/balance';
import { KINGDOMS } from '../data/kingdoms';
import { hashString } from '../core/rng';
import { addNoble, createStartFamily } from '../characters/create';
import { BUILDINGS } from '../data/buildings';
import { TERRAIN } from '../data/terrain';
import { UNITS } from '../data/units';
import { TREATIES, WAR_GOALS } from '../data/politics';
import { fillCouncil } from '../politics/council';

export const MAX_SAVE_BYTES = 5 * 1024 * 1024;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Migrationen je Schema-Version: MIGRATIONS[v] hebt einen Spielstand von v auf v+1. */
const MIGRATIONS: Record<number, (s: Raw) => void> = {
  // 1 → 2: Charaktermodell der Phase 2 (Geburtsmonat, Familie, Merkmale, Herrschaften), Erbgesetz, Regentschaft.
  1: (s) => {
    for (const c of Object.values(s.characters) as Raw[]) {
      const realm = (Object.values(s.realms) as Raw[]).find((r) => r.rulerId === c.id);
      Object.assign(c, {
        birthTurn: (Number(c.birthYear) - START_YEAR) * 12, deathTurn: c.alive ? null : s.turn, deathCause: null,
        fatherId: null, motherId: null, spouseId: null, childIds: [], courtId: realm ? realm.id : null,
        skills: { ...c.skills, learning: 5 }, traits: [], health: 100, education: null, ambition: null, memories: [],
        reigns: realm ? [{ realmId: realm.id, startTurn: 0, endTurn: null, battlesWon: 0, battlesLost: 0, provincesGained: 0, provincesLost: 0, buildingsBuilt: 0, warsDeclared: 0, peaces: 0, ambitionsDone: [] }] : [],
        epithet: null,
      });
      delete c.birthYear;
    }
    for (const d of Object.values(s.dynasties) as Raw[]) {
      const founder = (Object.values(s.characters) as Raw[]).find((c) => c.dynastyId === d.id);
      Object.assign(d, { founderId: founder?.id ?? '', minor: false });
    }
    for (const r of Object.values(s.realms) as Raw[]) {
      const k = KINGDOMS.find((x) => x.id === r.templateId);
      Object.assign(r, { regentId: null, successionLaw: k?.successionLaw ?? 'primogeniture' });
    }
    s.rng.characters = hashString(`${s.seed}/characters`);
    s.victory = { ...s.victory, reason: null };
    delete s.recentCommandIds;
    s.__needsFamilies = true;
  },
  // 2 → 3: Königlicher Rat, Verträge, Ansprüche auf Provinzen, Kriegsziele.
  2: (s) => {
    for (const r of Object.values(s.realms) as Raw[]) {
      r.council = { chancellor: null, marshal: null, steward: null, spymaster: null, chaplain: null, physician: null };
      r.chancellorTask = null;
    }
    for (const p of Object.values(s.provinces) as Raw[]) p.claims = {};
    for (const w of Object.values(s.wars) as Raw[]) { w.goal = 'border_conquest'; w.parentWarId = null; }
    s.treaties = {};
    s.__needsCouncil = true;
  },
};

export function migrate(raw: Raw): void {
  let v = Number(raw.schemaVersion);
  while (v < SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Keine Migration von Version ${v}`);
    m(raw);
    v += 1;
    raw.schemaVersion = v;
  }
}

/** Liefert einen geprüften GameState oder wirft einen verständlichen Fehler. */
export function parseSave(text: string): GameState {
  if (text.length > MAX_SAVE_BYTES) throw new Error('Die Datei ist zu groß.');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Die Datei ist kein gültiger Spielstand (kein JSON).'); }
  if (!isObj(raw)) throw new Error('Ungültige Datenstruktur.');
  if (!isInt(raw.schemaVersion) || (raw.schemaVersion as number) < 1) throw new Error('Unbekannte Spielstandversion.');
  if ((raw.schemaVersion as number) > SCHEMA_VERSION) throw new Error('Der Spielstand stammt aus einer neueren Spielversion.');
  const fromVersion = raw.schemaVersion as number;
  const req0 = ['tiles', 'provinces', 'realms', 'characters', 'dynasties', 'rng', 'world', 'settings'];
  for (const k of req0) if (!isObj((raw as Raw)[k]) && !Array.isArray((raw as Raw)[k])) throw new Error(`Spielstand unvollständig: ${k} fehlt.`);
  migrate(raw);
  const needsFamilies = raw.__needsFamilies === true;
  const needsCouncil = raw.__needsCouncil === true;
  delete raw.__needsFamilies;
  delete raw.__needsCouncil;
  const req = ['tiles', 'provinces', 'realms', 'characters', 'dynasties', 'buildings', 'armies', 'recruitments', 'wars', 'relations', 'rng', 'world', 'settings'];
  for (const k of req) if (!(k in raw)) throw new Error(`Spielstand unvollständig: ${k} fehlt.`);
  const s = raw as unknown as GameState;
  if (!Array.isArray(s.tiles) || s.tiles.length !== s.world.width * s.world.height || s.tiles.length > 80 * 80) throw new Error('Ungültige Kartengröße.');
  for (const t of s.tiles) if (!TERRAIN[t.terrain]) throw new Error('Unbekanntes Gelände im Spielstand.');
  for (const b of Object.values(s.buildings)) if (!BUILDINGS[b.type]) throw new Error('Unbekanntes Gebäude im Spielstand.');
  for (const a of Object.values(s.armies)) for (const u of Object.keys(a.units)) if (!UNITS[u as keyof typeof UNITS]) throw new Error('Unbekannte Einheit im Spielstand.');
  for (const r of Object.values(s.realms)) for (const k of RESOURCE_IDS) if (!isInt(r.resources[k])) throw new Error('Ungültige Ressourcenwerte.');
  if (!s.realms[s.playerRealmId]) throw new Error('Spielerreich fehlt.');
  for (const g of ['food', 'wood', 'stone', 'iron'] as const) {
    const f = s.market?.[g];
    if (typeof f !== 'number' || !isFinite(f) || f < 0.1 || f > 10) throw new Error('Ungültige Marktpreise im Spielstand.');
  }
  for (const k of ['aiMemory', 'eventCooldowns'] as const) if (!isObj(s[k])) (s as unknown as Record<string, unknown>)[k] = {};
  if (needsFamilies && fromVersion < 2) {
    // Familien, Hofadel und Ambitionen für ältere Spielstände nachträglich und deterministisch erzeugen
    for (const realm of Object.values(s.realms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (!realm.alive) continue;
      const ruler = s.characters[realm.rulerId];
      createStartFamily(s, ruler, realm.id);
      addNoble(s, realm.id, 'male');
      addNoble(s, realm.id, 'female');
    }
  }
  if (needsCouncil) {
    // Hofadel aufstocken und Rat besetzen (deterministisch, nach ID sortiert)
    for (const realm of Object.values(s.realms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (!realm.alive) continue;
      for (let i = 0; i < 4; i++) addNoble(s, realm.id, i % 2 ? 'female' : 'male');
      fillCouncil(s, realm);
    }
  }
  if (!isObj(s.treaties)) throw new Error('Ungültige Verträge im Spielstand.');
  for (const t of Object.values(s.treaties)) if (!TREATIES[t.type]) throw new Error('Unbekannter Vertrag im Spielstand.');
  for (const w of Object.values(s.wars)) if (!WAR_GOALS[w.goal]) throw new Error('Unbekanntes Kriegsziel im Spielstand.');
  const errors = checkInvariants(s);
  if (errors.length) throw new Error(`Spielstand inkonsistent: ${errors[0]}`);
  return s;
}
