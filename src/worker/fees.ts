import type { FeeStatus } from '../shared/types';
import type { Env } from './index';

/** Lo implementará el módulo de pagos. La ficha solo lee. */
export interface FeeStatusProvider {
  getMany(playerIds: string[]): Promise<Map<string, FeeStatus>>;
}

export const nullFeeProvider: FeeStatusProvider = {
  async getMany(ids) {
    return new Map(ids.map((id) => [id, { status: 'sin_informacion' } as FeeStatus]));
  },
};

export function getFeeProvider(_env: Env): FeeStatusProvider {
  return nullFeeProvider;
}
