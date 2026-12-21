import type { FeeStatus } from '../shared/types';
import { debtStatusByPlayer } from './db/debts';
import { loadPlayerFees } from './db/fees';
import type { Env } from './index';

/** La ficha y el plantel leen el estado de cuotas a través de esta interfaz. */
export interface FeeStatusProvider {
  getMany(playerIds: string[]): Promise<Map<string, FeeStatus>>;
}

export function getFeeProvider(env: Env, today: string): FeeStatusProvider {
  return {
    async getMany(ids) {
      const [data, debts] = await Promise.all([loadPlayerFees(env.DB, ids, today), debtStatusByPlayer(env.DB, ids, today)]);
      return new Map(ids.map((id) => {
        const status: FeeStatus = data.get(id)?.status ?? { status: 'sin_informacion' };
        const oldDebt = debts.get(id);
        return [id, oldDebt ? { ...status, oldDebt } : status];
      }));
    },
  };
}
