import type { Resources, UnitType } from '../core/types';

export interface UnitDef {
  id: UnitType;
  name: string;
  plural: string;
  description: string;
  attack: number;
  defense: number;
  ranged: number;
  morale: number;       // Grundmoral 0..1
  movePoints: number;   // Bewegungspunkte pro Monat
  costPer10: Partial<Resources>; // Kosten je 10 Mann
  upkeepFactor: number; // × Grund-Unterhalt je Soldat
  trainMonths: number;
  needsBarracks: boolean;
  cavalry: boolean;
  /** Angriffsbonus gegen Kavallerie (anteilig nach Kavallerieanteil des Gegners) */
  antiCavalry: number;
}

export const UNITS: Record<UnitType, UnitDef> = {
  militia: {
    id: 'militia', name: 'Bauernmiliz', plural: 'Bauernmilizen',
    description: 'Schnell aufgestellt, billig, wenig standhaft.',
    attack: 2, defense: 2, ranged: 0, morale: 0.6, movePoints: 6,
    costPer10: { gold: 10 }, upkeepFactor: 0.6, trainMonths: 1, needsBarracks: false,
    cavalry: false, antiCavalry: 0,
  },
  spearmen: {
    id: 'spearmen', name: 'Speerträger', plural: 'Speerträger',
    description: 'Standfeste Infanterie, wirksam gegen Kavallerie.',
    attack: 3, defense: 5, ranged: 0, morale: 0.75, movePoints: 6,
    costPer10: { gold: 25, wood: 10, iron: 4 }, upkeepFactor: 1, trainMonths: 2, needsBarracks: true,
    cavalry: false, antiCavalry: 1.0,
  },
  archers: {
    id: 'archers', name: 'Bogenschützen', plural: 'Bogenschützen',
    description: 'Fernkampf vor dem Nahkampf; stark bei der Verteidigung.',
    attack: 1, defense: 2, ranged: 4, morale: 0.7, movePoints: 6,
    costPer10: { gold: 25, wood: 20 }, upkeepFactor: 1, trainMonths: 2, needsBarracks: true,
    cavalry: false, antiCavalry: 0,
  },
  light_cavalry: {
    id: 'light_cavalry', name: 'Leichte Kavallerie', plural: 'Leichte Reiter',
    description: 'Schnell und schlagkräftig auf offenem Gelände.',
    attack: 5, defense: 3, ranged: 0, morale: 0.8, movePoints: 9,
    costPer10: { gold: 60, iron: 6, food: 20 }, upkeepFactor: 2, trainMonths: 3, needsBarracks: true,
    cavalry: true, antiCavalry: 0,
  },
};

export const UNIT_ORDER: readonly UnitType[] = ['militia', 'spearmen', 'archers', 'light_cavalry'];
export const CAVALRY_OPEN_FIELD = 1.25;
export const CAVALRY_ROUGH = 0.8;
export const RECRUIT_LOT = 10;
export const RECRUIT_MAX = 100;

export function emptyUnits(): Record<UnitType, number> {
  return { militia: 0, spearmen: 0, archers: 0, light_cavalry: 0 };
}
