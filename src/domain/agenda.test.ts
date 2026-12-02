import { describe, expect, it } from 'vitest';
import { bossState, countdown, dueLabel, focusItems, groupAgenda, horizonOf } from './agenda';
import type { AgendaItem } from './types';

const TODAY = '2026-12-02';
let n = 0;

function item(partial: Partial<AgendaItem>): AgendaItem {
  n++;
  return {
    id: `a${n}`,
    type: 'lembrete',
    title: `Item ${n}`,
    date: TODAY,
    time: null,
    priority: 2,
    notes: '',
    subtasks: [],
    done: false,
    doneAt: null,
    doneDate: null,
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
    ...partial,
  };
}

describe('agenda', () => {
  it('agrupa por prazo', () => {
    expect(horizonOf({ date: '2026-12-01' }, TODAY)).toBe('atrasados');
    expect(horizonOf({ date: TODAY }, TODAY)).toBe('hoje');
    expect(horizonOf({ date: '2026-12-03' }, TODAY)).toBe('amanha');
    expect(horizonOf({ date: '2026-12-09' }, TODAY)).toBe('semana');
    expect(horizonOf({ date: '2026-12-20' }, TODAY)).toBe('mes');
    expect(horizonOf({ date: '2027-03-01' }, TODAY)).toBe('depois');
    expect(horizonOf({ date: null }, TODAY)).toBe('sem-data');
  });

  it('dentro do grupo, prioridade primeiro e depois o prazo', () => {
    const dentista = item({ title: 'Dentista', date: '2026-12-07', priority: 2 });
    const relatorio = item({ title: 'Relatório', date: '2026-12-08', priority: 3 });
    const prova = item({ title: 'Prova', date: '2026-12-04', priority: 4 });
    const concluido = item({ title: 'Feito', date: '2026-12-05', done: true });
    const groups = groupAgenda([dentista, relatorio, prova, concluido], TODAY);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((i) => i.title)).toEqual(['Prova', 'Relatório', 'Dentista']);
  });

  it('o foco mistura prioridade e proximidade', () => {
    const baixaHoje = item({ title: 'Baixa hoje', priority: 1, date: TODAY });
    const criticaLonge = item({ title: 'Crítica longe', priority: 4, date: '2026-12-30' });
    const altaAmanha = item({ title: 'Alta amanhã', priority: 3, date: '2026-12-03' });
    const atrasada = item({ title: 'Atrasada', priority: 2, date: '2026-11-30' });
    const top = focusItems([baixaHoje, criticaLonge, altaAmanha, atrasada], TODAY).map((i) => i.title);
    expect(top[0]).toBe('Atrasada');
    expect(top).toContain('Alta amanhã');
    expect(top).not.toContain('Crítica longe');
  });

  it('descreve o tempo restante', () => {
    expect(countdown({ date: TODAY, time: '14:00' }, TODAY).text).toBe('Hoje às 14:00');
    expect(countdown({ date: '2026-12-03', time: null }, TODAY).text).toBe('Amanhã');
    expect(countdown({ date: '2026-12-07', time: null }, TODAY)).toEqual({ text: 'Em 5 dias', tone: 'normal' });
    expect(countdown({ date: '2026-11-29', time: null }, TODAY)).toEqual({ text: 'Atrasado há 3 dias', tone: 'late' });
    expect(dueLabel({ date: '2026-12-04', time: '08:00' })).toBe('sex, 4 dez · 08:00');
  });

  it('provas e projetos com subtarefas viram chefões', () => {
    const prova = item({
      type: 'prova',
      subtasks: [
        { id: '1', title: 'Limites', done: true },
        { id: '2', title: 'Derivadas', done: true },
        { id: '3', title: 'Integrais', done: false },
        { id: '4', title: 'Séries', done: true },
        { id: '5', title: 'Lista', done: false },
      ],
    });
    expect(bossState(prova)).toEqual({ total: 5, remaining: 2, hp: 0.4 });
    expect(bossState(item({ type: 'compromisso', subtasks: prova.subtasks }))).toBeNull();
  });
});
