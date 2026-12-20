// Persönlichkeitsmerkmale (Kap. 34). Jedes Merkmal hat eine tatsächliche, moderate Spielwirkung.
// Herrscherwirkungen (Steuern, Stabilität, Feldherr, Aggression, Prestige, Legitimität) gelten für den regierenden
// Charakter (Herrscher oder Regent); Fähigkeitsboni, Groll und Fruchtbarkeit für den Charakter selbst.
import type { SkillId, TraitId } from '../core/types';

export interface TraitDef {
  id: TraitId;
  name: string;
  opposite: TraitId | null;
  inheritable: boolean;
  text: string;
  tax?: number;          // Steuerfaktor-Zuschlag
  stability?: number;    // Stabilitäts-Zielwert
  command?: number;      // Feldherrnfaktor
  aggression?: number;   // KI-Kriegsneigung (nur KI)
  prestigeYear?: number;
  legitimacyYear?: number;
  skill?: Partial<Record<SkillId, number>>;
  grudge?: number;       // Faktor für negative Erinnerungen
  peace?: number;        // Zu-/Abschlag bei Friedensbewertung (als Empfänger)
  fertility?: number;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  brave: { id: 'brave', name: 'Tapfer', opposite: 'craven', inheritable: true, text: 'Feldherr +5 %; neigt eher zum Krieg.', command: 0.05, aggression: 0.1 },
  craven: { id: 'craven', name: 'Feige', opposite: 'brave', inheritable: true, text: 'Feldherr −5 %; meidet Kriege.', command: -0.05, aggression: -0.25 },
  greedy: { id: 'greedy', name: 'Gierig', opposite: 'generous', inheritable: false, text: 'Steuern +8 %, Stabilität −2.', tax: 0.08, stability: -2 },
  generous: { id: 'generous', name: 'Großzügig', opposite: 'greedy', inheritable: false, text: 'Steuern −5 %, Stabilität +3.', tax: -0.05, stability: 3 },
  ambitious: { id: 'ambitious', name: 'Ehrgeizig', opposite: 'humble', inheritable: true, text: '+1 Prestige pro Jahr; drängt nach Macht.', prestigeYear: 1, aggression: 0.15 },
  humble: { id: 'humble', name: 'Bescheiden', opposite: 'ambitious', inheritable: false, text: 'Stabilität +2.', stability: 2 },
  cruel: { id: 'cruel', name: 'Grausam', opposite: 'merciful', inheritable: false, text: 'Stabilität −3, Feldherr +3 %.', stability: -3, command: 0.03 },
  merciful: { id: 'merciful', name: 'Barmherzig', opposite: 'cruel', inheritable: false, text: 'Stabilität +3.', stability: 3 },
  loyal: { id: 'loyal', name: 'Loyal', opposite: 'jealous', inheritable: false, text: 'Vergisst Kränkungen schneller (Groll ×0,5).', grudge: 0.5 },
  cunning: { id: 'cunning', name: 'Listig', opposite: null, inheritable: true, text: 'Diplomatie +2.', skill: { diplomacy: 2 } },
  scholarly: { id: 'scholarly', name: 'Gelehrt', opposite: null, inheritable: true, text: 'Bildung +2 (bessere Erziehung der Kinder).', skill: { learning: 2 } },
  jealous: { id: 'jealous', name: 'Eifersüchtig', opposite: 'loyal', inheritable: false, text: 'Hegt Groll länger (Groll ×1,5).', grudge: 1.5 },
  pious: { id: 'pious', name: 'Fromm', opposite: null, inheritable: false, text: '+1 Legitimität pro Jahr.', legitimacyYear: 1 },
  proud: { id: 'proud', name: 'Stolz', opposite: 'humble', inheritable: true, text: '+1 Prestige pro Jahr; lehnt Frieden ohne Bedingungen eher ab.', prestigeYear: 1, peace: -5 },
  paranoid: { id: 'paranoid', name: 'Misstrauisch', opposite: null, inheritable: true, text: 'Stabilität −1; zögert mit Kriegen.', stability: -1, aggression: -0.1 },
  patient: { id: 'patient', name: 'Geduldig', opposite: 'impulsive', inheritable: false, text: 'Verwaltung +1; plant Kriege sorgfältig.', skill: { administration: 1 }, aggression: -0.2 },
  impulsive: { id: 'impulsive', name: 'Impulsiv', opposite: 'patient', inheritable: true, text: 'Feldherr +2 %; erklärt eher Kriege.', command: 0.02, aggression: 0.25 },
  dutiful: { id: 'dutiful', name: 'Pflichtbewusst', opposite: null, inheritable: false, text: 'Verwaltung +2.', skill: { administration: 2 } },
};

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

export function traitsCompatible(list: TraitId[]): boolean {
  return list.every((t) => !list.includes(TRAITS[t].opposite as TraitId)) && new Set(list).size === list.length;
}
