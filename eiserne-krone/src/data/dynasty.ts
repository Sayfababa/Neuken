// Werte für Charaktere, Familie, Erbfolge (siehe BALANCING.md).
import type { SkillId, SuccessionLaw } from '../core/types';

export const LIFE = {
  adultAge: 16,
  educationStart: 6,
  maxMotherAge: 45,
  minParentGap: 14,           // Jahre zwischen Eltern und Kind mindestens
  birthChancePerMonth: 0.02,  // je fruchtbarem Paar am selben Hof
  manyChildrenFactor: 0.4,    // ab 4 Kindern
  childbirthDeath: 0.01,
  // jährliche Sterbewahrscheinlichkeit: Kinder < 5: infant, 5–15: child, Erwachsene: adultBase × 2^((Alter−20)/doubling)
  infant: 0.03,
  child: 0.006,
  adultBase: 0.004,
  doubling: 7.5,
  maxAnnual: 0.6,
  healthStartDecline: 35,
  healthPerYear: 2.2,
  memoryCap: 20,
  noblePool: 2,               // unverheiratete Hofadlige je Reich (mindestens)
  marriageCost: 40,           // Gold für das Hochzeitsfest
  foreignMarriageOpinion: 20,
  foreignMarriagePrestige: 3,
  localMarriagePrestige: 1,
  successionStability: -5,
  minorLegitimacy: -10,
  legitimacyCap: 90,
};

export const SKILL_NAMES: Record<SkillId, string> = {
  diplomacy: 'Diplomatie', administration: 'Verwaltung', military: 'Militär', learning: 'Bildung',
};

export const SKILL_EFFECTS: Record<SkillId, string> = {
  diplomacy: 'Friedensverhandlungen, Heiratsangebote',
  administration: 'Steuern und Stabilität',
  military: 'Führung in Schlachten',
  learning: 'Erziehung der Kinder am Hof',
};

export const SUCCESSION_LAWS: Record<SuccessionLaw, { name: string; text: string }> = {
  primogeniture: { name: 'Erstgeburtsrecht', text: 'Das älteste Kind erbt, danach dessen Nachkommen, dann jüngere Geschwister und deren Linien.' },
  ultimogeniture: { name: 'Jüngstenrecht', text: 'Das jüngste Kind erbt; die Linien folgen vom Jüngsten zum Ältesten.' },
  elective: { name: 'Wahlmonarchie', text: 'Das fähigste erwachsene Mitglied der Dynastie wird gewählt (Summe der Fähigkeiten).' },
};

/** Startlegitimität eines Nachfolgers nach Verwandtschaft zum Vorgänger. */
export const HEIR_LEGITIMACY = { child: 75, grandchild: 70, sibling: 60, elected: 70, other: 50, newDynasty: 40 };
