import { shieldPurchaseDates } from './shop';
import { makeLookup, streakSummary, type StreakSummary } from './tracking';
import type { DunaData, ISODate } from './types';

/** Sequência atual, recorde e escudos, a partir de todos os dados. */
export function streakOf(d: Pick<DunaData, 'blocks' | 'logs' | 'ledger'>, today: ISODate): StreakSummary {
  const blocks = Object.values(d.blocks).filter((b) => !b.deletedAt);
  return streakSummary(blocks, makeLookup(d.logs), today, shieldPurchaseDates(d.ledger));
}
