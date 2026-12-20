import type { TerrainId } from '../core/types';

export interface TerrainDef {
  name: string;
  /** Bewegungskosten in Bewegungspunkten; null = unpassierbar für Landarmeen */
  moveCost: number | null;
  defense: number;     // Verteidigungsfaktor im Kampf
  openField: boolean;  // Kavallerie-Vorteil
  baseFertility: number;
  settleable: boolean;
  color: string;
}

export const TERRAIN: Record<TerrainId, TerrainDef> = {
  grassland:     { name: 'Grasland',     moveCost: 2,    defense: 1.0,  openField: true,  baseFertility: 0.6, settleable: true,  color: '#5d6b3c' },
  farmland:      { name: 'Ackerland',    moveCost: 2,    defense: 1.0,  openField: true,  baseFertility: 0.85, settleable: true, color: '#7f7a45' },
  forest:        { name: 'Wald',         moveCost: 3,    defense: 1.15, openField: false, baseFertility: 0.35, settleable: true, color: '#33472b' },
  darkforest:    { name: 'Dunkelwald',   moveCost: 4,    defense: 1.25, openField: false, baseFertility: 0.2, settleable: false, color: '#1f2e1d' },
  hills:         { name: 'Hügel',        moveCost: 3,    defense: 1.25, openField: false, baseFertility: 0.4, settleable: true,  color: '#6b6040' },
  mountains:     { name: 'Gebirge',      moveCost: 5,    defense: 1.5,  openField: false, baseFertility: 0.1, settleable: false, color: '#5b5650' },
  highmountains: { name: 'Hochgebirge',  moveCost: null, defense: 1.5,  openField: false, baseFertility: 0,   settleable: false, color: '#8a867e' },
  swamp:         { name: 'Sumpf',        moveCost: 4,    defense: 1.1,  openField: false, baseFertility: 0.25, settleable: false, color: '#3c4a3a' },
  snow:          { name: 'Schnee',       moveCost: 4,    defense: 1.1,  openField: false, baseFertility: 0.05, settleable: false, color: '#b9bcb6' },
  wasteland:     { name: 'Ödland',       moveCost: 3,    defense: 1.0,  openField: true,  baseFertility: 0.08, settleable: false, color: '#6e5f49' },
  lake:          { name: 'See',          moveCost: null, defense: 1.0,  openField: false, baseFertility: 0,   settleable: false, color: '#2f4252' },
  sea:           { name: 'Meer',         moveCost: null, defense: 1.0,  openField: false, baseFertility: 0,   settleable: false, color: '#1d2b36' },
};

/** Flüsse senken die Bewegung nicht, erhöhen aber Fruchtbarkeit. */
export const RIVER_FERTILITY_BONUS = 0.2;

export function isWater(t: TerrainId): boolean {
  return t === 'sea' || t === 'lake';
}
