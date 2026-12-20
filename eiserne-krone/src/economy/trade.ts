// Einfacher Markthandel gegen Gold mit begrenzten, pfadgemittelten Preisen (keine Arbitrage).
import { seasonOf } from '../core/queries';
import type { GameState, ResourceId } from '../core/types';
import { BALANCE } from '../data/balance';
import { MARKET_TRADE_BONUS, MARKET_TRADE_BONUS_MAX } from '../data/buildings';
import { realmBuildings } from './production';

export type TradeGood = Exclude<ResourceId, 'gold'>;
export const TRADE_GOODS: readonly TradeGood[] = ['food', 'wood', 'stone', 'iron'];
const T = BALANCE.trade;

function clampFactor(f: number): number {
  return Math.max(T.factorMin, Math.min(T.factorMax, f));
}

export function seasonalDemand(state: GameState, good: TradeGood): number {
  if (good !== 'food') return 1;
  const s = seasonOf(state.turn);
  return s === 'winter' ? 1.15 : s === 'autumn' ? 0.9 : 1;
}

export function marketBonus(state: GameState, realmId: string): number {
  const markets = realmBuildings(state, realmId).filter((b) => b.type === 'market' && b.buildMonthsLeft === 0).length;
  return Math.min(MARKET_TRADE_BONUS_MAX, markets * MARKET_TRADE_BONUS);
}

export interface Quote { total: number; unit: number; factorAfter: number }

export function quote(state: GameState, realmId: string, good: TradeGood, amount: number, dir: 'buy' | 'sell'): Quote {
  const f0 = clampFactor(state.market[good]);
  const f1 = clampFactor(f0 + (dir === 'buy' ? 1 : -1) * amount * T.impactPerUnit);
  const avg = (f0 + f1) / 2;
  const bonus = marketBonus(state, realmId);
  const spread = dir === 'buy' ? T.buySpread - bonus : T.sellSpread + bonus;
  const unit = T.basePrice[good] * avg * spread * seasonalDemand(state, good);
  const total = dir === 'buy' ? Math.ceil(unit * amount) : Math.floor(unit * amount);
  return { total, unit, factorAfter: f1 };
}

export function recoverMarket(state: GameState): void {
  for (const g of TRADE_GOODS) {
    const f = state.market[g];
    state.market[g] = Math.round((f + (1 - f) * T.recoveryPerMonth) * 10000) / 10000;
  }
}
