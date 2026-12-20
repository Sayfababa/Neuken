// Prüfung und Migration von Spielständen (Import und Laden). Es wird nie Code ausgeführt.
import { checkInvariants } from '../core/invariants';
import { RESOURCE_IDS, type GameState } from '../core/types';
import { SCHEMA_VERSION } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { TERRAIN } from '../data/terrain';
import { UNITS } from '../data/units';

export const MAX_SAVE_BYTES = 5 * 1024 * 1024;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

/** Migrationen je Schema-Version (derzeit nur Version 1). */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => void> = {};

export function migrate(raw: Record<string, unknown>): void {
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
  migrate(raw);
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
  const errors = checkInvariants(s);
  if (errors.length) throw new Error(`Spielstand inkonsistent: ${errors[0]}`);
  return s;
}
