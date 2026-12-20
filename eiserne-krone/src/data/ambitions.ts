// Herrscherambitionen (Kap. 39): messbare, langfristige Ziele mit Belohnung.
import { armySize, ownedProvinces, realmWars } from '../core/queries';
import type { Character, GameState, Realm, TraitId } from '../core/types';

export interface AmbitionDef {
  id: string;
  name: string;
  text: string;
  /** Wert beim Start der Ambition (für Fortschritt relativ zum Beginn). */
  base: (s: GameState, r: Realm, c: Character) => number;
  progress: (s: GameState, r: Realm, c: Character, base: number) => { current: number; target: number };
  traits: Partial<Record<TraitId, number>>; // Neigung nach Persönlichkeit
  prestige: number;
  legitimacy: number;
}

const reignOf = (c: Character, r: Realm) => c.reigns.find((x) => x.realmId === r.id && x.endTurn === null);

export const AMBITIONS: AmbitionDef[] = [
  {
    id: 'unite_region', name: 'Die Heimatregion vereinen', text: 'Alle Provinzen der Region der Hauptstadt besitzen.',
    base: () => 0,
    progress: (s, r) => {
      const reg = s.regions[s.provinces[r.capitalProvinceId].regionId];
      return { current: reg.provinceIds.filter((p) => s.provinces[p].ownerId === r.id).length, target: reg.provinceIds.length };
    },
    traits: { ambitious: 2, brave: 1, proud: 1 }, prestige: 20, legitimacy: 5,
  },
  {
    id: 'expand', name: 'Das Reich mehren', text: 'Drei Provinzen mehr besitzen als zu Beginn der Ambition.',
    base: (s, r) => ownedProvinces(s, r.id).length,
    progress: (s, r, _c, base) => ({ current: Math.max(0, ownedProvinces(s, r.id).length - base), target: 3 }),
    traits: { ambitious: 2, impulsive: 1, cruel: 1 }, prestige: 15, legitimacy: 5,
  },
  {
    id: 'builder', name: 'Ein Werk der Baukunst', text: 'Während der Herrschaft acht Bauwerke vollenden (auch Ausbauten).',
    base: () => 0,
    progress: (_s, r, c) => ({ current: reignOf(c, r)?.buildingsBuilt ?? 0, target: 8 }),
    traits: { dutiful: 2, patient: 1, humble: 1, scholarly: 1 }, prestige: 12, legitimacy: 5,
  },
  {
    id: 'victor', name: 'Siege im Feld', text: 'Während der Herrschaft fünf Schlachten gewinnen.',
    base: () => 0,
    progress: (_s, r, c) => ({ current: reignOf(c, r)?.battlesWon ?? 0, target: 5 }),
    traits: { brave: 2, cruel: 1, impulsive: 1 }, prestige: 15, legitimacy: 3,
  },
  {
    id: 'prosperity', name: 'Wohlstand des Reiches', text: '2000 Gold in der Schatzkammer bei Stabilität ab 70.',
    base: () => 0,
    progress: (_s, r) => ({ current: r.stability >= 70 ? Math.min(2000, r.resources.gold) : 0, target: 2000 }),
    traits: { greedy: 2, patient: 1, dutiful: 1 }, prestige: 10, legitimacy: 5,
  },
  {
    id: 'granary', name: 'Volle Kornkammern', text: '3000 Nahrung einlagern.',
    base: () => 0,
    progress: (_s, r) => ({ current: Math.min(3000, r.resources.food), target: 3000 }),
    traits: { generous: 2, merciful: 1, patient: 1 }, prestige: 10, legitimacy: 5,
  },
  {
    id: 'peaceful_succession', name: 'Eine friedliche Erbfolge', text: 'Einen erwachsenen Erben haben und in Frieden leben.',
    base: () => 0,
    progress: (s, r, c) => {
      const adultHeir = c.childIds.some((id) => { const k = s.characters[id]; return k?.alive && k.dynastyId === c.dynastyId && s.turn - k.birthTurn >= 16 * 12; });
      return { current: (adultHeir ? 1 : 0) + (realmWars(s, r.id).length === 0 ? 1 : 0), target: 2 };
    },
    traits: { patient: 2, pious: 1, merciful: 1, craven: 1 }, prestige: 10, legitimacy: 10,
  },
  {
    id: 'mighty_host', name: 'Ein mächtiges Heer', text: '300 Soldaten unter Waffen halten.',
    base: () => 0,
    progress: (s, r) => ({ current: Math.min(300, Object.values(s.armies).filter((a) => a.ownerId === r.id).reduce((n, a) => n + armySize(a), 0)), target: 300 }),
    traits: { brave: 1, paranoid: 2, proud: 1 }, prestige: 10, legitimacy: 3,
  },
];

export function ambitionById(id: string): AmbitionDef | undefined {
  return AMBITIONS.find((a) => a.id === id);
}

