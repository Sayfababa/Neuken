// Alle allgemeinen Spielwerte (siehe BALANCING.md). Die UI rechnet nie selbst.
import type { Resources, Season } from '../core/types';

export const START_YEAR = 1080;
export const SCHEMA_VERSION = 2;
export const RULES_VERSION = 1;

export const WORLD_SIZES = { small: 19 } as const;
/** Mehr Reiche passen auf 19×19 nicht ohne direkt aneinandergrenzende Startgebiete. */
export const MAX_AI = { small: 3 } as const;

export const BALANCE = {
  start: {
    resources: { gold: 500, food: 600, wood: 250, stone: 200, iron: 80 } as Resources,
    aiResources: { gold: 500, food: 600, wood: 250, stone: 200, iron: 80 } as Resources,
    prestige: 10,
    legitimacy: 80,
    stability: 75,
    population: 600,
    capitalShare: 0.6, // Rest gleichmäßig auf die zwei Nachbarprovinzen
    garrison: 30,
  },
  population: {
    workforceShare: 0.6,       // erwerbsfähiger Anteil der Bevölkerung
    civiliansPerFood: 10,      // 1 Nahrung versorgt 10 Zivilpersonen pro Monat
    soldiersPerFood: 5,        // Soldaten benötigen den doppelten Versorgungsfaktor
    growthPerMille: 4,         // Grundwachstum pro Monat (‰) bei voller Versorgung
    starvationPerMille: 15,    // Verlust pro Monat (‰) bei Nahrungsmangel
    minStabilityForGrowth: 40,
    capPerFertileTile: 70,     // Wohnraum je Landfeld × Fruchtbarkeit
    capFlat: 60,               // Grundwohnraum je Provinz
    capCapitalBonus: 350,
    neutralPopMin: 70,
    neutralPopMax: 190,
    neutralGarrisonShare: 0.12,
  },
  economy: {
    taxPerPerson: 0.045,       // Gold je Einwohner und Monat (Startwert 0,06 → Goldüberschuss in Simulation)
    townHallTaxBonus: 0.25,
    soldierUpkeepGold: 0.5,    // Gold je Soldat und Monat
    storageLimit: { gold: 20000, food: 6000, wood: 4000, stone: 4000, iron: 2000 } as Resources,
    modifierMin: 0.2,
    modifierMax: 2.5,
    integrationPerMonth: 10,
  },
  stability: {
    base: 75,
    perAdminPoint: 0.5,          // je Verwaltungspunkt über 5
    legitimacyWeight: 0.1,       // (Legitimität - 50) × Gewicht
    shortagePenalty: 15,
    warWearinessWeight: 0.25,
    unintegratedPenalty: 3,      // je nicht integrierter Provinz
    driftPerMonth: 2,
    declareWarPenalty: 5,
  },
  military: {
    casualtyRate: 0.16,          // Verluste je Phase relativ zur Kampfkraft
    rangedRate: 0.12,
    maxPhases: 4,
    retreatMorale: 0.25,
    moraleLossFactor: 1.6,
    randomSpread: 0.1,           // ±10 % seed-basierter Zufall je Phase
    commandPerPoint: 0.02,       // je Militärpunkt über 5
    commandMax: 1.2,
    moraleRecovery: 0.1,
    supplyRange: 2,              // Felder Abstand zu eigenem Gebiet ohne Abnutzung
    attritionPerMille: 30,
    attritionMorale: 0.05,
    siegeMonths: 1,              // + Befestigungsstufe
    capitalFortLevel: 1,
    winPrestige: 2,
    annexPrestige: 3,
  },
  war: {
    wearinessPerMonth: 2,
    wearinessPerLoss: 0.15,      // je gefallenem Soldaten
    wearinessOccupied: 4,        // je besetzter eigener Provinz pro Monat
    truceMonths: 24,
    peaceAcceptScore: 35,        // Kriegspunkte für Gebietsabtretung
    provinceScore: 25,
    battleScore: 6,
    whitePeaceMaxScore: 15,
  },
  trade: {
    basePrice: { food: 1.2, wood: 1.5, stone: 2, iron: 5 },
    buySpread: 1.15,
    sellSpread: 0.85,
    impactPerUnit: 0.0015,       // Preiswirkung je gehandelter Einheit
    factorMin: 0.6,
    factorMax: 2.0,
    recoveryPerMonth: 0.1,       // Rückkehr Richtung 1.0
    maxLot: 500,
  },
  victory: {
    conquestShare: 0.65,
    conquestMonths: 12,
  },
  visibility: { radius: 2 },
  ruler: { skillPoints: 30, skillMax: 12, skillMin: 1, aiSkillMin: 3, aiSkillMax: 9, maxTraits: 2 },
} as const;

export const SEASON_OF_MONTH: readonly Season[] = [
  'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
  'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
];

export const SEASON_PROFILES = {
  agriculture: { spring: 1.0, summer: 1.2, autumn: 1.5, winter: 0.6 },
  fishing: { spring: 1.0, summer: 1.1, autumn: 1.0, winter: 0.7 },
  forestry: { spring: 1.0, summer: 1.0, autumn: 1.0, winter: 0.8 },
  none: { spring: 1, summer: 1, autumn: 1, winter: 1 },
} as const;
export type SeasonProfile = keyof typeof SEASON_PROFILES;

export const MONTH_NAMES = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];
export const SEASON_NAMES: Record<Season, string> = {
  spring: 'Frühling', summer: 'Sommer', autumn: 'Herbst', winter: 'Winter',
};
