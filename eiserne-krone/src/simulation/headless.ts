// Headless-Simulation ohne Grafik: alle Reiche (auch das des Spielers) werden von der KI gesteuert.
import { checkInvariants } from '../core/invariants';
import { issue } from '../core/commands';
import { armySize, ownedProvinces } from '../core/queries';
import type { GameState, WorldShape } from '../core/types';
import { runAi } from '../ai/ai';
import { describeEvent, playerPending } from '../events/engine';
import { createNewGame } from './newgame';
import { advanceTurn } from './turn';

export interface SimMetrics {
  seed: string;
  shape: WorldShape;
  turns: number;
  invariantErrors: string[];
  msPerTurn: number;
  saveBytes: number;
  wars: number;
  battles: number;
  annexations: number;
  peace: number;
  realms: Array<{ name: string; alive: boolean; provinces: number; population: number; soldiers: number; gold: number; food: number; stability: number; shortageMonths: number }>;
  neutralLeft: number;
  foodShortageRealmMonths: number;
  politics: { treaties: string; signed: number; broken: number; allianceWars: number; goals: string; councilFilled: string };
  characters: { alive: number; total: number; successions: number; regencies: number; marriages: number; defeated: string | null };
}

export function simulate(seed: string, turns: number, shape: WorldShape = 'continent', aiPlayer = true): SimMetrics {
  const state = createNewGame({
    seed, worldShape: shape, aiCount: 3, mode: 'sandbox', rulerName: 'Testherrscher', gender: 'male', age: 30,
    dynastyName: 'Test', kingdomId: 'rabenmark', skills: { diplomacy: 7, administration: 7, military: 7, learning: 7 }, traits: [], successionLaw: 'primogeniture',
  });
  const errors: string[] = [];
  let shortage = 0;
  const t0 = performance.now();
  for (let i = 0; i < turns; i++) {
    const player = state.realms[state.playerRealmId];
    if (aiPlayer && player.alive) {
      runAi(state, player);
      for (const ev of playerPending(state)) {
        const d = describeEvent(state, ev);
        const idx = d.options.findIndex((o) => !o.blocker);
        issue(state, player.id, { type: 'CHOOSE_EVENT_OPTION', eventUid: ev.uid, optionIndex: Math.max(0, idx) });
      }
    }
    const res = advanceTurn(state);
    if (!res.ok) { errors.push(`Runde ${state.turn}: ${res.error} ${JSON.stringify(playerPending(state))}`); break; }
    for (const r of Object.values(state.realms)) if (r.alive && r.foodShortage > 0) shortage++;
    const inv = checkInvariants(state);
    if (inv.length) { errors.push(...inv.map((e) => `Runde ${state.turn}: ${e}`)); break; }
    if (state.victory.defeated) break;
  }
  const ms = performance.now() - t0;
  return {
    seed, shape, turns: state.turn, invariantErrors: errors, msPerTurn: ms / Math.max(1, state.turn),
    saveBytes: JSON.stringify(state).length, wars: state.statistics.wars, battles: state.statistics.battles,
    annexations: state.statistics.annexations, peace: state.statistics.peaceTreaties,
    realms: Object.values(state.realms).map((r) => ({
      name: r.name, alive: r.alive, provinces: ownedProvinces(state, r.id).length,
      population: ownedProvinces(state, r.id).reduce((s, p) => s + p.population, 0),
      soldiers: Object.values(state.armies).filter((a) => a.ownerId === r.id).reduce((s, a) => s + armySize(a), 0),
      gold: r.resources.gold, food: r.resources.food, stability: r.stability, shortageMonths: r.shortageMonths,
    })),
    neutralLeft: Object.values(state.provinces).filter((p) => !p.ownerId).length,
    foodShortageRealmMonths: shortage,
    politics: {
      treaties: Object.values(state.treaties).map((t) => t.type.slice(0, 3)).sort().join(','),
      signed: state.chronicle.filter((e) => e.text.includes(' schlossen einen ')).length,
      broken: state.chronicle.filter((e) => e.text.includes(' kündigte den ')).length,
      allianceWars: state.chronicle.filter((e) => e.text.includes('Bündnis')).length,
      goals: Object.entries(Object.values(state.wars).concat().reduce((m, w) => { m[w.goal] = (m[w.goal] ?? 0) + 1; return m; }, {} as Record<string, number>)).map(([k, v]) => `${k}:${v}`).join(','),
      councilFilled: Object.values(state.realms).filter((r) => r.alive).map((r) => Object.values(r.council).filter(Boolean).length).join('/'),
    },
    characters: {
      alive: Object.values(state.characters).filter((c) => c.alive).length,
      total: Object.keys(state.characters).length,
      successions: Object.values(state.characters).reduce((n, c) => n + c.reigns.length, 0) - Object.keys(state.realms).length,
      regencies: state.chronicle.filter((e) => e.text.includes('Regentschaft für')).length,
      marriages: state.chronicle.filter((e) => e.text.includes(' heiratete ')).length,
      defeated: state.victory.reason,
    },
  };
}

export type { GameState };
