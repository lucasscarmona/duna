import { describe, expect, it } from 'vitest';
import { createInitialData } from '../store/initial';
import { clampRewardPrice, equippedLook, ownedItems, SHOP_ITEMS, SHOP_SLOTS, shieldPurchaseDates } from './shop';
import type { LedgerEntry } from './types';

function entry(source: LedgerEntry['source'], sourceId: string, extra: Partial<LedgerEntry> = {}): LedgerEntry {
  const id = `xp:${source}:${sourceId}`;
  return { id, source, sourceId, date: '2026-12-01', xp: 0, amber: -100, label: '', category: null, createdAt: 'T', updatedAt: 'T', deletedAt: null, ...extra };
}

const byId = (list: LedgerEntry[]) => Object.fromEntries(list.map((e) => [e.id, e]));

describe('loja', () => {
  it('ids únicos e todo espaço tem itens', () => {
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
    for (const slot of SHOP_SLOTS) expect(SHOP_ITEMS.some((i) => i.slot === slot.id)).toBe(true);
  });

  it('só aparece no personagem o que foi comprado e é do espaço certo', () => {
    const ledger = byId([entry('loja', 'oculos-sol'), entry('loja', 'feneco', { deletedAt: 'T' })]);
    const owned = ownedItems(ledger);
    expect([...owned]).toEqual(['oculos-sol']);
    const look = { ...createInitialData().character.look, accessory: 'oculos-sol', pet: 'feneco', hat: 'oculos-sol', scene: 'nao-existe' };
    expect(equippedLook(look, owned)).toMatchObject({ accessory: 'oculos-sol', pet: null, hat: null, scene: null });
  });

  it('datas de compra dos escudos e limites do preço das recompensas', () => {
    const ledger = byId([entry('escudo', 'a', { date: '2026-11-20' }), entry('escudo', 'b', { deletedAt: 'T' }), entry('loja', 'cajado')]);
    expect(shieldPurchaseDates(ledger)).toEqual(['2026-11-20']);
    expect(clampRewardPrice(3)).toBe(10);
    expect(clampRewardPrice(99999)).toBe(5000);
    expect(clampRewardPrice(Number.NaN)).toBe(10);
    expect(clampRewardPrice(79.6)).toBe(80);
  });
});
