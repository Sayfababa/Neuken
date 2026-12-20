// Speicherverwaltung: IndexedDB (bevorzugt), sonst localStorage, sonst nur Arbeitsspeicher.
// Autosave rotiert: der vorherige gültige Autosave bleibt als "autosave-prev" erhalten.
import { dateLabel, playerRealm, rulerName } from '../core/queries';
import type { GameState } from '../core/types';
import { MONTH_NAMES } from '../data/balance';
import { parseSave } from './validate';

export interface SaveMeta { slot: string; label: string; realm: string; ruler: string; date: string; savedAt: number; turn: number }
interface Backend {
  kind: 'indexeddb' | 'localstorage' | 'memory';
  get(key: string): Promise<string | null>;
  put(entries: Array<[string, string]>): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export const SLOTS = ['autosave', 'autosave-prev', 'slot1', 'slot2', 'slot3'] as const;
export const SLOT_NAMES: Record<string, string> = {
  autosave: 'Automatisch', 'autosave-prev': 'Automatisch (vorherig)', slot1: 'Speicherplatz 1', slot2: 'Speicherplatz 2', slot3: 'Speicherplatz 3',
};

function idbBackend(): Promise<Backend> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('eiserne-krone', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = (mode: IDBTransactionMode) => db.transaction('saves', mode).objectStore('saves');
      const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      resolve({
        kind: 'indexeddb',
        get: (k) => wrap(tx('readonly').get(k)).then((v) => (typeof v === 'string' ? v : null)),
        put: (entries) => new Promise((res, rej) => {
          // Eine Transaktion: entweder alle Einträge oder keiner (atomar).
          const t = db.transaction('saves', 'readwrite');
          for (const [k, v] of entries) t.objectStore('saves').put(v, k);
          t.oncomplete = () => res();
          t.onerror = () => rej(t.error);
          t.onabort = () => rej(t.error ?? new Error('Speichern abgebrochen'));
        }),
        del: (k) => wrap(tx('readwrite').delete(k)).then(() => undefined),
        keys: () => wrap(tx('readonly').getAllKeys()).then((ks) => ks.map(String)),
      });
    };
  });
}

function lsBackend(): Backend {
  const P = 'eiserne-krone:';
  return {
    kind: 'localstorage',
    get: async (k) => localStorage.getItem(P + k),
    put: async (entries) => {
      const backup = entries.map(([k]) => [k, localStorage.getItem(P + k)] as const);
      try { for (const [k, v] of entries) localStorage.setItem(P + k, v); } catch (e) {
        for (const [k, v] of backup) { if (v === null) localStorage.removeItem(P + k); else localStorage.setItem(P + k, v); }
        throw e;
      }
    },
    del: async (k) => localStorage.removeItem(P + k),
    keys: async () => Object.keys(localStorage).filter((k) => k.startsWith(P)).map((k) => k.slice(P.length)),
  };
}

function memoryBackend(): Backend {
  const m = new Map<string, string>();
  return {
    kind: 'memory',
    get: async (k) => m.get(k) ?? null,
    put: async (entries) => { for (const [k, v] of entries) m.set(k, v); },
    del: async (k) => { m.delete(k); },
    keys: async () => [...m.keys()],
  };
}

let backendPromise: Promise<Backend> | null = null;
export function backend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = (async () => {
      try { if (typeof indexedDB !== 'undefined') { const b = await idbBackend(); await b.keys(); return b; } } catch { /* weiter */ }
      try { localStorage.setItem('eiserne-krone:probe', '1'); localStorage.removeItem('eiserne-krone:probe'); return lsBackend(); } catch { /* weiter */ }
      return memoryBackend();
    })();
  }
  return backendPromise;
}

export function setBackendForTests(b: 'memory'): void {
  if (b === 'memory') backendPromise = Promise.resolve(memoryBackend());
}

function metaOf(state: GameState, slot: string): SaveMeta {
  const realm = playerRealm(state);
  return { slot, label: SLOT_NAMES[slot] ?? slot, realm: realm.name, ruler: rulerName(state, realm), date: dateLabel(state.turn, MONTH_NAMES), savedAt: Date.now(), turn: state.turn };
}

export function explainStorageError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'QuotaExceededError') return 'Der Gerätespeicher ist voll. Bitte alte Spielstände löschen oder exportieren.';
  return `Speichern fehlgeschlagen: ${(e as Error)?.message ?? String(e)}`;
}

export async function saveGame(state: GameState, slot: string): Promise<void> {
  const b = await backend();
  const json = JSON.stringify(state);
  parseSave(json); // nur gültige, konsistente Zustände werden geschrieben
  const entries: Array<[string, string]> = [];
  if (slot === 'autosave') {
    const prev = await b.get('save:autosave');
    const prevMeta = await b.get('meta:autosave');
    if (prev && prevMeta) entries.push(['save:autosave-prev', prev], ['meta:autosave-prev', prevMeta.replace('"autosave"', '"autosave-prev"')]);
  }
  entries.push([`save:${slot}`, json], [`meta:${slot}`, JSON.stringify(metaOf(state, slot))]);
  await b.put(entries);
}

export async function loadGame(slot: string): Promise<GameState> {
  const b = await backend();
  const text = await b.get(`save:${slot}`);
  if (!text) throw new Error('Kein Spielstand in diesem Platz.');
  return parseSave(text);
}

export async function deleteSave(slot: string): Promise<void> {
  const b = await backend();
  await b.del(`save:${slot}`);
  await b.del(`meta:${slot}`);
}

export async function listSaves(): Promise<SaveMeta[]> {
  const b = await backend();
  const out: SaveMeta[] = [];
  for (const slot of SLOTS) {
    const m = await b.get(`meta:${slot}`);
    if (m) { try { out.push({ ...JSON.parse(m), slot, label: SLOT_NAMES[slot] }); } catch { /* defekte Metadaten ignorieren */ } }
  }
  return out;
}

export async function latestSave(): Promise<SaveMeta | null> {
  const all = await listSaves();
  return all.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
}

export function exportJson(state: GameState): string {
  return JSON.stringify(state);
}

export async function storageKind(): Promise<Backend['kind']> {
  return (await backend()).kind;
}
