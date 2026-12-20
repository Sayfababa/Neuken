import { createNewGame, type NewGameOptions } from '../src/simulation/newgame';
import type { GameState } from '../src/core/types';

export function newGame(seed = 'test-1', extra: Partial<NewGameOptions> = {}): GameState {
  return createNewGame({
    seed, worldShape: 'continent', aiCount: 3, mode: 'conquest', rulerName: 'Konrad', gender: 'male', age: 30,
    dynastyName: 'Test', kingdomId: 'rabenmark', skills: { diplomacy: 7, administration: 7, military: 7, learning: 7 }, traits: [], successionLaw: 'primogeniture', ...extra,
  });
}

export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
