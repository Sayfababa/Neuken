import type { BuildingType, ResourceId, Resources, TerrainId } from '../core/types';
import type { SeasonProfile } from './balance';

export interface BuildingDef {
  id: BuildingType;
  name: string;
  description: string;
  category: 'economy' | 'military' | 'society';
  /** urban = nur auf dem Verwaltungssitz einer Provinz, je Typ einmal */
  urban: boolean;
  cost: Partial<Resources>;
  buildMonths: number;
  upkeepGold: number;
  workers: number;           // je Stufe
  output: Partial<Record<ResourceId, number>>; // je Stufe und Monat
  seasonProfile: SeasonProfile;
  /** Geländefaktoren; fehlender Eintrag = nicht baubar (nur für nicht-urbane Gebäude) */
  terrain: Partial<Record<TerrainId, number>>;
  requires?: 'iron' | 'coast';
  riverBonus?: number;
  maxLevel: number;
  upgradeCostFactor: number;
  /** Feste Ausbaukosten je Zielstufe (Index 0 = Stufe 2); ersetzt upgradeCostFactor */
  levelCosts?: Partial<Resources>[];
  unlocks?: string;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  farm: {
    id: 'farm', name: 'Bauernhof', category: 'economy', urban: false,
    description: 'Ackerbau und Viehzucht. Stark von Jahreszeit, Boden und Flüssen abhängig.',
    cost: { gold: 60, wood: 40 }, buildMonths: 2, upkeepGold: 1, workers: 40,
    output: { food: 30 }, seasonProfile: 'agriculture', // Spec-Startwert 40; vom Auftraggeber auf 30 gesenkt
    terrain: { farmland: 1.2, grassland: 1.0, hills: 0.6, swamp: 0.4 }, riverBonus: 0.2,
    maxLevel: 3, upgradeCostFactor: 1.6,
  },
  lumber_camp: {
    id: 'lumber_camp', name: 'Holzfällerlager', category: 'economy', urban: false,
    description: 'Schlägt Holz in Wäldern. Im Winter eingeschränkt.',
    cost: { gold: 40, wood: 10 }, buildMonths: 1, upkeepGold: 1, workers: 30,
    output: { wood: 25 }, seasonProfile: 'forestry',
    terrain: { forest: 1.0, darkforest: 1.3, swamp: 0.5 },
    maxLevel: 3, upgradeCostFactor: 1.6,
  },
  quarry: {
    id: 'quarry', name: 'Steinbruch', category: 'economy', urban: false,
    description: 'Bricht Stein in Hügeln und Gebirgen.',
    cost: { gold: 60, wood: 30 }, buildMonths: 2, upkeepGold: 1, workers: 40,
    output: { stone: 20 }, seasonProfile: 'none',
    terrain: { hills: 1.0, mountains: 1.3 },
    maxLevel: 3, upgradeCostFactor: 1.6,
  },
  iron_mine: {
    id: 'iron_mine', name: 'Eisenmine', category: 'economy', urban: false,
    description: 'Fördert Eisen. Nur auf Feldern mit Eisenvorkommen.',
    cost: { gold: 100, wood: 50, stone: 20 }, buildMonths: 3, upkeepGold: 2, workers: 40,
    output: { iron: 12 }, seasonProfile: 'none',
    terrain: { hills: 1.0, mountains: 1.2 }, requires: 'iron',
    maxLevel: 3, upgradeCostFactor: 1.6,
  },
  fishery: {
    id: 'fishery', name: 'Fischerei', category: 'economy', urban: false,
    description: 'Fischfang an Küsten und Seen. Weniger saisonabhängig als Ackerbau.',
    cost: { gold: 50, wood: 40 }, buildMonths: 1, upkeepGold: 1, workers: 25,
    output: { food: 25 }, seasonProfile: 'fishing',
    terrain: { grassland: 1.0, farmland: 1.0, hills: 0.9, forest: 0.9, swamp: 0.8, wasteland: 0.9, snow: 0.7 },
    requires: 'coast',
    maxLevel: 3, upgradeCostFactor: 1.6,
  },
  market: {
    id: 'market', name: 'Markt', category: 'economy', urban: true,
    description: 'Erzeugt Handelsgold und senkt die Handelsspanne des Reiches.',
    cost: { gold: 120, wood: 60, stone: 40 }, buildMonths: 2, upkeepGold: 0, workers: 20,
    output: { gold: 15 }, seasonProfile: 'none', terrain: {},
    maxLevel: 3, upgradeCostFactor: 1.6, unlocks: 'Bessere Handelspreise (je Markt 2 %, max. 6 %)',
  },
  barracks: {
    id: 'barracks', name: 'Kaserne', category: 'military', urban: true,
    description: 'Ausbildungsplatz für Speerträger, Bogenschützen und Kavallerie.',
    cost: { gold: 150, wood: 80, stone: 60 }, buildMonths: 3, upkeepGold: 3, workers: 10,
    output: {}, seasonProfile: 'none', terrain: {},
    maxLevel: 1, upgradeCostFactor: 1, unlocks: 'Rekrutierung ausgebildeter Truppen',
  },
  town_hall: {
    id: 'town_hall', name: 'Amtshaus', category: 'society', urban: true,
    description: 'Verwaltungssitz. Erhöht die Steuereinnahmen der Provinz.',
    cost: { gold: 100, wood: 50, stone: 50 }, buildMonths: 2, upkeepGold: 2, workers: 15,
    output: {}, seasonProfile: 'none', terrain: {},
    maxLevel: 1, upgradeCostFactor: 1, unlocks: '+25 % Steuern in der Provinz',
  },
  walls: {
    id: 'walls', name: 'Stadtmauer', category: 'military', urban: true,
    description: 'Befestigt den Verwaltungssitz: Stufe 1 Palisade, 2 Steinmauer, 3 Festungsmauer. Belagerer brauchen je Stufe einen Monat länger, Verteidiger kämpfen am Sitz um 20 % je Stufe stärker.',
    cost: { gold: 70, wood: 80, stone: 20 }, buildMonths: 2, upkeepGold: 1, workers: 0,
    output: {}, seasonProfile: 'none', terrain: {},
    maxLevel: 3, upgradeCostFactor: 2.2, levelCosts: [{ gold: 150, wood: 30, stone: 160 }, { gold: 300, stone: 320, iron: 30 }], unlocks: 'Belagerung +1 Monat und Verteidigung +20 % je Stufe',
  },
};

/** Bezeichnung der Mauer nach Ausbaustufe */
export const WALL_NAMES = ['', 'Palisade', 'Steinmauer', 'Festungsmauer'] as const;

export const BUILDING_ORDER: readonly BuildingType[] = [
  'farm', 'fishery', 'lumber_camp', 'quarry', 'iron_mine', 'market', 'town_hall', 'barracks', 'walls',
];

export const MARKET_TRADE_BONUS = 0.02;
export const MARKET_TRADE_BONUS_MAX = 0.06;
