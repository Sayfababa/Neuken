// Rat, Verträge, Kriegsziele (Kap. 31, 45, 47). Alle Werte hier, Wirkungen in src/politics/.
import type { CouncilRole, SkillId, TreatyType, WarGoal } from '../core/types';

export interface CouncilDef { id: CouncilRole; name: string; /** Genitiv: „das Amt des …“ */ gen: string; /** weibliche Amtsbezeichnung */ female: string; skill: SkillId; text: string; icon: string }

export const COUNCIL: Record<CouncilRole, CouncilDef> = {
  chancellor: { id: 'chancellor', name: 'Kanzler', gen: 'Kanzlers', female: 'Kanzlerin', skill: 'diplomacy', icon: 'scroll',
    text: 'Pflegt die Beziehungen zu einem gewählten Reich (+2 je Monat, ab Diplomatie 10 +3) und stärkt Verhandlungen (± je Punkt über 5).' },
  marshal: { id: 'marshal', name: 'Marschall', gen: 'Marschalls', female: 'Marschallin', skill: 'military', icon: 'war',
    text: 'Feldherrenkunst: +1 % Kampfkraft je Militärpunkt über 5 (höchstens +10 %).' },
  steward: { id: 'steward', name: 'Schatzmeister', gen: 'Schatzmeisters', female: 'Schatzmeisterin', skill: 'administration', icon: 'gold',
    text: 'Steuereinnahmen +1 % je Verwaltungspunkt über 5 (höchstens +10 %).' },
  spymaster: { id: 'spymaster', name: 'Spionagemeister', gen: 'Spionagemeisters', female: 'Spionagemeisterin', skill: 'diplomacy', icon: 'quill',
    text: 'Kundschafter: ab Diplomatie 8 reicht die Sicht ein Feld weiter.' },
  chaplain: { id: 'chaplain', name: 'Hofgeistlicher', gen: 'Hofgeistlichen', female: 'Hofgeistliche', skill: 'learning', icon: 'prestige',
    text: 'Stabilität +0,3 je Bildungspunkt über 5; ab Bildung 10 jedes Jahr +1 Legitimität.' },
  physician: { id: 'physician', name: 'Hofarzt', gen: 'Hofarztes', female: 'Hofärztin', skill: 'learning', icon: 'people',
    text: 'Senkt die Sterblichkeit am Hof um 2 % je Bildungspunkt (höchstens 30 %).' },
};
/** Amtsbezeichnung passend zum Geschlecht der Person */
export function roleTitle(role: CouncilRole, gender: 'male' | 'female'): string {
  return gender === 'female' ? COUNCIL[role].female : COUNCIL[role].name;
}
export const COUNCIL_ORDER: readonly CouncilRole[] = ['chancellor', 'marshal', 'steward', 'spymaster', 'chaplain', 'physician'];

export const POLITICS = {
  /** Ratsmitglieder mit Meinung ≤ diesem Wert über den Herrscher wirken nur halb. */
  disloyalOpinion: -20,
  appointMemory: 20,
  dismissMemory: -25,
  courtNobles: 6, // so viele erwachsene Hofadlige hält jeder Hof mindestens vor
  giftGold: 100,
  giftOpinion: 15,
  giftCooldown: 12,
  opinionDriftPerMonth: 1,
  breakOpinion: -35,
  breakPrestige: 3,
  tradeIncomeBase: 6,
  claimYears: 30,
};

export interface TreatyDef { id: TreatyType; name: string; text: string; months: number | null; threshold: number; signOpinion: number }

export const TREATIES: Record<TreatyType, TreatyDef> = {
  non_aggression: { id: 'non_aggression', name: 'Nichtangriffspakt', months: 120, threshold: 0, signOpinion: 10,
    text: 'Keine Seite darf der anderen den Krieg erklären (10 Jahre).' },
  trade: { id: 'trade', name: 'Handelsvertrag', months: 120, threshold: 5, signOpinion: 10,
    text: 'Beide Reiche erhalten monatlich Handelsgold (6 + 1 je Provinz des Partners), Beziehung steigt langsam (10 Jahre).' },
  access: { id: 'access', name: 'Militärischer Zugang', months: 60, threshold: 15, signOpinion: 5,
    text: 'Heere beider Reiche dürfen durch das Gebiet des anderen ziehen (5 Jahre).' },
  alliance: { id: 'alliance', name: 'Verteidigungsbündnis', months: null, threshold: 30, signOpinion: 20,
    text: 'Wird ein Partner angegriffen, tritt der andere dem Krieg bei. Unbefristet, Kündigung kostet Ansehen.' },
};
export const TREATY_ORDER: readonly TreatyType[] = ['non_aggression', 'trade', 'access', 'alliance'];

export interface WarGoalDef { id: WarGoal; name: string; text: string; demand: string; stability: number; threshold: number; declarable: boolean }

export const WAR_GOALS: Record<WarGoal, WarGoalDef> = {
  border_conquest: { id: 'border_conquest', name: 'Grenzprovinzen erobern', stability: 5, threshold: 35, declarable: true,
    text: 'Besetzte Provinzen des Gegners sollen im Frieden abgetreten werden.', demand: 'Besetzte Provinzen fordern' },
  reconquest: { id: 'reconquest', name: 'Rückeroberung', stability: 0, threshold: 25, declarable: true,
    text: 'Verlorene Provinzen zurückholen, auf die Ihr Anspruch habt. Kostet keine Stabilität.', demand: 'Unsere Provinzen zurückfordern' },
  tribute: { id: 'tribute', name: 'Tribut erzwingen', stability: 3, threshold: 25, declarable: true,
    text: 'Der Gegner zahlt Gold (150 + 40 je Provinz, höchstens seinen Schatz).', demand: 'Tribut fordern' },
  trade_rights: { id: 'trade_rights', name: 'Handelsrechte', stability: 2, threshold: 20, declarable: true,
    text: 'Der Gegner muss einen Handelsvertrag schließen und 50 Gold zahlen.', demand: 'Handelsrechte fordern' },
  alliance_defense: { id: 'alliance_defense', name: 'Bündnisverteidigung', stability: 0, threshold: 999, declarable: false,
    text: 'Beistand für einen angegriffenen Verbündeten. Endet mit dem Hauptkrieg.', demand: '' },
};
export const WAR_GOAL_ORDER: readonly WarGoal[] = ['border_conquest', 'reconquest', 'tribute', 'trade_rights'];
