// Zentrales, vollständig serialisierbares Datenmodell (siehe DATA_MODELS.md).
// Referenzen zwischen Entitäten erfolgen ausschließlich über IDs.
import type { RngState } from './rng';

export type ResourceId = 'gold' | 'food' | 'wood' | 'stone' | 'iron';
export type Resources = Record<ResourceId, number>;
export const RESOURCE_IDS: readonly ResourceId[] = ['gold', 'food', 'wood', 'stone', 'iron'];

export type TerrainId =
  | 'grassland' | 'farmland' | 'forest' | 'darkforest' | 'hills' | 'mountains'
  | 'highmountains' | 'swamp' | 'snow' | 'wasteland' | 'lake' | 'sea';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WorldShape = 'continent' | 'inland_sea' | 'mountainous' | 'forested' | 'coastal';
export type BuildingType =
  | 'farm' | 'lumber_camp' | 'quarry' | 'iron_mine' | 'fishery' | 'market' | 'barracks' | 'town_hall' | 'walls';
export type UnitType = 'militia' | 'spearmen' | 'archers' | 'light_cavalry';
export type LaborMode = 'balanced' | 'food' | 'manual';
export type SkillId = 'diplomacy' | 'administration' | 'military' | 'learning';
export type TraitId =
  | 'brave' | 'craven' | 'greedy' | 'generous' | 'ambitious' | 'humble' | 'cruel' | 'merciful' | 'loyal'
  | 'cunning' | 'scholarly' | 'jealous' | 'pious' | 'proud' | 'paranoid' | 'patient' | 'impulsive' | 'dutiful';
export type SuccessionLaw = 'primogeniture' | 'ultimogeniture' | 'elective';
export type MemoryType =
  | 'inherited_throne' | 'heir_passed_over' | 'married' | 'marriage_arranged' | 'claim_appeased' | 'claim_rejected'
  | 'exiled' | 'parent_died' | 'educated' | 'title_granted' | 'title_revoked' | 'treaty_broken';
export type CouncilRole = 'chancellor' | 'marshal' | 'steward' | 'spymaster' | 'chaplain' | 'physician';
export type TreatyType = 'non_aggression' | 'trade' | 'access' | 'alliance';
export type WarGoal = 'border_conquest' | 'reconquest' | 'tribute' | 'trade_rights' | 'alliance_defense';
export type AiPersonality = 'conqueror' | 'merchant' | 'defender' | 'diplomat';
export type GameMode = 'conquest' | 'sandbox';

export interface Tile {
  index: number;
  q: number;
  r: number;
  terrain: TerrainId;
  height: number;      // 0..1
  temperature: number; // 0..1
  moisture: number;    // 0..1
  fertility: number;   // 0..1
  river: boolean;
  coast: boolean;      // Landfeld neben Meer oder See
  iron: boolean;       // Eisenvorkommen
  provinceId: string | null;
  landmass: number;    // Zusammenhangskomponente (-1 = Wasser)
}

export interface Province {
  id: string;
  name: string;
  regionId: string;
  tiles: number[];
  seatTile: number;
  ownerId: string | null;      // rechtmäßiger Eigentümer
  controllerId: string | null; // tatsächliche militärische Kontrolle
  population: number;
  popRemainder: number;        // Promille-Rest für ganzzahliges Wachstum
  drafted: number;             // lebende Soldaten aus dieser Provinz (Teil der Bevölkerung)
  integration: number;         // 0..100
  neutralGarrison: number;     // Aufgebot herrenloser Provinzen
  fortLevel: number;
  siege: { realmId: string; progress: number } | null;
  /** Ansprüche früherer Eigentümer: Reich → gültig bis Runde (Grundlage für Rückeroberungskriege). */
  claims: Record<string, number>;
}

export interface Region { id: string; name: string; provinceIds: string[] }

export interface Building {
  id: string;
  type: BuildingType;
  realmId: string;
  provinceId: string;
  tile: number;
  level: number;
  workers: number;
  /** Verbleibende Bau-/Ausbaumonate; 0 = in Betrieb. */
  buildMonthsLeft: number;
  upgrading: boolean;
  /** Bei Auftrag bezahlte Kosten (für Erstattung bei Abbruch). */
  paid: Resources;
}

/** Erinnerung eines Charakters (Kap. 35). Stärke verblasst jährlich um decayRate (Anteil). */
export interface Memory {
  id: string;
  type: MemoryType;
  actorId: string;  // wer handelte
  targetId: string; // auf wen sich die Erinnerung bezieht (Meinung über diese Person)
  createdTurn: number;
  intensity: number; // −100 … +100
  decayRate: number; // 0 … 1 je Jahr
  tags: string[];
}

/** Herrschaftsabschnitt eines Charakters mit messbaren Errungenschaften (für Chronik und Beinamen). */
export interface Reign {
  realmId: string;
  startTurn: number;
  endTurn: number | null;
  battlesWon: number;
  battlesLost: number;
  provincesGained: number;
  provincesLost: number;
  buildingsBuilt: number;
  warsDeclared: number;
  peaces: number;
  ambitionsDone: string[];
}

export interface Character {
  id: string;
  firstName: string;
  dynastyId: string;
  gender: 'male' | 'female';
  birthTurn: number; // Runde der Geburt (negativ = vor Spielbeginn)
  deathTurn: number | null;
  deathCause: string | null;
  alive: boolean;
  fatherId: string | null;
  motherId: string | null;
  /** Aktueller bzw. (bei Verstorbenen) letzter Ehepartner. */
  spouseId: string | null;
  childIds: string[];
  /** Reich, an dessen Hof der Charakter lebt (null = verbannt/ohne Hof). */
  courtId: string | null;
  skills: Record<SkillId, number>; // 0 … 20; Kinder erhalten Werte mit 16
  traits: TraitId[];
  health: number; // 0 … 100
  education: SkillId | null; // Erziehungsschwerpunkt (6–15 Jahre)
  ambition: { id: string; startTurn: number; base: number } | null;
  memories: Memory[];
  reigns: Reign[];
  epithet: string | null;
}

export interface Dynasty { id: string; name: string; founderId: string; minor: boolean }

export interface Realm {
  id: string;
  name: string;
  templateId: string;
  color: string;
  isPlayer: boolean;
  alive: boolean;
  rulerId: string;
  /** Regent für minderjährige Herrscher (Kap. 38). */
  regentId: string | null;
  successionLaw: SuccessionLaw;
  /** Königlicher Rat: Amt → Charakter-ID (Kap. 45). */
  council: Record<CouncilRole, string | null>;
  /** Auftrag des Kanzlers: Beziehungen zu diesem Reich pflegen. */
  chancellorTask: string | null;
  capitalProvinceId: string;
  resources: Resources;
  prestige: number;
  legitimacy: number;
  stability: number;
  laborMode: LaborMode;
  personality: AiPersonality;
  /** Fehlbedarf Nahrung im letzten Monat (Einheiten). */
  foodShortage: number;
  shortageMonths: number;
  explored: number[]; // nur für den Spieler gepflegt
}

export interface Army {
  id: string;
  ownerId: string;
  tile: number;
  units: Record<UnitType, number>;
  /** Herkunft der Soldaten je Provinz (Summe = Truppenstärke). */
  levies: Record<string, number>;
  morale: number; // 0..1
  path: number[]; // verbleibende Felder (ohne aktuelles)
  movePoints: number;
  lastTile: number;
}

export interface RecruitOrder {
  id: string;
  realmId: string;
  provinceId: string;
  unit: UnitType;
  count: number;
  monthsLeft: number;
}

export interface War {
  id: string;
  attackerId: string;
  defenderId: string;
  goal: WarGoal;
  /** Bei Bündnisverteidigung: der Krieg, in den der Verbündete eingetreten ist. */
  parentWarId: string | null;
  startTurn: number;
  /** Kriegsmüdigkeit je Seite 0..100 */
  weariness: Record<string, number>;
  losses: Record<string, number>;
  battlesWon: Record<string, number>;
}

export interface Relation { opinion: number; truceUntil: number }

/** Vertrag zwischen zwei Reichen (Kap. 47). endTurn null = unbefristet. */
export interface Treaty { id: string; type: TreatyType; a: string; b: string; startTurn: number; endTurn: number | null }

export interface PendingEvent {
  uid: string;
  eventId: string;
  realmId: string;
  turn: number;
  params: Record<string, string | number>;
}

export interface ChronicleEntry { turn: number; text: string; realmIds: string[] }

export interface BattleReport {
  id: string;
  turn: number;
  tile: number;
  attackerId: string;
  defenderId: string | null; // null = herrenloses Aufgebot
  winnerId: string | null;
  attackerStart: number;
  defenderStart: number;
  attackerLosses: number;
  defenderLosses: number;
  phases: number;
  factors: string[];
}

export interface Notice { turn: number; realmId: string; text: string; kind: 'info' | 'warning' | 'battle' | 'war' | 'dynasty' }

export interface GameSettings {
  worldSize: 'small';
  worldShape: WorldShape;
  aiCount: number;
  mode: GameMode;
}

export interface GameState {
  schemaVersion: number;
  rulesVersion: number;
  gameId: string;
  seed: string;
  rng: RngState;
  settings: GameSettings;
  turn: number; // 0 = Januar 1080
  playerRealmId: string;
  world: { width: number; height: number; mainLandmass: number };
  tiles: Tile[];
  regions: Record<string, Region>;
  provinces: Record<string, Province>;
  realms: Record<string, Realm>;
  characters: Record<string, Character>;
  dynasties: Record<string, Dynasty>;
  buildings: Record<string, Building>;
  armies: Record<string, Army>;
  recruitments: Record<string, RecruitOrder>;
  wars: Record<string, War>;
  relations: Record<string, Relation>; // Schlüssel "a|b" (sortiert)
  treaties: Record<string, Treaty>;
  market: Record<Exclude<ResourceId, 'gold'>, number>; // Nachfragefaktor
  pendingEvents: PendingEvent[];
  eventCooldowns: Record<string, number>; // "realm|event" -> frühester Turn
  /** KI-Gedächtnis: Abklingzeiten und Fehlschläge, Schlüssel "realm|thema" -> Turn */
  aiMemory: Record<string, number>;
  chronicle: ChronicleEntry[];
  battles: BattleReport[];
  notices: Notice[];
  nextId: number;
  victory: { controlMonths: number; winnerId: string | null; defeated: boolean; continued: boolean; reason: string | null };
  statistics: { battles: number; annexations: number; peaceTreaties: number; wars: number };
}
