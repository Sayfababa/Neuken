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
}

export function simulate(seed: string, turns: number, shape: WorldShape = 'continent', aiPlayer = true): SimMetrics {
  const state = createNewGame({
    seed, worldShape: shape, aiCount: 3, mode: 'sandbox', rulerName: 'Testherrscher', gender: 'male', age: 30,
    dynastyName: 'Test', kingdomId: 'rabenmark', skills: { diplomacy: 8, administration: 8, military: 8 },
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
    if (!res.ok) { errors.push(`Runde ${state.turn}: ${res.error}`); break; }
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
  };
}

export type { GameState };
