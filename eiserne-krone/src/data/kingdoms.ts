import type { AiPersonality, SuccessionLaw } from '../core/types';

export type HeraldryCharge =
  | 'raven' | 'firs' | 'thistle' | 'wolf' | 'ship' | 'flame' | 'wheat' | 'eagle' | 'owl' | 'bear';

export interface KingdomTemplate {
  id: string;
  name: string;
  charge: HeraldryCharge;
  chargeName: string;
  color: string;
  colorName: string;
  focus: string;
  personality: AiPersonality;
  successionLaw: SuccessionLaw;
  /** Moderater Startvorteil (zusätzliche Startressourcen) */
  bonus: { resource: 'gold' | 'food' | 'wood' | 'stone' | 'iron'; amount: number; text: string };
  dynasties: string[];
}

export const KINGDOMS: KingdomTemplate[] = [
  { id: 'rabenmark', name: 'Rabenmark', charge: 'raven', chargeName: 'Rabe', color: '#7a2424', colorName: 'Dunkelrot',
    focus: 'Militär und Politik', personality: 'conqueror', successionLaw: 'primogeniture',
    bonus: { resource: 'iron', amount: 30, text: '+30 Eisen zu Beginn' }, dynasties: ['Rabenhorst', 'von Krähenfels'] },
  { id: 'eisenwald', name: 'Eisenwald', charge: 'firs', chargeName: 'Drei Tannen', color: '#2f4a2a', colorName: 'Dunkelgrün',
    focus: 'Holz, Eisen, Befestigungen', personality: 'defender', successionLaw: 'primogeniture',
    bonus: { resource: 'wood', amount: 100, text: '+100 Holz zu Beginn' }, dynasties: ['Tannberg', 'von Harzach'] },
  { id: 'dornfels', name: 'Dornfels', charge: 'thistle', chargeName: 'Distel', color: '#a88a4c', colorName: 'Antikes Gold',
    focus: 'Gebirge und Verteidigung', personality: 'defender', successionLaw: 'primogeniture',
    bonus: { resource: 'stone', amount: 100, text: '+100 Stein zu Beginn' }, dynasties: ['Dornegg', 'von Steinach'] },
  { id: 'frostheim', name: 'Frostheim', charge: 'wolf', chargeName: 'Wolf', color: '#6f8ea3', colorName: 'Eisblau',
    focus: 'Winteranpassung und Krieger', personality: 'conqueror', successionLaw: 'elective',
    bonus: { resource: 'food', amount: 150, text: '+150 Nahrung zu Beginn' }, dynasties: ['Wolfsgrund', 'von Reifen'] },
  { id: 'silberkueste', name: 'Silberküste', charge: 'ship', chargeName: 'Schiff', color: '#8a9aa8', colorName: 'Silberblau',
    focus: 'Handel und Seefahrt', personality: 'merchant', successionLaw: 'ultimogeniture',
    bonus: { resource: 'gold', amount: 120, text: '+120 Gold zu Beginn' }, dynasties: ['Silberstrand', 'von Möwenau'] },
  { id: 'aschenland', name: 'Aschenland', charge: 'flame', chargeName: 'Flamme', color: '#4a4744', colorName: 'Dunkelgrau',
    focus: 'Metallverarbeitung', personality: 'conqueror', successionLaw: 'primogeniture',
    bonus: { resource: 'iron', amount: 30, text: '+30 Eisen zu Beginn' }, dynasties: ['Aschwald', 'von Glutstein'] },
  { id: 'goldtal', name: 'Goldtal', charge: 'wheat', chargeName: 'Weizenähre', color: '#c29a2e', colorName: 'Gelbgold',
    focus: 'Landwirtschaft und Wohlstand', personality: 'merchant', successionLaw: 'ultimogeniture',
    bonus: { resource: 'food', amount: 150, text: '+150 Nahrung zu Beginn' }, dynasties: ['Ährental', 'von Kornau'] },
  { id: 'sturmkrone', name: 'Sturmkrone', charge: 'eagle', chargeName: 'Adler', color: '#5a3a6e', colorName: 'Violett',
    focus: 'Dynastische Ambitionen', personality: 'diplomat', successionLaw: 'primogeniture',
    bonus: { resource: 'gold', amount: 120, text: '+120 Gold zu Beginn' }, dynasties: ['Sturmfels', 'von Adlersberg'] },
  { id: 'nachtforst', name: 'Nachtforst', charge: 'owl', chargeName: 'Eule', color: '#243324', colorName: 'Schwarzgrün',
    focus: 'Diplomatie und Intrigen', personality: 'diplomat', successionLaw: 'elective',
    bonus: { resource: 'gold', amount: 120, text: '+120 Gold zu Beginn' }, dynasties: ['Eulenhain', 'von Dämmerau'] },
  { id: 'schwarzfels', name: 'Schwarzfels', charge: 'bear', chargeName: 'Bär', color: '#3a3a3c', colorName: 'Anthrazit',
    focus: 'Infanterie und Burgen', personality: 'defender', successionLaw: 'primogeniture',
    bonus: { resource: 'stone', amount: 100, text: '+100 Stein zu Beginn' }, dynasties: ['Bärenwald', 'von Schwarzach'] },
];

export function kingdomById(id: string): KingdomTemplate {
  const k = KINGDOMS.find((x) => x.id === id);
  if (!k) throw new Error(`Unbekanntes Königreich: ${id}`);
  return k;
}

export const PERSONALITY_NAMES: Record<AiPersonality, string> = {
  conqueror: 'Eroberer', merchant: 'Händler', defender: 'Verteidiger', diplomat: 'Diplomat',
};
