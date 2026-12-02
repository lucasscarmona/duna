import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeTotals } from '../domain/game';
import { mkBlock, mkLog } from '../domain/test-helpers';
import type { LedgerEntry } from '../domain/types';
import {
  buyItem,
  buyShield,
  deleteReward,
  equipItem,
  redeemReward,
  resetAll,
  saveReward,
  undoSpend,
  unlockAchievements,
} from './actions';
import { useDuna } from './store';

const data = () => useDuna.getState().data;
const amber = () => computeTotals(data().ledger).amber;

/** Dá Âmbar (e XP, para subir de nível) com uma linha de agenda. */
function grant(amberValue: number, xp = 0): void {
  const id = `xp:agenda:g${Object.keys(data().ledger).length}`;
  const e: LedgerEntry = { id, source: 'agenda', sourceId: id, date: '2026-11-01', xp, amber: amberValue, label: 'teste', category: null, createdAt: 'T', updatedAt: 'T', deletedAt: null };
  useDuna.setState((s) => {
    s.data.ledger[id] = e;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 12, 0)); // quarta, 02/12, meio-dia
  resetAll();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('loja de itens', () => {
  it('compra, desconta o Âmbar, coloca no personagem e não deixa comprar de novo', () => {
    grant(200);
    expect(buyItem('oculos-sol')).toEqual({ ok: true, sourceId: 'oculos-sol' });
    expect(amber()).toBe(80);
    expect(data().character.look.accessory).toBe('oculos-sol');
    expect(buyItem('oculos-sol')).toEqual({ ok: false, message: 'Você já tem esse item.' });
  });

  it('recusa sem saldo ou abaixo do nível', () => {
    grant(100);
    expect(buyItem('chapeu-palha')).toEqual({ ok: false, message: 'Faltam 50 Âmbar.' });
    grant(5000);
    expect(buyItem('coroa-ambar')).toEqual({ ok: false, message: 'Disponível a partir do nível 20.' });
    expect(amber()).toBe(5100);
  });

  it('só coloca item comprado; desfazer a compra devolve o Âmbar e tira do personagem', () => {
    grant(300);
    expect(equipItem('hat', 'chapeu-palha')).toBe(false);
    buyItem('chapeu-palha');
    expect(equipItem('hat', null)).toBe(true);
    expect(data().character.look.hat).toBeNull();
    equipItem('hat', 'chapeu-palha');
    undoSpend('loja', 'chapeu-palha');
    expect(amber()).toBe(300);
    expect(data().character.look.hat).toBeNull();
    // Comprar de novo funciona.
    expect(buyItem('chapeu-palha').ok).toBe(true);
  });
});

describe('escudos', () => {
  it('compra até o máximo de 2', () => {
    grant(1000);
    expect(buyShield().ok).toBe(true);
    expect(buyShield().ok).toBe(true);
    expect(buyShield()).toEqual({ ok: false, message: 'Você já tem 2 escudos, o máximo.' });
    expect(amber()).toBe(800);
  });
});

describe('recompensas pessoais', () => {
  it('cria, resgata (gasta Âmbar a cada vez) e exclui', () => {
    grant(200);
    const id = saveReward(null, { title: '  1 episódio de série ', emoji: '🎬', price: 80 });
    expect(data().rewards[id]).toMatchObject({ title: '1 episódio de série', price: 80 });
    expect(redeemReward(id).ok).toBe(true);
    expect(redeemReward(id).ok).toBe(true);
    expect(redeemReward(id)).toEqual({ ok: false, message: 'Faltam 40 Âmbar.' });
    expect(amber()).toBe(40);
    const spent = Object.values(data().ledger).filter((e) => e.source === 'recompensa');
    expect(spent.map((e) => e.label)).toEqual(['🎬 1 episódio de série', '🎬 1 episódio de série']);
    deleteReward(id);
    expect(redeemReward(id).ok).toBe(false);
  });
});

describe('conquistas', () => {
  it('desbloqueia uma vez só e paga o Âmbar', () => {
    const b = mkBlock({ validFrom: '2026-12-01' });
    const log = mkLog(b, '2026-12-01');
    useDuna.setState((s) => {
      s.data.blocks[b.id] = b;
      s.data.logs[log.id] = log;
    });
    const first = unlockAchievements().map((a) => a.id);
    expect(first).toContain('tarefas-1');
    expect(amber()).toBeGreaterThanOrEqual(10);
    expect(unlockAchievements()).toEqual([]);
  });
});
