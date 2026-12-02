import { describe, expect, it } from 'vitest';
import { createInitialData } from '../store/initial';
import { ACHIEVEMENTS, achievementLedgerId, achievementStates, achievementStats, pendingAchievements } from './achievements';
import { mkBlock, mkLog } from './test-helpers';
import type { LedgerEntry } from './types';

function entry(source: LedgerEntry['source'], sourceId: string, extra: Partial<LedgerEntry> = {}): LedgerEntry {
  const id = `xp:${source}:${sourceId}`;
  return { id, source, sourceId, date: '2026-12-01', xp: 0, amber: 0, label: '', category: null, createdAt: 'T', updatedAt: 'T', deletedAt: null, ...extra };
}

describe('conquistas', () => {
  it('os ids são únicos', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });

  it('conta tarefas, horas por categoria, provas, chefões e compras', () => {
    const d = createInitialData();
    const study = mkBlock({ category: 'estudo', durationMin: 90 });
    const gym = mkBlock({ category: 'saude', durationMin: 60 });
    for (const l of [mkLog(study, '2026-11-30'), mkLog(study, '2026-12-01', 'partial'), mkLog(gym, '2026-12-01'), mkLog(gym, '2026-11-30', 'skipped')]) {
      d.logs[l.id] = l;
    }
    d.agenda.p = {
      id: 'p', type: 'prova', title: 'Cálculo', date: null, time: null, priority: 3, notes: '', subtasks: [],
      done: true, doneAt: 'T', doneDate: '2026-12-01', createdAt: 'T', updatedAt: 'T', deletedAt: null,
    };
    for (const e of [entry('boss', 'p'), entry('loja', 'oculos-sol'), entry('day-bonus', '2026-11-30'), entry('loja', 'cajado', { deletedAt: 'T' })]) {
      d.ledger[e.id] = e;
    }
    const s = achievementStats(d, { best: 4, protectedDays: 1 });
    expect(s).toMatchObject({ tasksDone: 2, examsDone: 1, agendaDone: 1, bosses: 1, purchases: 1, perfectDays: 1, bestStreak: 4, shieldSaves: 1 });
    expect(s.hoursByCategory.estudo).toBe(2); // 90 + 45 min
    expect(s.hoursByCategory.saude).toBe(1);

    const pending = pendingAchievements(s, d.ledger).map((a) => a.id);
    expect(pending).toEqual(expect.arrayContaining(['tarefas-1', 'prova-1', 'chefao-1', 'loja-1', 'perfeito-1', 'sequencia-3', 'escudo-1']));
    expect(pending).not.toContain('sequencia-7');
  });

  it('o que já está no extrato não é pago de novo, e não se perde', () => {
    const d = createInitialData();
    const e = entry('conquista', 'tarefas-1', { amber: 10, createdAt: '2026-11-30T10:00:00Z' });
    d.ledger[achievementLedgerId('tarefas-1')] = e;
    const stats = achievementStats(d, { best: 0, protectedDays: 0 });
    expect(pendingAchievements(stats, d.ledger).map((a) => a.id)).not.toContain('tarefas-1');
    const state = achievementStates(stats, d.ledger).find((x) => x.achievement.id === 'tarefas-1')!;
    expect(state.unlocked).toBe(true);
    expect(state.value).toBe(0);
    expect(state.unlockedAt).toBe('2026-11-30T10:00:00Z');
  });

  it('vida equilibrada pede XP mínimo em todos os atributos', () => {
    const d = createInitialData();
    const cats = ['estudo', 'trabalho', 'saude', 'casa', 'lazer'] as const;
    cats.forEach((c, i) => {
      const e = entry('task', `t${i}`, { xp: 30, category: c });
      d.ledger[e.id] = e;
    });
    expect(achievementStats(d, { best: 0, protectedDays: 0 }).balancedAttributes).toBe(5);
    const social = entry('task', 'social', { xp: 30, category: 'social' });
    d.ledger[social.id] = social;
    const s = achievementStats(d, { best: 0, protectedDays: 0 });
    expect(s.balancedAttributes).toBe(6);
    expect(pendingAchievements(s, d.ledger).map((a) => a.id)).toContain('equilibrio');
  });
});
